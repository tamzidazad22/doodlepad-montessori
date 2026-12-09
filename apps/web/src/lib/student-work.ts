// What a student still has to do, sorted from the sessions, submissions and teacher records they can see.

type SessionLike = { id: string; status: string; starts_at: string; ends_at: string }

export type WorkGroups<S extends SessionLike> = {
  /** Not submitted yet, earliest first. Past sessions come first and count as overdue. */
  todo: S[]
  /** Submitted and waiting for the teacher, newest first. */
  submitted: S[]
  /** The teacher has recorded feedback on it, newest first. */
  reviewed: S[]
}

/** True for a session that ended before `now` and has no work yet. */
export const isOverdue = (s: SessionLike, now: number) => Date.parse(s.ends_at) < now

export function groupStudentWork<S extends SessionLike>(
  sessions: S[],
  records: { session_id: string }[],
  work: { session_id: string }[],
): WorkGroups<S> {
  const recorded = new Set(records.map((r) => r.session_id))
  const submitted = new Set(work.map((w) => w.session_id))
  const live = sessions.filter((s) => s.status !== 'cancelled')
  const byStart = (a: S, b: S) => Date.parse(a.starts_at) - Date.parse(b.starts_at)
  return {
    todo: live.filter((s) => !recorded.has(s.id) && !submitted.has(s.id)).sort(byStart),
    submitted: live.filter((s) => submitted.has(s.id) && !recorded.has(s.id)).sort((a, b) => byStart(b, a)),
    reviewed: live.filter((s) => recorded.has(s.id)).sort((a, b) => byStart(b, a)),
  }
}
