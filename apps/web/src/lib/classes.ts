import { isUuid } from './curriculum'
import type { CurriculumPlan } from './curriculum'
export const APPROACHES = {
  together: 'Together',
  individual: 'Individual paths',
  combination: 'Combination',
  later: 'Decide later',
} as const
export type Approach = keyof typeof APPROACHES
export const APPROACH_DESCRIPTIONS: Record<Approach, string> = {
  together: 'Whole class progresses through learning blocks and activities on the same shared schedule.',
  individual: 'Learners move at their own customized pace with personalized milestones.',
  combination: 'Shared foundational lessons for the group, with individualized extension and inquiry projects.',
  later: 'Assign the curriculum outline now and customize delivery pacing as your term begins.',
}

export interface CohortPreset {
  label: string
  grouping: 'same_age' | 'mixed_age'
}

export const STANDARD_COHORT_GROUPS: { category: string; options: CohortPreset[] }[] = [
  {
    category: 'Standard Grades',
    options: [
      { label: 'Preschool / Pre-K', grouping: 'same_age' },
      { label: 'Kindergarten', grouping: 'same_age' },
      { label: 'Grade 1', grouping: 'same_age' },
      { label: 'Grade 2', grouping: 'same_age' },
      { label: 'Grade 3', grouping: 'same_age' },
      { label: 'Grade 4', grouping: 'same_age' },
      { label: 'Grade 5', grouping: 'same_age' },
      { label: 'Grade 6', grouping: 'same_age' },
      { label: 'Grade 7', grouping: 'same_age' },
      { label: 'Grade 8', grouping: 'same_age' },
      { label: 'High School', grouping: 'same_age' },
    ],
  },
  {
    category: 'Multi-Age & Stage Cohorts',
    options: [
      { label: 'Primary (Ages 3–6)', grouping: 'mixed_age' },
      { label: 'Lower Elementary (Grades 1–3)', grouping: 'mixed_age' },
      { label: 'Upper Elementary (Grades 4–5)', grouping: 'mixed_age' },
      { label: 'Middle School (Grades 6–8)', grouping: 'mixed_age' },
      { label: 'Multi-Grade Studio', grouping: 'mixed_age' },
    ],
  },
]

export const ALL_COHORT_PRESETS = STANDARD_COHORT_GROUPS.flatMap((g) => g.options)
export type LearnerOverride = {
  student_id: string
  start_unit: number | null
  pace: string
  notes: string
}
export type ClassAssignment = {
  plan_id: string
  approach: Approach
  overrides: LearnerOverride[]
  snapshot?: CurriculumPlan
}
export type SessionCadence = 'once_weekly' | 'twice_weekly' | 'three_times_weekly' | 'daily' | 'custom'
export type DayOfWeek =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'

