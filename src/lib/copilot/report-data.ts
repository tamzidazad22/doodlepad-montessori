/**
 * Data gathering and aggregation for the Copilot report tools (get_child_report,
 * summarize_schedule). Loaders take the service-role client and ids so tests can
 * pass a fake; aggregation functions are pure. A later parent-facing report or
 * emailed digest can reuse both.
 *
 * SECURITY: `admin` bypasses RLS. Every query here carries `.eq('school_id', schoolId)`.
 * Callers decide WHICH students/classes the viewer may see (teachers: only classes they
 * guide) and pass them in; this module never widens that scope.
 *
 * PRIVACY: these functions never select date of birth, medical, contact, address, pickup
 * or billing columns, and never select `private_note`, `student_feedback`, `family_update`
 * (unpublished draft) or session `private_notes`. Only what a parent can already see in
 * the portal is read: attendance and understanding marks, published family updates, the
 * child's submitted work, and milestone/activity/photo feed posts.
 */
import { addDays, formatRange, isDateString, localDateTime, mondayOf, todayIn } from '@/lib/week-calendar'
import { attendanceSummary } from '@/lib/learner-profile'
import { buildMasteryByStudent } from '@/lib/mastery-progress'
import { cleanName, cleanTitle, personName } from '@/lib/copilot/lookup'
import { sanitizePromptValue } from '@/lib/copilot/sanitize'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ReportAdmin = { from: (table: string) => any }

export const NOT_FOUND_STUDENT_MESSAGE = 'I could not find that student in your classes.'
export const REPORT_DEFAULT_DAYS = 30
export const MAX_SCHEDULE_DAYS = 31
export const MAX_SCHEDULE_SESSIONS = 60

const LIST_CAP = 8
const UPCOMING_CAP = 6
const MS_DAY = 86_400_000

