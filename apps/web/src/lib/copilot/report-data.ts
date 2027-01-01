/**
 * Data gathering and aggregation for the Copilot child report tool (get_child_report). Loaders take the service-role client and ids so tests can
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
import { addDays, localDateTime, todayIn } from '@/lib/time-zone'
import { attendanceSummary } from '@/lib/learner-profile'
import { cleanName, cleanTitle, personName } from '@/lib/copilot/lookup'
import { sanitizePromptValue } from '@/lib/copilot/sanitize'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ReportAdmin = { from: (table: string) => any }

export const NOT_FOUND_STUDENT_MESSAGE = 'I could not find that student in your classes.'
export const REPORT_DEFAULT_DAYS = 30

const LIST_CAP = 8
const UPCOMING_CAP = 6

const minutesToClock = (m: number) =>
  `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const isoDay = (date: string) => `${date}T00:00:00Z`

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

export interface ReportItem {
  title: string
  date: string
  detail?: string
}

export interface ChildReportData {
  student: { id: string; name: string; gradeLevel: string; classes: string[] }
  period: ReportPeriod
  attendance: AttendanceFacts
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