export type CustomSubject = {
  id: string
  name: string
  color?: string
  cadence?: SessionCadence
  sessions_per_week?: number
  preferred_days?: DayOfWeek[]
  default_time?: string // e.g. "09:00"
  duration_minutes?: number // e.g. 45 or 60
  guide_id?: string
  notes?: string
}
export type ClassMaterialType = 'document' | 'text' | 'media' | 'curriculum_topic'
export type ClassMaterial = {
  id: string
  type: ClassMaterialType
  title: string
  content?: string
  url?: string
  fileName?: string
  fileSize?: number
  mimeType?: string
  planId?: string
  unitTitle?: string
  subjectId?: string
  createdAt?: string
}
export type ClassDraft = {
  name: string
  grouping: 'unspecified' | 'same_age' | 'mixed_age'
  grade_notes: string
  archived: boolean
  student_ids: string[]
  guide_ids: string[]
  assignments: ClassAssignment[]
  custom_subjects?: CustomSubject[]
  materials?: ClassMaterial[]
  program_id?: string | null
}
export type SchoolClass = ClassDraft & {
  id: string
  meet_url?: string | null
  version: number
  updated_at: string
}
export interface Program {
  id: string
  school_id: string
  name: string
  age_band: string
  description: string
  meeting_location: string
  archived: boolean
  created_at?: string
  updated_at?: string
  schedule_cadence?: string
  hours_per_week?: number
  academic_weeks?: number
  weekly_tuition?: number
  term_tuition?: number
  deposit_amount?: number
}
export type ClassPerson = {
  id: string
  name: string
  status: string
  email?: string
  gradeLevel?: string
}
export type ClassUnitActivity = {
  id: string
  plan_id: string
  unit_index: number
  unit_title: string
  title: string
}
export function currentPersonIds(
  ids: string[],
  people: ClassPerson[],
  activeOnly = false,
): string[] {
  return [...new Set(ids)].filter((id) =>
    people.some((person) => person.id === id && (!activeOnly || person.status === 'active')),
  )
}
export function cleanClassRoster<T extends ClassDraft>(
  schoolClass: T,
  students: ClassPerson[],
  teachers: ClassPerson[],
): T {
  const student_ids = currentPersonIds(schoolClass.student_ids, students)
  return {
    ...schoolClass,
    student_ids,
    guide_ids: currentPersonIds(schoolClass.guide_ids, teachers),
    assignments: (schoolClass.assignments || []).map((assignment) => ({
      ...assignment,
      overrides: (assignment.overrides || []).filter((override) =>
        student_ids.includes(override.student_id),
      ),
    })),
    custom_subjects: (schoolClass.custom_subjects || []).map((cs) => ({
      ...cs,
      guide_id: cs.guide_id && currentPersonIds([cs.guide_id], teachers).length ? cs.guide_id : undefined,
    })),
    materials: schoolClass.materials || [],
  }
}

