import type { PayPeriodType, StaffTimesheet, TimesheetStatus } from './timesheets'

export type TimesheetFlagKey = 'no_clock_out' | 'clocked_in' | 'edited' | 'overtime'

export interface TimesheetFlag {
  key: TimesheetFlagKey
  label: string
}

export interface TimesheetStatusView {
  label: string
  tone: 'amber' | 'emerald' | 'slate'
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function parseYmd(value: string): { m: number; d: number; y: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  return { y: Number(match[1]), m: Number(match[2]) - 1, d: Number(match[3]) }
}

/** "Nov 23 – 29" within a month, "Nov 30 – Dec 6" across months. */
export function formatPeriodLabel(start: string, end: string): string {
  const s = parseYmd(start)
  const e = parseYmd(end)
  if (!s || !e) return `${start} – ${end}`
  if (s.y === e.y && s.m === e.m) {
    return s.d === e.d ? `${MONTHS[s.m]} ${s.d}` : `${MONTHS[s.m]} ${s.d} – ${e.d}`
  }
  const yearSuffix = s.y === e.y ? '' : `, ${e.y}`
  const startYear = s.y === e.y ? '' : `, ${s.y}`
  return `${MONTHS[s.m]} ${s.d}${startYear} – ${MONTHS[e.m]} ${e.d}${yearSuffix}`
}

/** Moves the reference date one pay period back (-1) or forward (1). */
export function shiftReferenceDate(type: PayPeriodType, reference: Date, direction: -1 | 1): Date {
  const next = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate())
  if (type === 'monthly') {
    next.setDate(1)
    next.setMonth(next.getMonth() + direction)
    return next
  }
  next.setDate(next.getDate() + (type === 'biweekly' ? 14 : 7) * direction)
  return next
}

/** Plain-language status for the list. */
export function getStatusView(status: TimesheetStatus | string): TimesheetStatusView {
  switch (status) {
    case 'approved':
      return { label: 'Approved', tone: 'emerald' }
    case 'exported':
      return { label: 'Exported', tone: 'slate' }
    case 'submitted':
      return { label: 'Submitted', tone: 'amber' }
    default:
      return { label: 'Review', tone: 'amber' }
  }
}

/** Flags shown on a row. Nothing is returned when the timesheet needs no attention. */
export function deriveRowFlags(input: {
  overtimeHours?: number
  hasOpenShift?: boolean
  isStaleShift?: boolean
  hasEditedEntry?: boolean
}): TimesheetFlag[] {
  const flags: TimesheetFlag[] = []
  if (input.hasOpenShift) {
    flags.push(input.isStaleShift ? { key: 'no_clock_out', label: 'No clock-out' } : { key: 'clocked_in', label: 'Clocked in' })
  }
  if (input.hasEditedEntry) flags.push({ key: 'edited', label: 'Edited' })
  if ((input.overtimeHours || 0) > 0) flags.push({ key: 'overtime', label: 'Overtime' })
  return flags
}

/** Rows that need attention come first; otherwise the original order is kept. */
export function sortFlaggedFirst<T>(rows: T[], flagCount: (row: T) => number): T[] {
  return rows
    .map((row, index) => ({ row, index, flagged: flagCount(row) > 0 }))
    .sort((a, b) => Number(b.flagged) - Number(a.flagged) || a.index - b.index)
    .map((item) => item.row)
}

export function formatMoney(amount: number): string {
  const rounded = Math.round(amount * 100) / 100
  return `$${rounded.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`
}

export function formatHours(hours: number): string {
  return `${(Math.round(hours * 10) / 10).toFixed(1)} hrs`
}

/** "0 of 3 approved · $480 est. payroll" */
export function buildSummaryLine(
  timesheets: Array<Pick<StaffTimesheet, 'status' | 'grossPay'>>
): string {
  const approved = timesheets.filter((t) => t.status === 'approved' || t.status === 'exported').length
  const pay = timesheets.reduce((sum, t) => sum + (t.grossPay || 0), 0)
  return `${approved} of ${timesheets.length} approved · ${formatMoney(pay)} est. payroll`
}

/** Timesheets that "Approve all" would change. */
export function countUnapproved(timesheets: Array<Pick<StaffTimesheet, 'status'>>): number {
  return timesheets.filter((t) => t.status !== 'approved' && t.status !== 'exported').length
}
