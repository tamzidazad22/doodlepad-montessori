// Submitted vs on-time assignment tracking. Pure logic: no database, no server-only imports.
//
// Rules (no migration; derived from learning_sessions and learning_work):
// - A session's due time is its ends_at.
// - On time: the FIRST submission was at or before ends_at. The first submission is the earliest
//   valid timestamp among revision_history[].submitted_at and submitted_at, so a resubmission after
//   a revision request never changes the result.
// - Late: the first submission came after ends_at.
// - Missing: the session ended, is not cancelled, and there is no work row.
// - Open: the session has not ended yet and there is no work row.
// - Excluded: cancelled sessions and sessions with an unreadable ends_at.

export type AssignmentStatus = 'on_time' | 'late' | 'missing' | 'open' | 'excluded'

export type TrackedSession = {
  id: string
  status: string
  ends_at: string
  student_ids?: string[] | null
}

export type TrackedWork = {
  session_id: string
  student_id?: string | null
  submitted_at?: string | null
  revision_history?: Array<{ submitted_at?: string | null }> | null
}

export type AssignmentStats = {
  assigned: number
  submitted: number
  onTime: number
  late: number
  missing: number
  open: number
  /** Share of submitted work that was on time, 0 to 1. Null when nothing has been submitted. */
  onTimeRate: number | null
}

export type DateRange = { from?: string | null; to?: string | null }

const time = (iso: unknown): number => (typeof iso === 'string' && iso ? Date.parse(iso) : NaN)

/** The earliest readable submission time of a work row, or NaN when none is readable. */
export function firstSubmittedAt(work: TrackedWork): number {
  const stamps = [
    ...(Array.isArray(work.revision_history) ? work.revision_history.map((h) => time(h?.submitted_at)) : []),
    time(work.submitted_at),
  ].filter((t) => Number.isFinite(t))
  return stamps.length ? Math.min(...stamps) : NaN
}

/**
 * Classifies one learner's assignment for one session. `now` is epoch milliseconds or a Date.
 * A work row with no readable timestamp at all counts as on time: the learner did submit and we
 * cannot show they were late.
 */
export function classifyWork(
  session: TrackedSession,
  work: TrackedWork | null | undefined,
  now: number | Date,
): AssignmentStatus {
  if (session.status === 'cancelled') return 'excluded'
  const due = time(session.ends_at)
  if (!Number.isFinite(due)) return 'excluded'
  if (work) {
    const first = firstSubmittedAt(work)
    return Number.isFinite(first) && first > due ? 'late' : 'on_time'
  }
  const current = now instanceof Date ? now.getTime() : now
  if (!Number.isFinite(current)) return 'open'
  return due < current ? 'missing' : 'open'
}

const emptyStats = (): AssignmentStats => ({
  assigned: 0,
  submitted: 0,
  onTime: 0,
  late: 0,
  missing: 0,
  open: 0,
  onTimeRate: null,
})

function inRange(session: TrackedSession, range?: DateRange): boolean {
  if (!range) return true
  const due = time(session.ends_at)
  const from = time(range.from)
  const to = time(range.to)
  if (Number.isFinite(from) && !(due >= from)) return false
  if (Number.isFinite(to) && !(due <= to)) return false
  return true
}

/** One work row per session for a student; if duplicates exist the earliest submission wins. */
function workBySession(workRows: TrackedWork[], studentId: string): Map<string, TrackedWork> {
  const map = new Map<string, TrackedWork>()
  for (const w of workRows) {
    if (!w || w.student_id !== studentId) continue
    const have = map.get(w.session_id)
    if (!have) map.set(w.session_id, w)
    else {
      const a = firstSubmittedAt(have)
      const b = firstSubmittedAt(w)
      if (Number.isFinite(b) && (!Number.isFinite(a) || b < a)) map.set(w.session_id, w)
    }
  }
  return map
}

export function studentAssignmentStats(
  sessions: TrackedSession[],
  workRows: TrackedWork[],
  studentId: string,
  now: number | Date,
  range?: DateRange,
): AssignmentStats {
  const stats = emptyStats()
  const work = workBySession(workRows, studentId)
  const seen = new Set<string>()
  for (const s of sessions) {
    if (!s || seen.has(s.id)) continue
    seen.add(s.id)
    if (!Array.isArray(s.student_ids) || !s.student_ids.includes(studentId)) continue
    if (!inRange(s, range)) continue
    const status = classifyWork(s, work.get(s.id), now)
    if (status === 'excluded') continue
    stats.assigned++
    if (status === 'on_time') {
      stats.submitted++
      stats.onTime++
    } else if (status === 'late') {
      stats.submitted++
      stats.late++
    } else if (status === 'missing') stats.missing++
    else stats.open++
  }
  stats.onTimeRate = stats.submitted > 0 ? stats.onTime / stats.submitted : null
  return stats
}

/** Stats for every student on the roster, keyed by student id. */
export function classAssignmentStats(
  sessions: TrackedSession[],
  workRows: TrackedWork[],
  studentIds: string[],
  now: number | Date,
  range?: DateRange,
): Record<string, AssignmentStats> {
  const out: Record<string, AssignmentStats> = {}
  for (const id of new Set(studentIds)) out[id] = studentAssignmentStats(sessions, workRows, id, now, range)
  return out
}

/** The label a learner or teacher sees next to a past-due item, or null when nothing needs flagging. */
export function dueBadge(status: AssignmentStatus): 'Late' | 'Missing' | null {
  return status === 'late' ? 'Late' : status === 'missing' ? 'Missing' : null
}

// ---- API access rules (pure, so they can be tested without Next) ----

export type StatsViewer = {
  role: 'operator' | 'teacher_guide' | 'parent' | 'student' | string
  /** Class ids the viewer may see: all school classes for an operator, assigned classes for a teacher. */
  classIds: string[]
  /** Student ids the viewer may see: assigned learners, linked admitted children, or the student themself. */
  studentIds: string[]
}

export type StatsDecision =
  | { ok: true; scope: { studentId: string } | { classId: string } }
  | { ok: false; status: 400 | 403; error: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function authorizeStatsRequest(
  viewer: StatsViewer,
  query: { studentId?: string | null; classId?: string | null },
): StatsDecision {
  const studentId = query.studentId || null
  const classId = query.classId || null
  if (!!studentId === !!classId) return { ok: false, status: 400, error: 'Choose either a learner or a class.' }
  const target = (studentId ?? classId) as string
  if (!UUID.test(target)) return { ok: false, status: 400, error: 'That id is not valid.' }
  const denied: StatsDecision = { ok: false, status: 403, error: 'You do not have access to these records.' }
  const role = viewer.role
  if (classId) {
    if (role !== 'operator' && role !== 'teacher_guide') return denied
    return viewer.classIds.includes(classId) ? { ok: true, scope: { classId } } : denied
  }
  const id = studentId as string
  if (role === 'operator') return { ok: true, scope: { studentId: id } }
  if (role === 'teacher_guide' || role === 'parent' || role === 'student') {
    return viewer.studentIds.includes(id) ? { ok: true, scope: { studentId: id } } : denied
  }
  return denied
}

/** Reads optional from/to query values; returns null when one is present but not a valid date. */
export function parseRange(from?: string | null, to?: string | null): DateRange | null {
  const out: DateRange = {}
  if (from) {
    if (!Number.isFinite(Date.parse(from))) return null
    out.from = from
  }
  if (to) {
    if (!Number.isFinite(Date.parse(to))) return null
    out.to = to
  }
  return out
}
