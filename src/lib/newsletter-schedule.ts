import { isDateString } from '@/lib/week-calendar'

// Pure schedule-send rules for newsletters. No server-only, no Supabase: the time zone maths,
// validation, presets and due selection are all unit tested. Times are entered in the SCHOOL's
// time zone and stored as one absolute instant (timestamptz), so the cron job never needs the zone.

/** Furthest ahead a send can be scheduled. */
export const MAX_SCHEDULE_DAYS = 90
/** A scheduled time must be at least this far away, so the cron job cannot miss it mid-request. */
export const MIN_LEAD_MS = 2 * 60 * 1000
/** A failed attempt is retried on the next cron run until this many attempts have been made. */
export const MAX_SEND_ATTEMPTS = 3
/** A newsletter claimed for sending but never finished (the function died) is released after this long. */
export const STALE_SENDING_MS = 10 * 60 * 1000
/** Longest failure note stored with a newsletter. */
export const SCHEDULE_ERROR_MAX_LENGTH = 500
/** Newsletters sent per cron run, to stay inside the function time limit. */
export const CRON_BATCH = 3

export type ScheduleStatus = 'draft' | 'scheduled' | 'sending' | 'failed' | 'sent'

type Parts = { year: number; month: number; day: number; hour: number; minute: number }

const formatters = new Map<string, Intl.DateTimeFormat>()
function partsFormatter(timeZone: string) {
  let f = formatters.get(timeZone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
    formatters.set(timeZone, f)
  }
  return f
}

/** The wall-clock date and time in `timeZone` at the instant `ms`. */
export function localParts(ms: number, timeZone: string): Parts {
  const out: Record<string, number> = {}
  for (const p of partsFormatter(timeZone).formatToParts(new Date(ms))) {
    if (p.type !== 'literal') out[p.type] = Number(p.value)
  }
  return { year: out.year, month: out.month, day: out.day, hour: out.hour % 24, minute: out.minute }
}

const asUtcMs = (p: Parts) => Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
const offsetMs = (ms: number, timeZone: string) => asUtcMs(localParts(ms, timeZone)) - Math.floor(ms / 60000) * 60000

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/

/**
 * The instant for a wall-clock date (yyyy-mm-dd) and time (HH:mm) in `timeZone`. Null when the input is
 * malformed or that local time does not exist (the hour skipped when clocks go forward). When a local
 * time happens twice (clocks go back) one of the two is used.
 */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): Date | null {
  if (!isDateString(date)) return null
  const m = TIME.exec(time)
  if (!m) return null
  const [y, mo, d] = date.split('-').map(Number)
  const wanted: Parts = { year: y, month: mo, day: d, hour: Number(m[1]), minute: Number(m[2]) }
  const guess = asUtcMs(wanted)
  const first = guess - offsetMs(guess, timeZone)
  for (const candidate of [guess - offsetMs(first, timeZone), first]) {
    if (asUtcMs(localParts(candidate, timeZone)) === guess) return new Date(candidate)
  }
  return null
}

export type ScheduleCheck = { ok: true; scheduledFor: string } | { ok: false; error: string }

/** Validates a date and time typed by the operator, in the school's zone. */
export function validateSchedule(
  input: { date: unknown; time: unknown; timeZone: string },
  now: Date = new Date(),
): ScheduleCheck {
  if (typeof input.date !== 'string' || !isDateString(input.date) || typeof input.time !== 'string' || !TIME.test(input.time))
    return { ok: false, error: 'Choose a date and a time.' }
  const at = zonedTimeToUtc(input.date, input.time, input.timeZone)
  if (!at) return { ok: false, error: 'That time does not exist on that day because the clocks change. Pick a different time.' }
  if (at.getTime() < now.getTime() + MIN_LEAD_MS) return { ok: false, error: 'Choose a time in the future.' }
  if (at.getTime() > now.getTime() + MAX_SCHEDULE_DAYS * 86400000)
    return { ok: false, error: `Choose a time within the next ${MAX_SCHEDULE_DAYS} days.` }
  return { ok: true, scheduledFor: at.toISOString() }
}

export type SchedulePreset = { id: string; label: string; date: string; time: string }

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** The next occurrence of `weekday` (0 = Sunday) at `time` in the school's zone that is still in the future. */
export function nextWeekdayAt(weekday: number, time: string, timeZone: string, now: Date = new Date()) {
  const start = localParts(now.getTime(), timeZone)
  for (let i = 0; i <= 14; i += 1) {
    const day = new Date(Date.UTC(start.year, start.month - 1, start.day + i))
    if (day.getUTCDay() !== weekday) continue
    const date = day.toISOString().slice(0, 10)
    const at = zonedTimeToUtc(date, time, timeZone)
    if (at && at.getTime() >= now.getTime() + MIN_LEAD_MS) return { date, time }
  }
  return null
}

