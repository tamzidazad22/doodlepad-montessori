/**
 * Dual-Rostering Engine - Multi-Age Homerooms + Cross-Grade Skill Tutoring
 * 
 * Supports students belonging simultaneously to a multi-age social homeroom
 * (e.g., Grades 3–5 or Grades 6–8) and cross-grade skill tutoring / intervention groups
 * (e.g., Grades 1–2 Literacy, Grades 3–5 Math) without being removed from their peer homeroom.
 * 
 * Also detects schedule conflicts so guides get immediate warnings before double-booking a learner.
 */

export type CohortType = 'homeroom' | 'skill_tutoring' | 'enrichment'

export interface CohortClassRecord {
  id: string
  name: string
  grouping?: 'unspecified' | 'same_age' | 'mixed_age'
  grade_notes?: string | null
  student_ids: string[]
  guide_ids?: string[]
  archived?: boolean
  cohort_type?: CohortType
  cohortType?: CohortType
  assignments?: unknown[]
  created_at?: string
  updated_at?: string
}

export interface StudentCohorts<T = CohortClassRecord> {
  studentId: string
  homeroom: T | null
  homerooms: T[]
  skillGroups: T[]
  enrichmentGroups: T[]
  allCohorts: T[]
  isDualRostered: boolean
  summaryText: string
}

export interface SessionForConflict {
  id: string
  title?: string | null
  name?: string | null
  class_id?: string | null
  starts_at?: string | Date | null
  ends_at?: string | Date | null
  startsAt?: string | Date | null
  endsAt?: string | Date | null
  student_ids?: string[] | null
  status?: string | null
  activity_snapshot?: { title?: string; name?: string } | null
}

export interface ScheduleConflict {
  studentId: string
  sessionA: {
    id: string
    title: string
    startsAt: string
    endsAt: string
    classId?: string | null
    cohortType?: CohortType
  }
  sessionB: {
    id: string
    title: string
    startsAt: string
    endsAt: string
    classId?: string | null
    cohortType?: CohortType
  }
  overlapStart: string
  overlapEnd: string
  conflictType: 'homeroom_vs_skill' | 'direct_overlap'
  message: string
}

const SKILL_TUTORING_KEYWORDS = [
  'tutoring',
  'skill',
  'intervention',
  'literacy',
  'reading group',
  'reading clinic',
  'math clinic',
  'math support',
  'phonics',
  'fluency',
  'foundations',
  'remedial',
  'cross-grade',
  'accelerated math',
  'dyslexia',
]

const ENRICHMENT_KEYWORDS = [
  'enrichment',
  'art studio',
  'art &',
  'music',
  'drama',
  'theatre',
  'maker',
  'robotics',
  'coding club',
  'stem lab',
  'gardening',
  'nature study',
  'chess',
  'after-school',
  'after school',
  'elective',
]

/**
 * Distinguishes cohort type ('homeroom' | 'skill_tutoring' | 'enrichment')
 * from explicit metadata, optional class fields, or class naming conventions.
 */