const minutesToClock = (m: number) =>
  `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const isoDay = (date: string) => `${date}T00:00:00Z`
const weekdayName = (date: string) =>
  new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(new Date(isoDay(date)))
const round1 = (n: number) => Math.round(n * 10) / 10

const asStrings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const rowsOf = (res: { data?: unknown; error?: unknown } | null | undefined): Array<Record<string, unknown>> =>
  res && !res.error && Array.isArray(res.data) ? (res.data as Array<Record<string, unknown>>) : []

function snapshotTitle(snapshot: unknown): string {
  const title = snapshot && typeof snapshot === 'object' ? (snapshot as { title?: unknown }).title : undefined
  return cleanTitle(title) || 'Session'
}

// ---------------------------------------------------------------------------
// Child report
// ---------------------------------------------------------------------------

export interface ReportPeriod {
  from: string
  to: string
  days: number
}

/** Inclusive window of local dates ending today. */
export function resolveReportPeriod(today: string, days: number): ReportPeriod {
  const n = Math.min(180, Math.max(7, Math.trunc(days) || REPORT_DEFAULT_DAYS))
  return { from: addDays(today, -(n - 1)), to: today, days: n }
}

export interface AttendanceFacts {
  sessionsHeld: number
  marked: number
  unmarked: number
  present: number
  late: number
  absent: number
  excused: number
  /** Present or late over marked sessions, in whole percent. null when nothing was marked. */
  ratePercent: number | null
}

export function summarizeChildAttendance(
  heldSessionIds: string[],
  records: Array<{ session_id: string; attendance: string }>,
): AttendanceFacts {
  const held = new Set(heldSessionIds)
  const valid = ['unknown', 'present', 'absent', 'late', 'excused']
  const inPeriod = records.filter((r) => held.has(r.session_id) && valid.includes(r.attendance))
  const s = attendanceSummary(inPeriod as Array<{ attendance: 'unknown' | 'present' | 'absent' | 'late' | 'excused' }>)
  const attended = s.present + s.late
  return {
    sessionsHeld: held.size,
    marked: s.marked,
    unmarked: Math.max(0, held.size - s.marked),
    present: s.present,
    late: s.late,
    absent: s.absent,
    excused: s.excused,
    ratePercent: s.marked ? Math.round((attended / s.marked) * 100) : null,
  }
}

export interface MasteryFact {
  goal: string
  /** 0 to 4, derived from the teacher's understanding mark (same rule as the parent portal). */
  level: number
  stage: string
  /** Level now minus the first level seen in this period; null with a single observation. */
  change: number | null
  observations: number
  lastObserved: string | null
}

export function summarizeMastery(
  studentId: string,
  records: Array<{ session_id: string; completion: string; understanding: string; goal_refs: unknown }>,
  sessionInfo: Map<string, { startsAt: string; title: string }>,
  cap = LIST_CAP,
): { total: number; skills: MasteryFact[] } {
  const observed = records
    .filter((r) => r.understanding && r.understanding !== 'not_observed' && sessionInfo.has(r.session_id))
    .map((r) => ({
      student_id: studentId,
      session_id: r.session_id,
      completion: String(r.completion || ''),
      understanding: String(r.understanding),
      goal_refs: asStrings(r.goal_refs).map((g) => cleanTitle(g)).filter(Boolean),
      // Teacher wording is never carried into the report.
      student_feedback: null,
    }))
  const clean = new Map(
    [...sessionInfo].map(([id, v]) => [id, { startsAt: v.startsAt, title: cleanTitle(v.title) || 'Activity' }]),
  )
  const skills = buildMasteryByStudent([studentId], observed, clean, new Map())[studentId] ?? []
  const facts: MasteryFact[] = skills.map((s) => {
    const t = s.trajectory
    const last = t && t.length ? t[t.length - 1] : undefined
    return {
      goal: cleanTitle(s.name),
      level: s.level,
      stage: s.milestone ?? 'Introduced',
      change: t && t.length > 1 ? s.level - t[0].level : null,
      observations: t ? t.length : 1,
      lastObserved: last?.date ? String(last.date).slice(0, 10) : null,
    }
  })
  return { total: facts.length, skills: facts.slice(0, cap) }
}

export interface ReportItem {
  title: string
  date: string
  detail?: string
}

export interface ChildReportData {
  student: { id: string; name: string; gradeLevel: string; classes: string[] }
  period: ReportPeriod
  attendance: AttendanceFacts
  mastery: { total: number; skills: MasteryFact[] }
  work: { total: number; items: ReportItem[] }
  updates: { total: number; items: ReportItem[] }
  upcoming: Array<{ id: string; date: string; startTime: string; title: string; className: string }>
  dataGaps: string[]
}

export interface LoadChildReportArgs {
  schoolId: string
  studentId: string
  days: number
  timeZone: string
  now?: Date
  /** The classes (non-archived) this viewer may see that the student belongs to. */
  classes: Array<{ id: string; name: string }>
  /** Teacher scoping: only sessions of these classes. null for an operator. */
  restrictToClassIds: string[] | null
}

/**
 * Gathers the facts for one student. Returns null when the student is not in this school.
 * Callers MUST already have checked the viewer may see this student.
 */
export async function loadChildReportData(admin: ReportAdmin, args: LoadChildReportArgs): Promise<ChildReportData | null> {
  const { schoolId, studentId, timeZone } = args
  const now = args.now ?? new Date()
  const today = todayIn(timeZone, now)
  const period = resolveReportPeriod(today, args.days)
  const upcomingTo = addDays(today, 7)
  const failed: string[] = []

  const studentRes = await admin
    .from('students')
    .select('id,first_name,last_name,grade_level')
    .eq('school_id', schoolId)
    .eq('id', studentId)
    .maybeSingle()
  const student = studentRes?.data as Record<string, unknown> | null | undefined
  if (!student || studentRes.error) return null

  let sessionQuery = admin
    .from('learning_sessions')
    .select('id,class_id,activity_snapshot,starts_at,ends_at,status')
    .eq('school_id', schoolId)
    .contains('student_ids', [studentId])
    .neq('status', 'cancelled')
    // Wide UTC window; exact local-day filtering happens below.
    .gte('starts_at', isoDay(addDays(period.from, -1)))
    .lt('starts_at', isoDay(addDays(upcomingTo, 2)))
  if (args.restrictToClassIds) sessionQuery = sessionQuery.in('class_id', args.restrictToClassIds)
  const sessionRes = await sessionQuery.order('starts_at').limit(500)
  if (sessionRes?.error) failed.push('sessions')

  const classNames = new Map(args.classes.map((c) => [c.id, cleanName(c.name)]))
  const nowMs = now.getTime()
  const all = rowsOf(sessionRes).map((s) => {
    const startsAt = String(s.starts_at)
    const local = localDateTime(startsAt, timeZone)
    return {
      id: String(s.id),
      classId: String(s.class_id),
      title: snapshotTitle(s.activity_snapshot),
      startsAt,
      status: String(s.status),
      date: local.date,
      startMin: local.minutes,
      started: Date.parse(startsAt) <= nowMs,
    }
  })
  const held = all.filter((s) => s.started && s.date >= period.from && s.date <= period.to)
  const upcomingRows = all
    .filter((s) => !s.started && s.status === 'planned' && s.date <= upcomingTo)
    .slice(0, UPCOMING_CAP)
  const heldIds = held.map((s) => s.id)
  const sessionInfo = new Map(held.map((s) => [s.id, { startsAt: s.startsAt, title: s.title }]))

  const [recordRes, workRes, updateRes, feedOwnRes, feedClassRes] = await Promise.all([
    heldIds.length
      ? admin
          .from('learning_records')
          .select('session_id,attendance,completion,understanding,goal_refs')
          .eq('school_id', schoolId)
          .eq('student_id', studentId)
          .in('session_id', heldIds)
      : null,
    heldIds.length
      ? admin
          .from('learning_work')
          .select('id,session_id,submitted_at,resources')
          .eq('school_id', schoolId)
          .eq('student_id', studentId)
          .in('session_id', heldIds)
      : null,
    admin
      .from('family_learning_updates')
      .select('id,session_id,title,body,published_at')
      .eq('school_id', schoolId)
      .eq('student_id', studentId)
      .gte('published_at', isoDay(addDays(period.from, -1)))
      .order('published_at', { ascending: false })
      .limit(60),
    admin
      .from('daily_feed_entries')
      .select('id,entry_type,timestamp,title,description')
      .eq('school_id', schoolId)
      .contains('student_ids', [studentId])
      .in('entry_type', ['milestone', 'activity', 'photo'])
      .gte('timestamp', isoDay(addDays(period.from, -1)))
      .order('timestamp', { ascending: false })
      .limit(60),
    args.classes.length
      ? admin
          .from('daily_feed_entries')
          .select('id,entry_type,timestamp,title,description')
          .eq('school_id', schoolId)
          .in('class_id', args.classes.map((c) => c.id))
          .filter('student_ids', 'eq', '{}')
          .in('entry_type', ['milestone', 'activity', 'photo'])
          .gte('timestamp', isoDay(addDays(period.from, -1)))
          .order('timestamp', { ascending: false })
          .limit(60)
      : null,
  ])
  if (recordRes?.error) failed.push('attendance and learning observations')
  if (workRes?.error) failed.push('student work')
  if (updateRes?.error) failed.push('family updates')

  const records = rowsOf(recordRes).map((r) => ({
    session_id: String(r.session_id),
    attendance: String(r.attendance),
    completion: String(r.completion),
    understanding: String(r.understanding),
    goal_refs: r.goal_refs,
  }))
  const attendance = summarizeChildAttendance(heldIds, records)
  const mastery = summarizeMastery(studentId, records, sessionInfo)

  const workAll = rowsOf(workRes)
    .map((w) => {
      const info = sessionInfo.get(String(w.session_id))
      return {
        title: info?.title || 'Student work',
        date: String(w.submitted_at || info?.startsAt || '').slice(0, 10),
        detail: Array.isArray(w.resources) && w.resources.length ? `${w.resources.length} attached` : undefined,
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date))

  // Updates the parent portal already shows: published family updates and shareable feed posts.
  const inPeriod = (iso: unknown) => {
    if (typeof iso !== 'string' || !iso) return false
    const d = localDateTime(iso, timeZone).date
    return d >= period.from && d <= period.to
  }
  const seen = new Set<string>()
  const updatesAll: ReportItem[] = [
    ...rowsOf(updateRes)
      .filter((u) => inPeriod(u.published_at))
      .map((u) => ({
        title: cleanTitle(u.title) || 'Update for the family',
        date: localDateTime(String(u.published_at), timeZone).date,
        detail: sanitizePromptValue(u.body, 240) || undefined,
      })),
    ...[...rowsOf(feedOwnRes), ...rowsOf(feedClassRes)]
      .filter((e) => inPeriod(e.timestamp) && !seen.has(String(e.id)) && seen.add(String(e.id)))
      .map((e) => ({
        title: cleanTitle(e.title) || cleanTitle(e.entry_type) || 'Daily update',
        date: localDateTime(String(e.timestamp), timeZone).date,
        detail: sanitizePromptValue(e.description, 240) || undefined,
      })),
  ].sort((a, b) => b.date.localeCompare(a.date))

  const classes = args.classes.map((c) => cleanName(c.name))
  const dataGaps: string[] = []
  if (!args.classes.length) dataGaps.push('The student is not in any active class')
  if (!held.length) dataGaps.push('No sessions were held for this student in this period')
  if (held.length && attendance.marked === 0) dataGaps.push('No attendance records in this period')
  else if (attendance.unmarked > 0) dataGaps.push(`Attendance was not marked for ${attendance.unmarked} of ${held.length} sessions`)
  if (held.length && mastery.total === 0) dataGaps.push('No learning observations (understanding levels) were recorded in this period')
  if (held.length && workAll.length === 0) dataGaps.push('No student work was submitted in this period')
  if (updatesAll.length === 0) dataGaps.push('Nothing has been shared with the family in this period')
  if (upcomingRows.length === 0) dataGaps.push('No sessions are scheduled in the coming week')
  for (const f of failed) dataGaps.push(`Some data could not be loaded: ${f}`)

  return {
    student: {
      id: studentId,
      name: cleanName(personName(student.first_name, student.last_name)),
      gradeLevel: cleanTitle(student.grade_level),
      classes,
    },
    period,
    attendance,
    mastery,
    work: { total: workAll.length, items: workAll.slice(0, LIST_CAP) },
    updates: { total: updatesAll.length, items: updatesAll.slice(0, LIST_CAP) },
    upcoming: upcomingRows.map((s) => ({
      id: s.id,
      date: s.date,
      startTime: minutesToClock(s.startMin),
      title: s.title,
      className: classNames.get(s.classId) || 'Class',
    })),
    dataGaps,
  }
}

// ---------------------------------------------------------------------------
// Schedule
// ---------------------------------------------------------------------------

export interface ScheduleRange {
  from: string
  to: string
  days: number
  /** True when the requested range was longer than the cap and was shortened. */
  capped: boolean
}

/**
 * Resolves the schedule window. Default: Monday to Sunday of the current week in the school's
 * time zone. One bound given: a 7-day window starting/ending there. Reversed bounds are swapped.
 * Longer than 31 days is shortened. Returns null when a given date is not a real calendar date.
 */
export function resolveScheduleRange(
  input: { from?: string; to?: string },
  timeZone: string,
  now: Date = new Date(),
): ScheduleRange | null {
  if ((input.from !== undefined && !isDateString(input.from)) || (input.to !== undefined && !isDateString(input.to))) return null
  let from: string
  let to: string
  if (input.from && input.to) {
    from = input.from
    to = input.to
  } else if (input.from) {
    from = input.from
    to = addDays(from, 6)
  } else if (input.to) {
    to = input.to
    from = addDays(to, -6)
  } else {
    from = mondayOf(todayIn(timeZone, now))
    to = addDays(from, 6)
  }
  if (to < from) [from, to] = [to, from]
  const span = Math.round((Date.parse(isoDay(to)) - Date.parse(isoDay(from))) / MS_DAY) + 1
  const capped = span > MAX_SCHEDULE_DAYS
  if (capped) to = addDays(from, MAX_SCHEDULE_DAYS - 1)
  return { from, to, days: Math.min(span, MAX_SCHEDULE_DAYS), capped }
}

export interface ScheduleSession {
  id: string
  classId: string
  className: string
  activityTitle: string
  guideIds: string[]
  studentIds: string[]
  startsAt: string
  endsAt: string
  status: string
}

export interface ScheduleConflict {
  kind: 'guide' | 'student'
  personId: string
  sessionIds: [string, string]
}

/**
 * Pairs of sessions that overlap in time and share a guide or a student. Sessions that merely
 * touch (one ends exactly when the next starts) are not conflicts. Cancelled sessions are ignored.
 */
export function detectConflicts(sessions: ScheduleSession[]): ScheduleConflict[] {
  const live = sessions
    .filter((s) => s.status !== 'cancelled')
    .map((s) => ({ s, start: Date.parse(s.startsAt), end: Date.parse(s.endsAt) }))
    .filter((x) => Number.isFinite(x.start) && Number.isFinite(x.end))
  const byPerson = new Map<string, { kind: 'guide' | 'student'; personId: string; items: typeof live }>()
  const add = (kind: 'guide' | 'student', id: string, item: (typeof live)[number]) => {
    const key = `${kind}:${id}`
    const entry = byPerson.get(key) ?? { kind, personId: id, items: [] }
    entry.items.push(item)
    byPerson.set(key, entry)
  }
  for (const item of live) {
    for (const id of new Set(item.s.guideIds)) add('guide', id, item)
    for (const id of new Set(item.s.studentIds)) add('student', id, item)
  }
  const out: ScheduleConflict[] = []
  for (const { kind, personId, items } of byPerson.values()) {
    const sorted = [...items].sort((a, b) => a.start - b.start || a.end - b.end)
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length && sorted[j].start < sorted[i].end; j++) {
        out.push({ kind, personId, sessionIds: [sorted[i].s.id, sorted[j].s.id] })
      }
    }
  }
  return out
}

export interface ScheduleDaySession {
  id: string
  start: string
  end: string
  durationMinutes: number
  className: string
  activityTitle: string
  guides: string[]
  studentCount: number
  status: string
}
export interface ScheduleDay {
  date: string
  weekday: string
  sessions: ScheduleDaySession[]
}

export interface ScheduleAggregate {
  days: ScheduleDay[]
  totals: { sessions: number; scheduledHours: number; perClass: Array<{ classId: string; className: string; sessions: number }> }
  cancelled: number
  truncated: boolean
  /** Non-cancelled sessions inside the range, in time order (untruncated). */
  live: ScheduleSession[]
}

/** Groups sessions by local day in the range; cancelled ones are only counted. Pure. */
export function aggregateSchedule(
  sessions: ScheduleSession[],
  range: { from: string; to: string },
  timeZone: string,
  guideNames: Map<string, string>,
  maxSessions = MAX_SCHEDULE_SESSIONS,
): ScheduleAggregate {
  const placed = sessions
    .map((s) => ({ s, from: localDateTime(s.startsAt, timeZone), to: localDateTime(s.endsAt, timeZone) }))
    .filter((p) => p.from.date >= range.from && p.from.date <= range.to)
    .sort((a, b) => Date.parse(a.s.startsAt) - Date.parse(b.s.startsAt))
  const cancelled = placed.filter((p) => p.s.status === 'cancelled').length
  const live = placed.filter((p) => p.s.status !== 'cancelled')

  const minutes = (s: ScheduleSession) => Math.max(0, Math.round((Date.parse(s.endsAt) - Date.parse(s.startsAt)) / 60000))
  const perClass = new Map<string, { classId: string; className: string; sessions: number }>()
  let totalMinutes = 0
  for (const { s } of live) {
    totalMinutes += minutes(s)
    const e = perClass.get(s.classId) ?? { classId: s.classId, className: s.className, sessions: 0 }
    e.sessions += 1
    perClass.set(s.classId, e)
  }

  const shown = live.slice(0, maxSessions)
  const byDate = new Map<string, ScheduleDay>()
  for (const { s, from, to } of shown) {
    const day = byDate.get(from.date) ?? { date: from.date, weekday: weekdayName(from.date), sessions: [] }
    day.sessions.push({
      id: s.id,
      start: minutesToClock(from.minutes),
      end: minutesToClock(to.minutes),
      durationMinutes: minutes(s),
      className: s.className,
      activityTitle: s.activityTitle,
      guides: s.guideIds.map((g) => guideNames.get(g)).filter((n): n is string => Boolean(n)),
      studentCount: s.studentIds.length,
      status: s.status,
    })
    byDate.set(from.date, day)
  }
  return {
    days: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)),
    totals: {
      sessions: live.length,
      scheduledHours: round1(totalMinutes / 60),
      perClass: [...perClass.values()].sort((a, b) => b.sessions - a.sessions || a.className.localeCompare(b.className)),
    },
    cancelled,
    truncated: live.length > shown.length,
    live: live.map((p) => p.s),
  }
}

export interface LoadScheduleArgs {
  schoolId: string
  range: { from: string; to: string }
  /** Teacher scoping: only these classes. null for an operator. */
  restrictToClassIds: string[] | null
  classId?: string
  guideId?: string
}

/** Raw sessions for a range (wide UTC window; callers filter by local day). Names are sanitized. */
export async function loadScheduleSessions(
  admin: ReportAdmin,
  args: LoadScheduleArgs,
): Promise<{ sessions: ScheduleSession[]; failed: boolean }> {
  if (args.restrictToClassIds && args.restrictToClassIds.length === 0) return { sessions: [], failed: false }
  let query = admin
    .from('learning_sessions')
    .select('id,class_id,activity_snapshot,guide_ids,student_ids,starts_at,ends_at,status')
    .eq('school_id', args.schoolId)
    .gte('starts_at', isoDay(addDays(args.range.from, -1)))
    .lt('starts_at', isoDay(addDays(args.range.to, 2)))
  if (args.restrictToClassIds) query = query.in('class_id', args.restrictToClassIds)
  if (args.classId) query = query.eq('class_id', args.classId)
  if (args.guideId) query = query.contains('guide_ids', [args.guideId])
  const res = await query.order('starts_at').limit(1000)
  const rows = rowsOf(res)
  const classIds = [...new Set(rows.map((r) => String(r.class_id)))]
  const classRes = classIds.length
    ? await admin.from('school_classes').select('id,name').eq('school_id', args.schoolId).in('id', classIds)
    : null
  const names = new Map(rowsOf(classRes).map((c) => [String(c.id), cleanName(c.name)]))
  return {
    failed: Boolean(res?.error || classRes?.error),
    sessions: rows.map((r) => ({
      id: String(r.id),
      classId: String(r.class_id),
      className: names.get(String(r.class_id)) || 'Class',
      activityTitle: snapshotTitle(r.activity_snapshot),
      guideIds: asStrings(r.guide_ids),
      studentIds: asStrings(r.student_ids),
      startsAt: String(r.starts_at),
      endsAt: String(r.ends_at),
      status: String(r.status),
    })),
  }
}

/** Active classes (from `classes`) that have no non-cancelled session in the range. */
export function findScheduleGaps(
  classes: Array<{ id: string; name: string }>,
  live: ScheduleSession[],
): Array<{ classId: string; className: string }> {
  const busy = new Set(live.map((s) => s.classId))
  return classes.filter((c) => !busy.has(c.id)).map((c) => ({ classId: c.id, className: cleanName(c.name) }))
}

export const scheduleRangeLabel = (r: { from: string; to: string }) => formatRange(r.from, r.to)
