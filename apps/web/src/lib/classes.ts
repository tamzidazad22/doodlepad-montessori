import { isUuid } from './uuid'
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
export type ClassDraft = {
  name: string
  grouping: 'unspecified' | 'same_age' | 'mixed_age'
  grade_notes: string
  archived: boolean
  student_ids: string[]
  guide_ids: string[]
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
  return {
    name,
    grouping: b.grouping as ClassDraft['grouping'],
    grade_notes: text(b.grade_notes, 'optional grades', 300),
    archived: b.archived,
    student_ids,
    guide_ids,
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
