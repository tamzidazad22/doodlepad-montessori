// Calendar-date and time-zone helpers shared by attendance, newsletters, billing and reports.
// Dates are yyyy-mm-dd strings; weeks run Monday to Sunday.

const DATE = /^\d{4}-\d{2}-\d{2}$/

export function isDateString(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE.test(value)) return false
  const ms = Date.parse(`${value}T00:00:00Z`)
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value
}

const toMs = (date: string) => Date.parse(`${date}T00:00:00Z`)
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export function addDays(date: string, days: number) {
  return fromMs(toMs(date) + days * 86400000)
}

// Monday of the week containing `date` (weeks run Monday to Sunday).
export function mondayOf(date: string) {
  const sinceMonday = (new Date(toMs(date)).getUTCDay() + 6) % 7
  return addDays(date, -sinceMonday)
}

const formatters = new Map<string, Intl.DateTimeFormat>()
function partsFormatter(timeZone: string) {
  let f = formatters.get(timeZone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
    formatters.set(timeZone, f)
  }
  return f
}

// Calendar date and minutes since midnight of an instant, in the given time zone.
export function localDateTime(iso: string, timeZone: string) {
  const parts = Object.fromEntries(
    partsFormatter(timeZone)
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value]),
  )
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  }
}

export function todayIn(timeZone: string, now = new Date()) {
  return localDateTime(now.toISOString(), timeZone).date
}

const month = new Intl.DateTimeFormat('en-CA', { month: 'short', timeZone: 'UTC' })

// "Nov 2 – 6, 2026", "Oct 26 – Nov 1, 2026" or "Dec 28, 2026 – Jan 1, 2027".
export function formatRange(startDate: string, endDate: string) {
  const a = new Date(toMs(startDate))
  const b = new Date(toMs(endDate))
  const dayA = a.getUTCDate()
  const dayB = b.getUTCDate()
  const yearA = a.getUTCFullYear()
  const yearB = b.getUTCFullYear()
  if (yearA !== yearB)
    return `${month.format(a)} ${dayA}, ${yearA} – ${month.format(b)} ${dayB}, ${yearB}`
  if (a.getUTCMonth() !== b.getUTCMonth())
    return `${month.format(a)} ${dayA} – ${month.format(b)} ${dayB}, ${yearB}`
  return `${month.format(a)} ${dayA} – ${dayB}, ${yearB}`
}

export function addMonths(monthKey: string, delta: number) {
  const [y, m] = monthKey.slice(0, 7).split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + delta, 1))
  const nextY = d.getUTCFullYear()
  const nextM = String(d.getUTCMonth() + 1).padStart(2, '0')
  return `${nextY}-${nextM}`
}

export function normalizeTimeZone(zone?: string | null): string {
  if (!zone || typeof zone !== 'string') return 'America/New_York'
  const trimmed = zone.trim()
  if (!trimmed) return 'America/New_York'

  const upper = trimmed.toUpperCase()
  const map: Record<string, string> = {
    CST: 'America/Chicago',
    CDT: 'America/Chicago',
    CT: 'America/Chicago',
    EST: 'America/New_York',
    EDT: 'America/New_York',
    ET: 'America/New_York',
    PST: 'America/Los_Angeles',
    PDT: 'America/Los_Angeles',
    PT: 'America/Los_Angeles',
    MST: 'America/Denver',
    MDT: 'America/Denver',
    MT: 'America/Denver',
    AKST: 'America/Anchorage',
    AKDT: 'America/Anchorage',
    HST: 'Pacific/Honolulu',
    HDT: 'Pacific/Honolulu',
  }
  if (map[upper]) return map[upper]

  try {
    new Intl.DateTimeFormat('en', { timeZone: trimmed })
    return trimmed
  } catch {
    return 'America/New_York'
  }
}
export function zonedInput(iso: string, zone: string) {
  const normalizedZone = normalizeTimeZone(zone)
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: normalizedZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso))
  const get = (k: string) => p.find((x) => x.type === k)?.value
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`
}
export function zonedIso(input: string, zone: string) {
  const normalizedZone = normalizeTimeZone(zone)
  let guess = Date.parse(input + 'Z')
  if (!Number.isFinite(guess)) throw new Error('Choose a valid date and time.')
  for (let i = 0; i < 3; i++) {
    const rendered = zonedInput(new Date(guess).toISOString(), normalizedZone)
    const delta = Date.parse(input + 'Z') - Date.parse(rendered + 'Z')
    if (!delta) return new Date(guess).toISOString()
    guess += delta
  }
  throw new Error('This local time does not exist because the clocks change. Choose another time.')
}
