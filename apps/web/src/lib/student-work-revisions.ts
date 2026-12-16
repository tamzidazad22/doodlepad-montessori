// Domain logic for Student Age Mode (Young Learner vs Standard) and Work Revision loop

export type StudentInterfaceMode = 'young_learner' | 'standard'
export type WorkRevisionStatus = 'submitted' | 'revision_requested' | 'resubmitted' | 'reviewed'

export type SelfReflectionData = {
  challenged_by?: string
  proud_of?: string
  next_goal?: string
}

export type RevisionHistoryEntry = {
  version: number
  response: string
  resources: any[]
  submitted_at: string
  teacher_note?: string
}

export type SessionLike = {
  id: string
  status: string
  starts_at: string
  ends_at: string
}

export type WorkWithRevisionLike = {
  session_id: string
  status?: string | null
  revision_note?: string | null
  revision_history?: RevisionHistoryEntry[]
  self_reflection?: SelfReflectionData
}

export type WorkGroupsWithRevisions<S extends SessionLike> = {
  /** Not submitted yet, earliest first. Past sessions come first and count as overdue. */
  todo: S[]
  /** Teacher requested a revision or redo, newest first. */
  needs_revision: S[]
  /** Submitted or resubmitted and waiting for teacher review, newest first. */
  submitted: S[]
  /** The teacher has recorded feedback or completed review, newest first. */
  reviewed: S[]
}

/**
 * Montessori Children's House friendly labels for young learners.
 */
export const YOUNG_LEARNER_LABELS = {
  todo: "Today's Explorations",
  needs_revision: "Let's Try Again",
  submitted: 'Show My Guide',
  reviewed: 'Celebrations',
} as const

/**
 * Standard studio labels for older learners and standard interface mode.
 */
export const STANDARD_LABELS = {
  todo: 'To do',
  needs_revision: 'Revision requested',
  submitted: 'Submitted, waiting for your teacher',
  reviewed: 'Reviewed',
} as const

export function getSectionLabels(mode: StudentInterfaceMode) {
  return mode === 'young_learner' ? YOUNG_LEARNER_LABELS : STANDARD_LABELS
}

/**
 * Calculates student age in full years from date of birth string (YYYY-MM-DD).
 */
export function calculateAgeFromDob(dob: string, now = new Date()): number | null {
  const trimmed = dob.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null
  const born = new Date(`${trimmed}T00:00:00Z`)
  if (Number.isNaN(born.getTime())) return null

  let age = now.getUTCFullYear() - born.getUTCFullYear()
  const beforeBirthday =
    now.getUTCMonth() < born.getUTCMonth() ||
    (now.getUTCMonth() === born.getUTCMonth() && now.getUTCDate() < born.getUTCDate())
  if (beforeBirthday) age -= 1

  return age >= 0 ? age : null
}

/**
 * Determines a student's interface mode.
 * 1. If explicit interface_mode is set ('young_learner' | 'standard'), respect it.
 * 2. If not set, check age: if birth date indicates age < 7, default to 'young_learner', otherwise 'standard'.
 */
export function determineInterfaceMode(
  student?: {
    interface_mode?: string | null
    date_of_birth?: string | null
  } | null,
  now = new Date(),
): StudentInterfaceMode {
  if (!student) return 'standard'

  if (student.interface_mode === 'young_learner' || student.interface_mode === 'standard') {
    return student.interface_mode
  }

  if (student.date_of_birth) {
    const age = calculateAgeFromDob(student.date_of_birth, now)
    if (age !== null && age < 7) {
      return 'young_learner'
    }
  }

  return 'standard'
}

/**
 * Partitions and prioritizes unsubmitted (todo) sessions:
 * - Today's unsubmitted sessions (starts_at matches today) come FIRST, sorted chronologically by start time.
 * - Future unsubmitted sessions (starts_at > today) come next.
 * - Past overdue unsubmitted sessions (starts_at < today) come after today's sessions.
 */
export function sortTodoSessionsWithTodayPriority<S extends SessionLike>(
  sessions: S[],
  now = new Date(),
): S[] {
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const tomorrowStart = todayStart + 24 * 60 * 60 * 1000

  const todaySessions: S[] = []
  const futureSessions: S[] = []
  const pastSessions: S[] = []

  for (const s of sessions) {
    const sDate = new Date(s.starts_at)
    const time = sDate.getTime()
    if (isNaN(time)) {
      todaySessions.push(s)
      continue
    }

    if (time >= todayStart && time < tomorrowStart) {
      todaySessions.push(s)
    } else if (time >= tomorrowStart) {
      futureSessions.push(s)
    } else {
      pastSessions.push(s)
    }
  }

  const byStart = (a: S, b: S) => Date.parse(a.starts_at) - Date.parse(b.starts_at)

  todaySessions.sort(byStart)
  futureSessions.sort(byStart)
  pastSessions.sort(byStart)

  return [...todaySessions, ...futureSessions, ...pastSessions]
}

/**
 * Categorizes learning sessions into todo, needs_revision, submitted, and reviewed.
 */
