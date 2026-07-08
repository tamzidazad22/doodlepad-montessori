export type ModuleKey =
  | 'scheduling'
  | 'courses'
  | 'assignments'
  | 'quizzes'
  | 'billing'
  | 'forms'
  | 'studentStudy'
  | 'studentHomework'
  | 'studentExams'
  | 'studentCourses'

export type ModuleVisibility = Record<ModuleKey, boolean>

export const DEFAULT_MODULE_VISIBILITY: ModuleVisibility = {
  scheduling: true,
  courses: true,
  assignments: true,
  quizzes: true,
  billing: true,
  forms: true,
  studentStudy: true,
  studentHomework: true,
  studentExams: true,
  studentCourses: true,
}

export const MODULE_SETTINGS: Array<{ key: ModuleKey; label: string; description: string }> = [
  { key: 'billing', label: 'Billing', description: 'Invoices, balances, and payment history for families.' },
  { key: 'forms', label: 'Forms', description: 'Enrollment forms, waivers, and acknowledgements.' },
  { key: 'scheduling', label: 'Scheduling', description: 'Weekly class routines and calendar views.' },
  { key: 'courses', label: 'Courses', description: 'Course lists for guides and students.' },
  { key: 'assignments', label: 'Assignments', description: 'Homework creation, submission, and review.' },
  { key: 'quizzes', label: 'Exams & quizzes', description: 'Assessments, attempts, and grading.' },
  { key: 'studentStudy', label: 'Student study', description: 'Study materials in the student portal.' },
  { key: 'studentHomework', label: 'Student homework', description: 'Homework page in the student portal.' },
  { key: 'studentExams', label: 'Student exams', description: 'Exams page in the student portal.' },
  { key: 'studentCourses', label: 'Student courses', description: 'Courses page in the student portal.' },
]

export function normalizeModuleVisibility(value: unknown): ModuleVisibility {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return DEFAULT_MODULE_VISIBILITY

  const raw = value as Record<string, unknown>
  return Object.fromEntries(
    Object.entries(DEFAULT_MODULE_VISIBILITY).map(([key, defaultValue]) => [
      key,
      typeof raw[key] === 'boolean' ? raw[key] : defaultValue,
    ])
  ) as ModuleVisibility
}
