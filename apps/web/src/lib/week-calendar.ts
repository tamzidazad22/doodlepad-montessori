export type CalendarSession = {
  id: string
  className: string
  title: string
  teachers: string[]
  startsAt: string
  endsAt: string
  status: 'planned' | 'completed'
}

export type PlacedEvent = CalendarSession & {
  startMin: number
  endMin: number
  lane: number
  lanes: number
}

export type CalendarDay = { date: string; weekday: string; day: string; events: PlacedEvent[] }

export type CalendarMonthDay = {
  date: string
  day: string
  isCurrentMonth: boolean
  isToday: boolean
  weekday: string
  sessions: (CalendarSession & { startMin: number; endMin: number })[]
}

export type CalendarMonth = {
  monthKey: string
  title: string
  days: CalendarMonthDay[]
  start: string
  end: string
}

export type CalendarWeek = {
  start: string
  end: string
  days: CalendarDay[]
  startHour: number
  endHour: number
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const DEFAULT_START_HOUR = 8
const DEFAULT_END_HOUR = 18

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

// Side-by-side lanes for sessions that overlap in time within one day.
export function layoutDay(
  events: (CalendarSession & { startMin: number; endMin: number })[],
): PlacedEvent[] {
  const sorted = [...events].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin)
  const placed: PlacedEvent[] = []
  let cluster: PlacedEvent[] = []
  let clusterEnd = -1
  let laneEnds: number[] = []
  const closeCluster = () => {
    cluster.forEach((e) => (e.lanes = laneEnds.length))
    placed.push(...cluster)
    cluster = []
    laneEnds = []
  }
  for (const event of sorted) {
    if (cluster.length && event.startMin >= clusterEnd) closeCluster()
    let lane = laneEnds.findIndex((end) => end <= event.startMin)
    if (lane === -1) lane = laneEnds.length
    laneEnds[lane] = event.endMin
    cluster.push({ ...event, lane, lanes: 1 })
    clusterEnd = Math.max(clusterEnd, event.endMin)
  }
  if (cluster.length) closeCluster()
  return placed
}

const weekday = new Intl.DateTimeFormat('en-CA', { weekday: 'short', timeZone: 'UTC' })

/**
 * Builds the Monday-first week containing `weekOf`. Saturday and Sunday appear only when a
 * session falls on them; the visible hours stretch to fit the earliest and latest session.
 */
export function buildWeek(weekOf: string, sessions: CalendarSession[], timeZone: string): CalendarWeek {
  const start = mondayOf(weekOf)
  const dates = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const byDate = new Map<string, (CalendarSession & { startMin: number; endMin: number })[]>(
    dates.map((d) => [d, []]),
  )
  for (const s of sessions) {
    const from = localDateTime(s.startsAt, timeZone)
    const to = localDateTime(s.endsAt, timeZone)
    const bucket = byDate.get(from.date)
    if (!bucket) continue
    // A session running past midnight is shown until the end of its first day.
    const endMin = to.date === from.date ? Math.max(to.minutes, from.minutes + 15) : 1440
    bucket.push({ ...s, startMin: from.minutes, endMin })
  }
  const dayCount = byDate.get(dates[6])!.length ? 7 : byDate.get(dates[5])!.length ? 6 : 5
  const days = dates.slice(0, dayCount).map((date) => ({
    date,
    weekday: weekday.format(new Date(toMs(date))),
    day: String(Number(date.slice(8))),
    events: layoutDay(byDate.get(date)!),
  }))
  const all = days.flatMap((d) => d.events)
  const startHour = all.length
    ? Math.min(DEFAULT_START_HOUR, Math.floor(Math.min(...all.map((e) => e.startMin)) / 60))
    : DEFAULT_START_HOUR
  const endHour = all.length
    ? Math.max(DEFAULT_END_HOUR, Math.ceil(Math.max(...all.map((e) => e.endMin)) / 60))
    : DEFAULT_END_HOUR
  return { start, end: addDays(start, dayCount - 1), days, startHour, endHour }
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

export function hourLabel(hour: number) {
  const h = hour % 24
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'am' : 'pm'}`
}

export function clockLabel(minutes: number) {
  const h = Math.floor(minutes / 60) % 24
  return `${h % 12 === 0 ? 12 : h % 12}:${String(minutes % 60).padStart(2, '0')}`
}

export function compactTimeLabel(minutes: number) {
  const h24 = Math.floor(minutes / 60) % 24
  const mins = minutes % 60
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  const ampm = h24 < 12 ? 'a' : 'p'
  return mins === 0 ? `${h12}${ampm}` : `${h12}:${String(mins).padStart(2, '0')}${ampm}`
}

export function addMonths(monthKey: string, delta: number) {
  const [y, m] = monthKey.slice(0, 7).split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + delta, 1))
  const nextY = d.getUTCFullYear()
  const nextM = String(d.getUTCMonth() + 1).padStart(2, '0')
  return `${nextY}-${nextM}`
}

export function buildMonth(
  monthDate: string,
  sessions: CalendarSession[],
  timeZone: string,
  today: string,
): CalendarMonth {
  const [yStr, mStr] = monthDate.slice(0, 7).split('-')
  const year = Number(yStr)
  const monthNum = Number(mStr)
  const monthKey = `${year}-${String(monthNum).padStart(2, '0')}`
  const firstDate = `${monthKey}-01`
  const daysInMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate()
  const lastDate = `${monthKey}-${String(daysInMonth).padStart(2, '0')}`

  const gridStart = mondayOf(firstDate)
  const lastDayUtc = new Date(toMs(lastDate)).getUTCDay()
  const daysToSunday = (7 - lastDayUtc) % 7
  const gridEnd = addDays(lastDate, daysToSunday)

  const totalDays = Math.round((toMs(gridEnd) - toMs(gridStart)) / 86400000) + 1
  const gridDates = Array.from({ length: totalDays }, (_, i) => addDays(gridStart, i))

  const byDate = new Map<string, (CalendarSession & { startMin: number; endMin: number })[]>(
    gridDates.map((d) => [d, []]),
  )
  for (const s of sessions) {
    const from = localDateTime(s.startsAt, timeZone)
    const to = localDateTime(s.endsAt, timeZone)
    const bucket = byDate.get(from.date)
    if (!bucket) continue
    const endMin = to.date === from.date ? Math.max(to.minutes, from.minutes + 15) : 1440
    bucket.push({ ...s, startMin: from.minutes, endMin })
  }

  const weekdayFmt = new Intl.DateTimeFormat('en-CA', { weekday: 'short', timeZone: 'UTC' })
  const days: CalendarMonthDay[] = gridDates.map((date) => {
    const dayEvents = (byDate.get(date) || []).sort((a, b) => a.startMin - b.startMin)
    return {
      date,
      day: String(Number(date.slice(8))),
      isCurrentMonth: date.slice(0, 7) === monthKey,
      isToday: date === today,
      weekday: weekdayFmt.format(new Date(toMs(date))),
      sessions: dayEvents,
    }
  })

  const monthTitleFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const title = monthTitleFormatter.format(new Date(Date.UTC(year, monthNum - 1, 1)))

  return {
    monthKey,
    title,
    days,
    start: gridStart,
    end: gridEnd,
  }
}