const clock12 = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** Quick picks for the schedule form: next Monday morning and next Wednesday at noon. */
export function schedulePresets(timeZone: string, now: Date = new Date()): SchedulePreset[] {
  const picks: Array<[number, string, string]> = [
    [1, '08:00', 'monday-morning'],
    [3, '12:00', 'wednesday-noon'],
  ]
  const out: SchedulePreset[] = []
  for (const [weekday, time, id] of picks) {
    const next = nextWeekdayAt(weekday, time, timeZone, now)
    if (next) out.push({ id, label: `Next ${WEEKDAYS[weekday]} at ${clock12(time)}`, ...next })
  }
  return out
}

/** "Mon, Dec 7 at 8:00 AM EST" for an instant, in the school's zone. */
export function formatScheduledFor(iso: string, timeZone: string): string {
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return ''
  const date = new Intl.DateTimeFormat('en-CA', { timeZone, weekday: 'short', month: 'short', day: 'numeric' }).format(at)
  const time = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(at)
  const zone =
    new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'short' }).formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? ''
  return `${date} at ${time}${zone ? ` ${zone}` : ''}`
}

/** "Eastern Standard Time (America/Toronto)" for the schedule form. */
export function zoneLabel(timeZone: string, now: Date = new Date()): string {
  const name = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'long' }).formatToParts(now).find((p) => p.type === 'timeZoneName')?.value
  return name ? `${name} (${timeZone})` : timeZone
}

/** Date and time inputs (school zone) for an existing instant, to prefill Reschedule. */
export function toDateAndTime(iso: string, timeZone: string): { date: string; time: string } | null {
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return null
  const p = localParts(ms, timeZone)
  const two = (n: number) => String(n).padStart(2, '0')
  return { date: `${p.year}-${two(p.month)}-${two(p.day)}`, time: `${two(p.hour)}:${two(p.minute)}` }
}

export type DueRow = { id: string; status: string; scheduled_for: string | null }

/** Scheduled rows whose time has come, oldest first, at most `limit`. */
export function selectDue<T extends DueRow>(rows: readonly T[], now: Date, limit: number = CRON_BATCH): T[] {
  return rows
    .filter((r) => r.status === 'scheduled' && r.scheduled_for !== null && Date.parse(r.scheduled_for) <= now.getTime())
    .sort((a, b) => Date.parse(a.scheduled_for as string) - Date.parse(b.scheduled_for as string))
    .slice(0, Math.max(0, limit))
}

/** A 'sending' row whose claim is old enough that the run which took it must have died. */
export function isStaleSending(row: { status: string; send_claimed_at: string | null }, now: Date): boolean {
  if (row.status !== 'sending') return false
  const claimed = row.send_claimed_at ? Date.parse(row.send_claimed_at) : NaN
  return Number.isNaN(claimed) || claimed <= now.getTime() - STALE_SENDING_MS
}

/** After a failed attempt: try again on the next run, or give up and show the failure. */
export function afterFailure(attempts: number, retryable: boolean): 'scheduled' | 'failed' {
  return retryable && attempts < MAX_SEND_ATTEMPTS ? 'scheduled' : 'failed'
}

type Bad = { ok: false; status: number; error: string }
export type ParsedScheduleRequest = { ok: true; value: { id: string; version: number; date: string; time: string } } | Bad
export type ParsedCancelRequest = { ok: true; value: { id: string; version: number } } | Bad

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const obj = (b: unknown) => (b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {})

function idAndVersion(b: Record<string, unknown>): { ok: true; id: string; version: number } | Bad {
  if (typeof b.id !== 'string' || !UUID.test(b.id)) return { ok: false, status: 400, error: 'Choose a newsletter.' }
  if (typeof b.version !== 'number' || !Number.isInteger(b.version) || b.version < 1)
    return { ok: false, status: 409, error: 'Refresh the page before scheduling this newsletter.' }
  return { ok: true, id: b.id, version: b.version }
}

/** POST /api/newsletters/schedule body: { id, version, date, time }. Anything else (a school id, a zone) is ignored. */
export function parseScheduleRequest(body: unknown): ParsedScheduleRequest {
  const b = obj(body)
  const base = idAndVersion(b)
  if (!base.ok) return base
  if (typeof b.date !== 'string' || typeof b.time !== 'string') return { ok: false, status: 422, error: 'Choose a date and a time.' }
  return { ok: true, value: { id: base.id, version: base.version, date: b.date, time: b.time } }
}

/** POST /api/newsletters/schedule/cancel body: { id, version }. */
export function parseCancelRequest(body: unknown): ParsedCancelRequest {
  const base = idAndVersion(obj(body))
  if (!base.ok) return base
  return { ok: true, value: { id: base.id, version: base.version } }
}