export function classifyCohortType(classObj: {
  name?: string | null
  grade_notes?: string | null
  cohort_type?: string | null
  cohortType?: string | null
}): CohortType {
  if (!classObj) return 'homeroom'

  // 1. Explicit property check
  const explicit = (classObj.cohort_type || classObj.cohortType || '').toLowerCase().trim()
  if (explicit === 'homeroom' || explicit === 'skill_tutoring' || explicit === 'enrichment') {
    return explicit as CohortType
  }

  const gradeNotes = (classObj.grade_notes || '').toLowerCase()
  // 2. Check metadata tag in grade_notes (e.g., [cohort:skill_tutoring] or [skill_tutoring])
  if (
    gradeNotes.includes('[cohort:skill_tutoring]') ||
    gradeNotes.includes('[skill_tutoring]') ||
    gradeNotes.includes('[tutoring]') ||
    gradeNotes.includes('[skill_group]')
  ) {
    return 'skill_tutoring'
  }
  if (
    gradeNotes.includes('[cohort:enrichment]') ||
    gradeNotes.includes('[enrichment]')
  ) {
    return 'enrichment'
  }
  if (
    gradeNotes.includes('[cohort:homeroom]') ||
    gradeNotes.includes('[homeroom]')
  ) {
    return 'homeroom'
  }

  const name = (classObj.name || '').toLowerCase()

  // 3. Check keywords for skill tutoring
  for (const kw of SKILL_TUTORING_KEYWORDS) {
    if (name.includes(kw) || gradeNotes.includes(kw)) {
      return 'skill_tutoring'
    }
  }

  // 4. Check keywords for enrichment
  for (const kw of ENRICHMENT_KEYWORDS) {
    if (name.includes(kw) || gradeNotes.includes(kw)) {
      return 'enrichment'
    }
  }

  // 5. Default to homeroom (e.g. Grades 3-5, Primary, Lower Elementary, etc.)
  return 'homeroom'
}

/**
 * Removes metadata tags (e.g. [cohort:skill_tutoring]) from grade notes for clean user display.
 */
export function stripCohortTag(gradeNotes?: string | null): string {
  if (!gradeNotes) return ''
  return gradeNotes
    .replace(/\[cohort:[a-z_]+\]/gi, '')
    .replace(/\[(skill_tutoring|enrichment|homeroom|tutoring|skill_group)\]/gi, '')
    .trim()
}

/**
 * Injects a clean cohort type metadata tag into grade notes (e.g. "Grade 3 [cohort:skill_tutoring]").
 */
export function injectCohortTag(
  gradeNotes: string | null | undefined,
  cohortType: CohortType,
): string {
  const stripped = stripCohortTag(gradeNotes)
  if (cohortType === 'homeroom') {
    return stripped // homeroom is default, keep clean
  }
  return stripped ? `${stripped} [cohort:${cohortType}]` : `[cohort:${cohortType}]`
}

/**
 * Returns UI badge metadata for displaying a cohort type.
 */
export function formatCohortBadge(cohortType: CohortType): {
  label: string
  badgeVariant: 'default' | 'secondary' | 'outline'
  colorClass: string
  bgClass: string
  textClass: string
  description: string
} {
  switch (cohortType) {
    case 'skill_tutoring':
      return {
        label: 'Skill Tutoring',
        badgeVariant: 'outline',
        colorClass: 'border-amber-300 bg-amber-50 text-amber-800',
        bgClass: 'bg-amber-50',
        textClass: 'text-amber-800',
        description: 'Cross-grade skill tutoring & targeted intervention group',
      }
    case 'enrichment':
      return {
        label: 'Enrichment',
        badgeVariant: 'outline',
        colorClass: 'border-purple-300 bg-purple-50 text-purple-700',
        bgClass: 'bg-purple-50',
        textClass: 'text-purple-700',
        description: 'Enrichment, arts, sciences, or extracurricular module',
      }
    case 'homeroom':
    default:
      return {
        label: 'Homeroom',
        badgeVariant: 'outline',
        colorClass: 'border-blue-300 bg-blue-50 text-blue-700',
        bgClass: 'bg-blue-50',
        textClass: 'text-blue-700',
        description: 'Primary multi-age or same-age social cohort',
      }
  }
}

/**
 * Returns all cohorts a student belongs to, partitioned into homerooms,
 * skill tutoring groups, and enrichment modules.
 */
export function getStudentCohorts<
  T extends {
    id: string
    name: string
    student_ids: string[]
    archived?: boolean
    grade_notes?: string | null
    cohort_type?: CohortType
    cohortType?: CohortType
  },