export function groupStudentWorkWithRevisions<S extends SessionLike>(
  sessions: S[],
  records: { session_id: string }[],
  work: WorkWithRevisionLike[],
  options?: { now?: Date; prioritizeToday?: boolean },
): WorkGroupsWithRevisions<S> {
  const recorded = new Set(records.map((r) => r.session_id))
  const workMap = new Map<string, WorkWithRevisionLike>()
  for (const w of work) {
    workMap.set(w.session_id, w)
  }

  const live = sessions.filter((s) => s.status !== 'cancelled')
  const byStart = (a: S, b: S) => Date.parse(a.starts_at) - Date.parse(b.starts_at)

  const todo: S[] = []
  const needs_revision: S[] = []
  const submitted: S[] = []
  const reviewed: S[] = []

  for (const s of live) {
    const w = workMap.get(s.id)
    const hasRecord = recorded.has(s.id)

    if (w?.status === 'revision_requested') {
      needs_revision.push(s)
    } else if (hasRecord || w?.status === 'reviewed') {
      reviewed.push(s)
    } else if (w) {
      submitted.push(s)
    } else {
      todo.push(s)
    }
  }

  const sortedTodo = options?.prioritizeToday !== false
    ? sortTodoSessionsWithTodayPriority(todo, options?.now)
    : todo.sort(byStart)

  return {
    todo: sortedTodo,
    needs_revision: needs_revision.sort((a, b) => byStart(b, a)),
    submitted: submitted.sort((a, b) => byStart(b, a)),
    reviewed: reviewed.sort((a, b) => byStart(b, a)),
  }
}

/**
 * Archives current work into revision history before a resubmission.
 */
export function archiveRevisionEntry(
  currentWork: {
    version?: number
    response?: string
    resources?: any[]
    submitted_at?: string
    revision_note?: string | null
  },
  existingHistory: RevisionHistoryEntry[] = [],
): RevisionHistoryEntry[] {
  const nextVersion = currentWork.version ?? (existingHistory.length + 1)
  const entry: RevisionHistoryEntry = {
    version: nextVersion,
    response: currentWork.response ?? '',
    resources: Array.isArray(currentWork.resources) ? currentWork.resources : [],
    submitted_at: currentWork.submitted_at || new Date().toISOString(),
    ...(currentWork.revision_note ? { teacher_note: currentWork.revision_note } : {}),
  }
  return [...existingHistory, entry]
}

/**
 * Formats and validates Montessori self-reflection prompt answers.
 */
export function formatSelfReflection(data?: SelfReflectionData | null) {
  const challenged_by = typeof data?.challenged_by === 'string' ? data.challenged_by.trim() : ''
  const proud_of = typeof data?.proud_of === 'string' ? data.proud_of.trim() : ''
  const next_goal = typeof data?.next_goal === 'string' ? data.next_goal.trim() : ''
  const isEmpty = !challenged_by && !proud_of && !next_goal

  const parts: string[] = []
  if (challenged_by) parts.push(`What challenged you: ${challenged_by}`)
  if (proud_of) parts.push(`What you are proud of: ${proud_of}`)
  if (next_goal) parts.push(`Next goal: ${next_goal}`)

  return {
    challenged_by,
    proud_of,
    next_goal,
    isEmpty,
    summary: parts.join(' · '),
  }
}

// -----------------------------------------------------------------------------
// In-Memory Fallback Stores
// -----------------------------------------------------------------------------

export type InMemoryRevisionRecord = {
  session_id: string
  student_id: string
  status: WorkRevisionStatus
  revision_note?: string | null
  revision_requested_at?: string | null
  revision_history: RevisionHistoryEntry[]
  self_reflection: SelfReflectionData
  updated_at: string
}

const revisionStore = new Map<string, InMemoryRevisionRecord>()
const studentSettingsStore = new Map<string, StudentInterfaceMode>()

const makeKey = (sessionId: string, studentId: string) => `${sessionId}:${studentId}`

export function getInMemoryRevision(
  sessionId: string,
  studentId: string,
): InMemoryRevisionRecord | null {
  return revisionStore.get(makeKey(sessionId, studentId)) ?? null
}

export function saveInMemoryRevision(
  data: Partial<InMemoryRevisionRecord> & { session_id: string; student_id: string },
): InMemoryRevisionRecord {
  const key = makeKey(data.session_id, data.student_id)
  const existing = revisionStore.get(key)
  const updated: InMemoryRevisionRecord = {
    session_id: data.session_id,
    student_id: data.student_id,
    status: data.status ?? existing?.status ?? 'submitted',
    revision_note: data.revision_note !== undefined ? data.revision_note : (existing?.revision_note ?? null),
    revision_requested_at:
      data.revision_requested_at !== undefined
        ? data.revision_requested_at
        : (existing?.revision_requested_at ?? null),
    revision_history: data.revision_history ?? existing?.revision_history ?? [],
    self_reflection: data.self_reflection ?? existing?.self_reflection ?? {},
    updated_at: new Date().toISOString(),
  }
  revisionStore.set(key, updated)
  return updated
}

export function getInMemoryStudentMode(studentId: string): StudentInterfaceMode | null {
  return studentSettingsStore.get(studentId) ?? null
}

export function saveInMemoryStudentMode(
  studentId: string,
  mode: StudentInterfaceMode,
): StudentInterfaceMode {
  studentSettingsStore.set(studentId, mode)
  return mode
}

export function clearInMemoryStores(): void {
  revisionStore.clear()
  studentSettingsStore.clear()
}