export function sanitizeClassDraft(value: unknown): ClassDraft {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Check the class form.')
  const b = value as Record<string, unknown>
  const text = (v: unknown, label: string, max: number, optional = false) => {
    if (optional && (v === undefined || v === null || v === '')) return ''
    if (typeof v !== 'string' || v.trim().length > max)
      throw new Error(`Check ${label} (maximum ${max} characters).`)
    return v.trim()
  }
  const list = (v: unknown, max: number): unknown[] => {
    if (!Array.isArray(v) || v.length > max) throw new Error('Too many items or an invalid list.')
    return v
  }
  const ids = (v: unknown) => {
    const a = list(v, 500)
    if (!a.every(isUuid) || new Set(a).size !== a.length)
      throw new Error('Choose each person only once.')
    return a as string[]
  }
  const name = text(b.name, 'class name', 100).replace(/\s+/g, ' ')
  if (!name) throw new Error('Enter a class name.')
  if (
    !['unspecified', 'same_age', 'mixed_age'].includes(String(b.grouping)) ||
    typeof b.archived !== 'boolean'
  )
    throw new Error('Check the class grouping and status.')
  if (!b.archived && b.grouping === 'unspecified')
    throw new Error('Choose same-age or mixed-age for this class.')
  const student_ids = ids(b.student_ids),
    guide_ids = ids(b.guide_ids)
  if (!b.archived && !guide_ids.length)
    throw new Error('Assign at least one teacher to an active class.')
  const rawAssignments = b.assignments !== undefined && b.assignments !== null ? list(b.assignments, 100) : []
  const assignments = rawAssignments.map((v) => {
    if (!v || typeof v !== 'object') throw new Error('Check curriculum assignments.')
    const a = v as Record<string, unknown>
    if (!isUuid(a.plan_id) || !Object.hasOwn(APPROACHES, String(a.approach)))
      throw new Error('Choose a curriculum and learning approach.')
    const overrides = list(a.overrides, 500).map((v) => {
      if (!v || typeof v !== 'object') throw new Error('Check individual starting points.')
      const o = v as Record<string, unknown>
      if (!isUuid(o.student_id) || !student_ids.includes(o.student_id))
        throw new Error('Starting points must belong to a student in this class.')
      if (
        o.start_unit !== null &&
        (!Number.isSafeInteger(o.start_unit) ||
          Number(o.start_unit) < 0 ||
          Number(o.start_unit) >= 60)
      )
        throw new Error('Choose a valid starting unit.')
      return {
        student_id: o.student_id,
        start_unit: o.start_unit as number | null,
        pace: text(o.pace, 'pace', 300),
        notes: text(o.notes, 'adaptation notes', 2000),
      }
    })
    if (new Set(overrides.map((o) => o.student_id)).size !== overrides.length)
      throw new Error('Set one starting point per student and subject.')
    return { plan_id: a.plan_id, approach: a.approach as Approach, overrides }
  })
  if (new Set(assignments.map((a) => a.plan_id)).size !== assignments.length)
    throw new Error('Assign each curriculum only once.')

  // Custom subjects validation
  const rawCustomSubjects = b.custom_subjects !== undefined && b.custom_subjects !== null ? list(b.custom_subjects, 100) : []
  const custom_subjects: CustomSubject[] = rawCustomSubjects.map((item) => {
    if (!item || typeof item !== 'object') throw new Error('Check custom subjects.')
    const s = item as Record<string, unknown>
    const id = typeof s.id === 'string' && s.id.trim() ? s.id.trim() : ''
    if (!id) throw new Error('Custom subject must have a valid identifier.')
    const subjName = text(s.name, 'custom subject name', 100)
    if (!subjName) throw new Error('Custom subject must have a name.')
    const color = typeof s.color === 'string' && s.color.trim().length <= 50 ? s.color.trim() : undefined

    const VALID_CADENCES: SessionCadence[] = [
      'once_weekly',
      'twice_weekly',
      'three_times_weekly',
      'daily',
      'custom',
    ]
    let cadence: SessionCadence | undefined = undefined
    if (s.cadence !== undefined && s.cadence !== null && s.cadence !== '') {
      if (typeof s.cadence !== 'string' || !VALID_CADENCES.includes(s.cadence as SessionCadence)) {
        throw new Error('Check custom subject cadence.')
      }
      cadence = s.cadence as SessionCadence
    }

    let sessions_per_week: number | undefined = undefined
    if (s.sessions_per_week !== undefined && s.sessions_per_week !== null && s.sessions_per_week !== '') {
      const num = Number(s.sessions_per_week)
      if (!Number.isInteger(num) || num < 1 || num > 14) {
        throw new Error('Sessions per week must be between 1 and 14.')
      }
      sessions_per_week = num
    }

    const VALID_DAYS: DayOfWeek[] = [
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
    ]
    let preferred_days: DayOfWeek[] | undefined = undefined
    if (Array.isArray(s.preferred_days)) {
      const days = s.preferred_days.map((d) => String(d).toLowerCase().trim())
      if (!days.every((d) => VALID_DAYS.includes(d as DayOfWeek))) {
        throw new Error('Preferred days must be valid school weekdays (Monday through Friday).')
      }
      preferred_days = Array.from(new Set(days)) as DayOfWeek[]
    }

    let default_time: string | undefined = undefined
    if (typeof s.default_time === 'string' && s.default_time.trim()) {
      let timeStr = s.default_time.trim()
      const m = timeStr.match(/^(\d{1,2}):([0-5][0-9])$/)
      if (m) {
        timeStr = `${m[1].padStart(2, '0')}:${m[2]}`
      }
      if (!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(timeStr)) {
        throw new Error('Default time must be in HH:MM format.')
      }
      default_time = timeStr
    }

    let duration_minutes: number | undefined = undefined
    if (s.duration_minutes !== undefined && s.duration_minutes !== null && s.duration_minutes !== '') {
      const dur = Number(s.duration_minutes)
      if (!Number.isInteger(dur) || dur < 5 || dur > 480) {
        throw new Error('Duration must be between 5 and 480 minutes.')
      }
      duration_minutes = dur
    }

    let guide_id: string | undefined = undefined
    if (typeof s.guide_id === 'string' && s.guide_id.trim()) {
      guide_id = s.guide_id.trim()
    }

    let notes: string | undefined = undefined
    if (typeof s.notes === 'string' && s.notes.trim()) {
      notes = text(s.notes, 'subject notes', 1000, true)
    }

    return {
      id,
      name: subjName,
      color,
      cadence,
      sessions_per_week,
      preferred_days,
      default_time,
      duration_minutes,
      guide_id,
      notes,
    }
  })

  // Materials validation
  const rawMaterials = b.materials !== undefined && b.materials !== null ? list(b.materials, 500) : []
  const validMaterialTypes: ClassMaterialType[] = ['document', 'text', 'media', 'curriculum_topic']
  const materials: ClassMaterial[] = rawMaterials.map((item) => {
    if (!item || typeof item !== 'object') throw new Error('Check class materials.')
    const m = item as Record<string, unknown>
    const id = typeof m.id === 'string' && m.id.trim() ? m.id.trim() : ''
    if (!id) throw new Error('Material must have a valid identifier.')
    const type = String(m.type) as ClassMaterialType
    if (!validMaterialTypes.includes(type)) {
      throw new Error('Material type must be document, text, media, or curriculum_topic.')
    }
    const matTitle = text(m.title, 'material title', 200)
    if (!matTitle) throw new Error('Material must have a title.')
    const content = typeof m.content === 'string' ? text(m.content, 'material content', 50000, true) : undefined
    const url = typeof m.url === 'string' ? text(m.url, 'material url', 2000, true) : undefined
    const fileName = typeof m.fileName === 'string' ? text(m.fileName, 'material file name', 200, true) : undefined
    const fileSize = typeof m.fileSize === 'number' && Number.isFinite(m.fileSize) && m.fileSize >= 0 ? m.fileSize : undefined
    const mimeType = typeof m.mimeType === 'string' ? text(m.mimeType, 'material mime type', 100, true) : undefined
    const planId = typeof m.planId === 'string' && isUuid(m.planId) ? m.planId : undefined
    const unitTitle = typeof m.unitTitle === 'string' ? text(m.unitTitle, 'unit title', 200, true) : undefined
    const subjectId = typeof m.subjectId === 'string' && m.subjectId.trim() ? m.subjectId.trim().slice(0, 100) : undefined
    const createdAt = typeof m.createdAt === 'string' && !isNaN(Date.parse(m.createdAt)) ? new Date(m.createdAt).toISOString() : undefined

    return {
      id,
      type,
      title: matTitle,
      content,
      url,
      fileName,
      fileSize,
      mimeType,
      planId,
      unitTitle,
      subjectId,
      createdAt,
    }
  })

  return {
    name,
    grouping: b.grouping as ClassDraft['grouping'],
    grade_notes: text(b.grade_notes, 'optional grades', 300),
    archived: b.archived,
    student_ids,
    guide_ids,
    assignments,
    custom_subjects,
    materials,
    ...(b.program_id !== undefined
      ? {
          program_id:
            b.program_id === null || b.program_id === ''
              ? null
              : typeof b.program_id === 'string' && isUuid(b.program_id.trim())
                ? b.program_id.trim()
                : (() => {
                    throw new Error('Choose a valid program.')
                  })(),
        }
      : {}),
  }
}

