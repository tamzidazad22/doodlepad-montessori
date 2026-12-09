import type { SchoolClass } from './classes'
export function teacherLearnerIds(classes: Pick<SchoolClass, 'student_ids' | 'archived'>[]) {
  return [...new Set(classes.filter((c) => !c.archived).flatMap((c) => c.student_ids))]
}
export function studentClassView(c: SchoolClass, studentId: string) {
  if (c.archived || !c.student_ids.includes(studentId)) return null
  return {
    id: c.id,
    name: c.name,
    subjects: c.assignments.flatMap((a) => {
      if (!a.snapshot) return []
      const own = a.overrides.find((o) => o.student_id === studentId)
      return [
        {
          id: a.plan_id,
          title: a.snapshot.title,
          approach: a.approach,
          goals: a.snapshot.goals,
          units: a.snapshot.units,
          startUnit: own?.start_unit ?? null,
          pace: own?.pace || '',
        },
      ]
    }),
  }
}
export type StudentClassView = NonNullable<ReturnType<typeof studentClassView>>