>(studentId: string, classes: T[]): StudentCohorts<T> {
  if (!studentId || !Array.isArray(classes)) {
    return {
      studentId: studentId || '',
      homeroom: null,
      homerooms: [],
      skillGroups: [],
      enrichmentGroups: [],
      allCohorts: [],
      isDualRostered: false,
      summaryText: 'Not enrolled',
    }
  }

  const enrolled = classes.filter((c) => {
    if (!c || c.archived) return false
    return Array.isArray(c.student_ids) && c.student_ids.includes(studentId)
  })

  const homerooms: T[] = []
  const skillGroups: T[] = []
  const enrichmentGroups: T[] = []

  for (const c of enrolled) {
    const cType = classifyCohortType(c)
    if (cType === 'skill_tutoring') {
      skillGroups.push(c)
    } else if (cType === 'enrichment') {
      enrichmentGroups.push(c)
    } else {
      homerooms.push(c)
    }
  }

  const homeroom = homerooms[0] || null
  const isDualRostered = homerooms.length > 0 && (skillGroups.length > 0 || enrichmentGroups.length > 0)

  // Construct readable summary text
  let summaryText = ''
  if (homeroom) {
    summaryText = homeroom.name
    const extras: string[] = []
    if (skillGroups.length > 0) {
      extras.push(
        skillGroups.length === 1
          ? skillGroups[0].name
          : `${skillGroups.length} Skill Groups`
      )
    }
    if (enrichmentGroups.length > 0) {
      extras.push(
        enrichmentGroups.length === 1
          ? enrichmentGroups[0].name
          : `${enrichmentGroups.length} Enrichment`
      )
    }
    if (extras.length > 0) {
      summaryText += ` + ${extras.join(' + ')}`
    }
  } else if (skillGroups.length > 0 || enrichmentGroups.length > 0) {
    summaryText = [...skillGroups, ...enrichmentGroups].map((c) => c.name).join(', ')
  } else {
    summaryText = 'No active cohorts'
  }

  return {
    studentId,
    homeroom,
    homerooms,
    skillGroups,
    enrichmentGroups,
    allCohorts: enrolled,
    isDualRostered,
    summaryText,
  }
}

/**
 * Parses timestamp string or Date object to epoch milliseconds safely.
 */
function toEpochMs(val: string | Date | null | undefined): number | null {
  if (!val) return null
  const d = val instanceof Date ? val : new Date(val)
  const ms = d.getTime()
  return isNaN(ms) ? null : ms
}

/**
 * Detects schedule conflicts across sessions for specified or all students.
 * Detects overlaps between a student's homeroom and cross-grade tutoring sessions.
 */
