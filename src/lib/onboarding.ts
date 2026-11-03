export const SETUP_STEPS = [
  {
    id: 'school',
    title: 'Name your school',
    description: 'Give your workspace a name. You can adjust other school settings later.',
    requires: [],
    action: 'Save school name',
  },
  {
    id: 'families',
    title: 'Add your first family',
    description:
      'Add a parent and their children. Once the family exists you can send the parent an invitation, and set up logins for the children.',
    requires: ['school'],
    action: 'Add family',
  },
  {
    id: 'teachers',
    title: 'Connect a teacher',
    description:
      'Add a teacher, copy their invitation link and share it with them. This step is ready after they accept and connect their account.',
    requires: ['school'],
    action: 'Add teacher',
  },
  {
    id: 'class',
    title: 'Set up your classes',
    description: 'Choose how many classes you need and whether each is same-age or mixed-age.',
    requires: ['families', 'teachers'],
    action: 'Create class',
  },
  {
    id: 'curriculum',
    title: 'Choose what each class will learn',
    description: 'Choose a class, then add its subjects and topics.',
    requires: ['class'],
    action: 'Choose curriculum',
  },
] as const
export type SetupStepId = (typeof SETUP_STEPS)[number]['id']
type Student = {
  id: string
  status: string
  family_id: string | null
}
type Family = { id: string; status: string }
type Teacher = {
  id: string
  status: string
  user_id: string | null
  role: string
}
type Plan = { id: string; units: { title: string }[] }
type Class = {
  id: string
  name?: string
  archived: boolean
  grouping: 'unspecified' | 'same_age' | 'mixed_age'
  student_ids: string[]
  guide_ids: string[]
  assignments: { plan_id: string; snapshot?: { units: { title: string }[] } }[]
}
type Activity = {
  id: string
  archived: boolean
  plan_id: string
  unit_index: number
  unit_title: string
}
type Session = {
  class_id: string
  activity_id: string
  status: string
  student_ids: string[]
  guide_ids: string[]
}
export type SetupData = {
  school: { name: string; setup_class_count?: number | null } | null
  families?: Family[]
  students: Student[]
  teachers: Teacher[]
  plans: Plan[]
  classes: Class[]
  activities?: Activity[]
  sessions?: Session[]
}
export function setupProgress(data: SetupData) {
  const activeFamilies = (data.families ?? []).filter((f) => f.status === 'active')
  const familyIds = new Set(activeFamilies.map((f) => f.id))
  // Only children who belong to an active family count: they are the ones a parent can see.
  const activeStudents = data.students.filter((s) => s.status === 'active')
  const students = activeStudents.filter((s) => s.family_id && familyIds.has(s.family_id))
  const teachers = data.teachers.filter(
    (g) => g.status === 'active' && g.role === 'teacher_guide' && g.user_id,
  )
  const plans = data.plans.filter((p) => p.units?.some((u) => u.title?.trim()))
  const composedClasses = data.classes.filter(
    (c) =>
      !c.archived &&
      ['same_age', 'mixed_age'].includes(c.grouping) &&
      students.some((s) => c.student_ids.includes(s.id)) &&
      teachers.some((g) => c.guide_ids.includes(g.id)),
  )
  const teachingClasses = composedClasses.filter((c) =>
    c.assignments.some(
      (a) =>
        plans.some((p) => p.id === a.plan_id) && a.snapshot?.units.some((u) => u.title?.trim()),
    ),
  )
  const classesNeedingCurriculum = composedClasses
    .filter((c) => !teachingClasses.some((ready) => ready.id === c.id))
    .map((c, index) => ({ id: c.id, name: c.name || `Class ${index + 1}` }))
  const done: Record<SetupStepId, boolean> = {
    school: !!data.school?.name.trim(),
    families: students.length > 0,
    teachers: teachers.length > 0,
    class: composedClasses.length >= Math.max(1, data.school?.setup_class_count || 1),
    curriculum: teachingClasses.length >= Math.max(1, data.school?.setup_class_count || 1),
  }
  const steps = SETUP_STEPS.map((step) => {
    const needsChild = step.id === 'families' && activeFamilies.length > 0 && !done.families
    return {
      ...step,
      ...(needsChild
        ? {
            title: 'Add a child to a family',
            description:
              'Your family is added. Add at least one child to it to continue.',
          }
        : {}),
      done: done[step.id],
      missing: step.requires.filter((id) => !done[id]),
    }
  })
  return {
    steps,
    completed: steps.filter((s) => s.done).length,
    total: steps.length,
    ready: steps.every((s) => s.done),
    next: steps.find((s) => !s.done && s.missing.length === 0)?.id || 'school',
    waitingTeachers: data.teachers.filter((g) => g.role === 'teacher_guide' && g.status === 'invited')
      .length,
    activeFamilies: activeFamilies.length,
    activeStudents: students.length,
    classesNeedingCurriculum,
  }
}
