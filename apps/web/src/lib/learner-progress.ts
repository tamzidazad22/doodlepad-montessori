// Pure rules for the teacher's progress overview: one row per learner in a class.

export type ProgressSession = { id: string; starts_at: string; student_ids: string[] }
export type ProgressRecord = {
  session_id: string
  student_id: string
  attendance: 'unknown' | 'present' | 'absent' | 'late' | 'excused'
  completion: 'not_started' | 'in_progress' | 'completed'
  understanding: 'not_observed' | 'emerging' | 'developing' | 'secure'
}

export type LearnerProgress = {
  /** Sessions already held that include this learner. */
  held: number
  /** Of those, how many have attendance marked. */
  marked: number
  /** Present or late. */
  attended: number
  /** Held sessions where activity work was completed. */
  completed: number
  /** Held sessions with attendance still to mark. */
  unmarked: number
  /** Understanding from the most recent session where one was recorded. */
  latestUnderstanding: ProgressRecord['understanding'] | null
  lastSessionAt: string | null
}

/**
 * Summarises one learner over a class's sessions. Only sessions that have already started count,
 * so a session next week never looks like a missing record.
 */
export function summarizeLearner(
  studentId: string,
  sessions: ProgressSession[],
  records: ProgressRecord[],
  now = new Date(),
): LearnerProgress {
  const held = sessions
    .filter((s) => s.student_ids.includes(studentId) && new Date(s.starts_at) <= now)
    .sort((a, b) => b.starts_at.localeCompare(a.starts_at))
  const recordOf = new Map(
    records.filter((r) => r.student_id === studentId).map((r) => [r.session_id, r]),
  )
  let marked = 0
  let attended = 0
  let completed = 0
  let latestUnderstanding: LearnerProgress['latestUnderstanding'] = null
  for (const session of held) {
    const r = recordOf.get(session.id)
    if (!r) continue
    if (r.attendance !== 'unknown') marked += 1
    if (r.attendance === 'present' || r.attendance === 'late') attended += 1
    if (r.completion === 'completed') completed += 1
    // Sessions are newest first, so the first observed understanding is the latest one.
    if (latestUnderstanding === null && r.understanding !== 'not_observed')
      latestUnderstanding = r.understanding
  }
  return {
    held: held.length,
    marked,
    attended,
    completed,
    unmarked: held.length - marked,
    latestUnderstanding,
    lastSessionAt: held[0]?.starts_at ?? null,
  }
}

/** "4 of 5" style attendance, or null when nothing has been marked. */
export const attendanceText = (p: Pick<LearnerProgress, 'attended' | 'marked'>) =>
  p.marked ? `${p.attended} of ${p.marked}` : null
