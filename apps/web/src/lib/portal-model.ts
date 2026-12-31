import type { SchoolClass } from './classes'

export function teacherLearnerIds(classes: Pick<SchoolClass, 'student_ids' | 'archived'>[]) {
  return [...new Set(classes.filter((c) => !c.archived).flatMap((c) => c.student_ids))]
}