export function detectScheduleConflicts(
  sessions: SessionForConflict[],
  options?: {
    studentIds?: string[]
    classes?: Array<{ id: string; name?: string; student_ids: string[]; grade_notes?: string | null }>
  }
): ScheduleConflict[] {
  if (!Array.isArray(sessions) || sessions.length < 2) return []

  const classMap = new Map<
    string,
    { name: string; student_ids: string[]; cohortType: CohortType }
  >()

  if (Array.isArray(options?.classes)) {
    for (const c of options.classes) {
      if (c && c.id) {
        classMap.set(c.id, {
          name: c.name || 'Class',
          student_ids: Array.isArray(c.student_ids) ? c.student_ids : [],
          cohortType: classifyCohortType(c),
        })
      }
    }
  }

  // Pre-process sessions to normalize start/end timestamps and assigned student IDs
  interface NormalizedSession {
    id: string
    title: string
    classId: string | null
    startMs: number
    endMs: number
    startsAt: string
    endsAt: string
    studentIds: Set<string>
    cohortType: CohortType
  }

  const validSessions: NormalizedSession[] = []

  for (const s of sessions) {
    if (!s || s.status === 'cancelled') continue

    const startVal = s.starts_at || s.startsAt
    const endVal = s.ends_at || s.endsAt
    const startMs = toEpochMs(startVal)
    const endMs = toEpochMs(endVal)

    if (startMs === null || endMs === null || endMs <= startMs) continue

    const studentIds = new Set<string>()
    if (Array.isArray(s.student_ids)) {
      for (const id of s.student_ids) {
        if (id) studentIds.add(id)
      }
    }

    const classInfo = s.class_id ? classMap.get(s.class_id) : undefined
    if (classInfo) {
      for (const id of classInfo.student_ids) {
        studentIds.add(id)
      }
    }

    const title =
      s.title ||
      s.name ||
      s.activity_snapshot?.title ||
      s.activity_snapshot?.name ||
      classInfo?.name ||
      'Session'

    const cohortType = classInfo?.cohortType || classifyCohortType({ name: title })

    validSessions.push({
      id: s.id,
      title,
      classId: s.class_id || null,
      startMs,
      endMs,
      startsAt: typeof startVal === 'string' ? startVal : new Date(startMs).toISOString(),
      endsAt: typeof endVal === 'string' ? endVal : new Date(endMs).toISOString(),
      studentIds,
      cohortType,
    })
  }

  // Determine list of students to check
  const studentSetToCheck = new Set<string>()
  if (Array.isArray(options?.studentIds) && options.studentIds.length > 0) {
    for (const id of options.studentIds) {
      if (id) studentSetToCheck.add(id)
    }
  } else {
    for (const vs of validSessions) {
      for (const id of vs.studentIds) {
        studentSetToCheck.add(id)
      }
    }
  }

  const conflicts: ScheduleConflict[] = []
  const seenPairKeys = new Set<string>()

  for (const studentId of studentSetToCheck) {
    // Sessions that include this student
    const studentSessions = validSessions.filter((s) => s.studentIds.has(studentId))
    if (studentSessions.length < 2) continue

    // Sort by startMs
    studentSessions.sort((a, b) => a.startMs - b.startMs)

    for (let i = 0; i < studentSessions.length; i++) {
      const a = studentSessions[i]
      for (let j = i + 1; j < studentSessions.length; j++) {
        const b = studentSessions[j]

        // If session B starts after session A ends, no overlap (and subsequent sessions also won't overlap with A)
        if (b.startMs >= a.endMs) {
          break
        }

        // Overlap detected!
        const pairKey = `${studentId}:${[a.id, b.id].sort().join('-')}`
        if (seenPairKeys.has(pairKey)) continue
        seenPairKeys.add(pairKey)

        const overlapStartMs = Math.max(a.startMs, b.startMs)
        const overlapEndMs = Math.min(a.endMs, b.endMs)

        const overlapStart = new Date(overlapStartMs).toISOString()
        const overlapEnd = new Date(overlapEndMs).toISOString()

        const isHomeroomVsSkill =
          (a.cohortType === 'homeroom' && b.cohortType === 'skill_tutoring') ||
          (a.cohortType === 'skill_tutoring' && b.cohortType === 'homeroom')

        const conflictType: ScheduleConflict['conflictType'] = isHomeroomVsSkill
          ? 'homeroom_vs_skill'
          : 'direct_overlap'

        const message = isHomeroomVsSkill
          ? `Learner is scheduled for skill tutoring ('${b.cohortType === 'skill_tutoring' ? b.title : a.title}') during homeroom time ('${b.cohortType === 'homeroom' ? b.title : a.title}').`
          : `Schedule conflict: '${a.title}' overlaps with '${b.title}' (${new Date(overlapStartMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - ${new Date(overlapEndMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}).`

        conflicts.push({
          studentId,
          sessionA: {
            id: a.id,
            title: a.title,
            startsAt: a.startsAt,
            endsAt: a.endsAt,
            classId: a.classId,
            cohortType: a.cohortType,
          },
          sessionB: {
            id: b.id,
            title: b.title,
            startsAt: b.startsAt,
            endsAt: b.endsAt,
            classId: b.classId,
            cohortType: b.cohortType,
          },
          overlapStart,
          overlapEnd,
          conflictType,
          message,
        })
      }
    }
  }

  return conflicts
}