export const validateClass = sanitizeClassDraft

export function formatCadenceBadge(subject: CustomSubject): string {
  const parts: string[] = []

  if (subject.sessions_per_week) {
    parts.push(`${subject.sessions_per_week} session${subject.sessions_per_week === 1 ? '' : 's'}/wk`)
  } else if (subject.cadence) {
    const cadenceLabels: Record<SessionCadence, string> = {
      once_weekly: '1 session/wk',
      twice_weekly: '2 sessions/wk',
      three_times_weekly: '3 sessions/wk',
      daily: 'Daily (Mon–Fri)',
      custom: 'Custom cadence',
    }
    parts.push(cadenceLabels[subject.cadence] || subject.cadence)
  }

  const dayMap: Record<DayOfWeek, string> = {
    monday: 'Mon',
    tuesday: 'Tue',
    wednesday: 'Wed',
    thursday: 'Thu',
    friday: 'Fri',
  }
  const dayOrder: DayOfWeek[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']

  if (subject.preferred_days && subject.preferred_days.length > 0) {
    const sortedDays = [...subject.preferred_days].sort(
      (a, b) => dayOrder.indexOf(a) - dayOrder.indexOf(b),
    )
    if (sortedDays.length === 5) {
      parts.push('Mon–Fri')
    } else {
      parts.push(sortedDays.map((d) => dayMap[d] || d).join(', '))
    }
  }

  let timeString = ''
  if (subject.default_time) {
    const [h, m] = subject.default_time.split(':')
    const hourNum = parseInt(h, 10)
    if (!isNaN(hourNum)) {
      const ampm = hourNum >= 12 ? 'PM' : 'AM'
      const displayHour = hourNum % 12 === 0 ? 12 : hourNum % 12
      timeString = `@ ${displayHour}:${m} ${ampm}`
    } else {
      timeString = `@ ${subject.default_time}`
    }
  }

  if (subject.duration_minutes) {
    const dur = `(${subject.duration_minutes} min)`
    if (timeString) {
      timeString += ` ${dur}`
    } else {
      timeString = dur
    }
  }

  if (timeString) {
    parts.push(timeString)
  }

  return parts.length > 0 ? parts.join(' · ') : 'Schedule not configured'
}

/**
 * Whether the class form and class labels show the same-age / mixed-age choice. Off for this
 * school's demo: the setting and its data stay, so turning it on again brings everything back.
 * While it is off, new classes are saved as same-age.
 */
export const SHOW_CLASS_GROUPING = false

export function parseGradeAndSection(schoolClass: { name: string; grade_notes?: string | null }) {
  const rawGrade = (schoolClass.grade_notes || '').trim()
  const cleanGrade = rawGrade.replace(/\[cohort:[a-z_]+\]/gi, '').replace(/\[(skill_tutoring|enrichment|homeroom|tutoring|skill_group)\]/gi, '').trim()
  const grade = cleanGrade || (rawGrade ? rawGrade : 'General')
  let section = (schoolClass.name || '').trim()
  if (grade && grade.toLowerCase() !== 'general') {
    const escaped = grade.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const regex = new RegExp(`^${escaped}\\s*[-:·]\\s*`, 'i')
    if (regex.test(section)) {
      section = section.replace(regex, '').trim()
    }
  }
  section = section || schoolClass.name
  return {
    grade,
    section,
    className: section,
    fullName: schoolClass.name,
  }
}

export function formatClassSectionName(grade: string, section: string): string {
  const cleanGrade = grade.trim()
  const cleanSection = section.trim()
  if (!cleanGrade || cleanGrade.toLowerCase() === 'general') return cleanSection
  if (!cleanSection) return cleanGrade
  const escaped = cleanGrade.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const regex = new RegExp(`^${escaped}\\s*[-:·]\\s*`, 'i')
  if (regex.test(cleanSection)) {
    return cleanSection
  }
  return `${cleanGrade} - ${cleanSection}`
}

export type GradeGroup = {
  grade: string
  classes: SchoolClass[]
  sections: SchoolClass[]
}

export function groupClassesByGrade(classes: SchoolClass[]): GradeGroup[] {
  const map = new Map<string, SchoolClass[]>()
  for (const c of classes) {
    const { grade } = parseGradeAndSection(c)
    if (!map.has(grade)) {
      map.set(grade, [])
    }
    map.get(grade)!.push(c)
  }

  for (const list of map.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name))
  }

  const sortedGrades = Array.from(map.keys()).sort((a, b) => {
    if (a.toLowerCase() === 'general') return 1
    if (b.toLowerCase() === 'general') return -1
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
  })

  return sortedGrades.map((grade) => {
    const gradeClasses = map.get(grade)!
    return { grade, classes: gradeClasses, sections: gradeClasses }
  })
}
