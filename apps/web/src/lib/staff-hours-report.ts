/**
 * Pure rules for the Staff Hours report: per-person totals and exceptions
 * built from real staff_time_entries. Days are grouped in the SCHOOL time zone.
 * No pay or rates here. An open shift is never given an invented clock-out.
 */
import { computeShiftDurationMinutes, escapeCsv, schoolToday } from './attendance-timeclock'

export const LONG_SHIFT_MINUTES = 12 * 60

export type ReportEntry = {
  id?: string
  staff_member_id?: string | null
  name: string
  role?: string | null
  clock_in_at: string
  clock_out_at?: string | null
  note?: string | null
  edited_at?: string | null
}

export type ExceptionKind = 'open_shift' | 'edited' | 'long_shift' | 'overlap' | 'invalid_times'

export type ReportException = {
  kind: ExceptionKind
  date: string // school-local yyyy-mm-dd
  name: string
  message: string
}

export type PersonSummary = {
  key: string
  name: string
  role: string
  days: number
  entries: number
  openShifts: number
  minutes: number
  hours: number
  avgShiftHours: number
}

export type StaffHoursReport = {
  from: string
  to: string
  timeZone: string
  people: PersonSummary[]
  totalMinutes: number
  totalHours: number
  exceptions: ReportException[]
}

export function roundHours(minutes: number): number {
  return Math.round((minutes / 60) * 100) / 100
}

/** yyyy-mm-dd shifted by whole days (calendar math, no time zone involved). */
export function shiftYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/**
 * UTC window wide enough to contain every shift whose school-local start date is
 * in [from, to], whatever the zone offset. Callers fetch this window and let the
 * report filter by local date, which avoids hand-rolled DST math.
 */
export function utcQueryWindow(from: string, to: string): { fromIso: string; toIso: string } {
  return {
    fromIso: `${shiftYmd(from, -1)}T00:00:00.000Z`,
    toIso: `${shiftYmd(to, 2)}T00:00:00.000Z`,
  }
}

export function localDateOf(iso: string, timeZone: string): string {
  return schoolToday(timeZone, new Date(iso))
}

/** Entries whose school-local clock-in date falls in [from, to], oldest first. */
export function filterEntriesByLocalRange<T extends { clock_in_at: string }>(
  entries: T[],
  timeZone: string,
  from: string,
  to: string,
): T[] {
  return entries
    .filter((e) => {
      if (isNaN(new Date(e.clock_in_at).getTime())) return false
      const day = localDateOf(e.clock_in_at, timeZone)
      return day >= from && day <= to
    })
    .sort((a, b) => new Date(a.clock_in_at).getTime() - new Date(b.clock_in_at).getTime())
}

function fmtHours(minutes: number): string {
  return `${roundHours(minutes).toFixed(2)}h`
}

export function buildStaffHoursReport(params: {
  entries: ReportEntry[]
  timeZone: string
  from: string
  to: string
}): StaffHoursReport {
  const { timeZone, from, to } = params
  const entries = filterEntriesByLocalRange(params.entries, timeZone, from, to)

  type Acc = {
    person: PersonSummary
    dates: Set<string>
    closed: number
    lastEnd: number | null
  }
  const byPerson = new Map<string, Acc>()
  const exceptions: ReportException[] = []

  for (const e of entries) {
    const key = e.staff_member_id || e.name
    let acc = byPerson.get(key)
    if (!acc) {
      acc = {
        person: { key, name: e.name, role: e.role || 'Staff', days: 0, entries: 0, openShifts: 0, minutes: 0, hours: 0, avgShiftHours: 0 },
        dates: new Set(),
        closed: 0,
        lastEnd: null,
      }
      byPerson.set(key, acc)
    }
    const date = localDateOf(e.clock_in_at, timeZone)
    const inMs = new Date(e.clock_in_at).getTime()
    acc.person.entries += 1
    acc.dates.add(date)

    if (e.edited_at) {
      exceptions.push({ kind: 'edited', date, name: e.name, message: 'Edited by an administrator' })
    }

    if (!e.clock_out_at) {
      acc.person.openShifts += 1
      exceptions.push({ kind: 'open_shift', date, name: e.name, message: 'Missing clock-out' })
      acc.lastEnd = null
      continue
    }

    const minutes = computeShiftDurationMinutes(e.clock_in_at, e.clock_out_at)
    if (minutes === null) {
      exceptions.push({ kind: 'invalid_times', date, name: e.name, message: 'Clock-out is before clock-in, not counted' })
      continue
    }

    if (acc.lastEnd !== null && inMs < acc.lastEnd) {
      exceptions.push({ kind: 'overlap', date, name: e.name, message: 'Overlaps another shift' })
    }
    acc.lastEnd = Math.max(acc.lastEnd ?? 0, new Date(e.clock_out_at).getTime())

    acc.person.minutes += minutes
    acc.closed += 1
    if (minutes > LONG_SHIFT_MINUTES) {
      exceptions.push({ kind: 'long_shift', date, name: e.name, message: `Long shift (${fmtHours(minutes)})` })
    }
  }

  const people: PersonSummary[] = []
  let totalMinutes = 0
  for (const acc of byPerson.values()) {
    const p = acc.person
    p.days = acc.dates.size
    p.hours = roundHours(p.minutes)
    p.avgShiftHours = acc.closed > 0 ? roundHours(p.minutes / acc.closed) : 0
    totalMinutes += p.minutes
    people.push(p)
  }
  people.sort((a, b) => a.name.localeCompare(b.name))
  exceptions.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name))

  return { from, to, timeZone, people, totalMinutes, totalHours: roundHours(totalMinutes), exceptions }
}

/** Per-person totals CSV. */
export function staffHoursSummaryCsv(report: StaffHoursReport): string {
  const headers = ['Staff Name', 'Role', 'Days Worked', 'Total Hours', 'Average Shift (Hours)', 'Entries', 'Missing Clock-Outs']
  const lines = [
    headers.map(escapeCsv).join(','),
    ...report.people.map((p) =>
      [p.name, p.role, p.days, p.hours.toFixed(2), p.avgShiftHours.toFixed(2), p.entries, p.openShifts]
        .map(escapeCsv)
        .join(','),
    ),
    ['Total', '', '', report.totalHours.toFixed(2), '', '', ''].map(escapeCsv).join(','),
  ]
  return lines.join('\r\n')
}
