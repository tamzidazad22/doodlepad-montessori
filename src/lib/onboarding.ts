export const SETUP_STEPS = [
  {
    id: 'school',
    title: 'Name your school',
    description: 'Give your workspace a name. You can adjust other school settings later.',
    requires: [],
    action: 'Save school name',
  },
  {
    id: 'students',
    title: 'Add your first student',
    description:
      'Add a learner with their student login email and parent email. These connect the student and family portals.',
    requires: ['school'],
    action: 'Add student',
  },
  {
    id: 'guides',
    title: 'Connect a guide',
    description:
      'Add a guide, copy their invitation link and share it with them. This step is ready after they accept and connect their account.',
    requires: ['school'],
    action: 'Add guide',
  },
  {
    id: 'class',
    title: 'Set up your classes',
    description: 'Choose how many classes you need and whether each is same-age or mixed-age.',
    requires: ['students', 'guides'],
    action: 'Create class',
  },
  {
    id: 'curriculum',
    title: 'Choose what each class will learn',
    description: 'Choose a class, then add its subjects and topics.',
    requires: ['class'],
    action: 'Choose curriculum',
  },
  {
    id: 'activity',
    title: 'Prepare one activity',
    description:
      'Choose a curriculum unit and write an activity your students can follow. Add learning goals and materials as needed.',
    requires: ['curriculum'],
    action: 'Create activity',
  },
  {
    id: 'session',
    title: 'Schedule your first session',
    description:
      'Choose your class and activity, select the participating students and guides, and set the time and timezone.',
    requires: ['class', 'activity'],
    action: 'Schedule activity',
  },
] as const
export type SetupStepId = (typeof SETUP_STEPS)[number]['id']
type Student = {
  id: string
  status: string
  student_email: string | null
  parent_email: string | null
}
type Guide = {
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
  students: Student[]
  guides: Guide[]
  plans: Plan[]
  classes: Class[]
  activities: Activity[]
  sessions: Session[]
}
export function setupProgress(data: SetupData) {
  const email = (s: string | null) => !!s && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim())
  const activeStudents = data.students.filter((s) => s.status === 'active')
  const students = data.students.filter(
    (s) => s.status === 'active' && email(s.student_email) && email(s.parent_email),
  )
  const guides = data.guides.filter(
    (g) => g.status === 'active' && g.role === 'teacher_guide' && g.user_id,
  )
  const plans = data.plans.filter((p) => p.units?.some((u) => u.title?.trim()))
  const composedClasses = data.classes.filter(
    (c) =>
      !c.archived &&
      ['same_age', 'mixed_age'].includes(c.grouping) &&
      students.some((s) => c.student_ids.includes(s.id)) &&
      guides.some((g) => c.guide_ids.includes(g.id)),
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
  const activities = data.activities.filter(
    (a) =>
      !a.archived &&
      plans.some((p) => p.id === a.plan_id && p.units[a.unit_index]?.title === a.unit_title),
  )
  const readySessions = data.sessions.filter(
    (s) =>
      s.status !== 'cancelled' &&
      teachingClasses.some(
        (c) =>
          c.id === s.class_id &&
          s.student_ids.some(
            (id) => students.some((st) => st.id === id) && c.student_ids.includes(id),
          ) &&
          s.guide_ids.some((id) => guides.some((g) => g.id === id) && c.guide_ids.includes(id)) &&
          activities.some(
            (a) =>
              a.id === s.activity_id &&
              c.assignments.some(
                (p) =>
                  p.plan_id === a.plan_id &&
                  p.snapshot?.units[a.unit_index]?.title === a.unit_title,
              ),
          ),
      ),
  )
  const done: Record<SetupStepId, boolean> = {
    school: !!data.school?.name.trim(),
    students: students.length > 0,
    guides: guides.length > 0,
    class: composedClasses.length >= Math.max(1, data.school?.setup_class_count || 1),
    curriculum: teachingClasses.length >= Math.max(1, data.school?.setup_class_count || 1),
    activity: activities.length > 0,
    session: readySessions.length > 0,
  }
  const steps = SETUP_STEPS.map((step) => {
    const connectStudent = step.id === 'students' && activeStudents.length > 0 && !done.students
    return {
      ...step,
      ...(connectStudent
        ? {
            title: 'Connect student and family emails',
            description:
              'Your student is enrolled. Add the missing portal email information to continue.',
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
    waitingGuides: data.guides.filter((g) => g.role === 'teacher_guide' && g.status === 'invited')
      .length,
    activeStudents: activeStudents.length,
    missingStudentEmails: activeStudents.filter((s) => !email(s.student_email)).length,
    missingParentEmails: activeStudents.filter((s) => !email(s.parent_email)).length,
    missingEmails: activeStudents.filter((s) => !email(s.student_email) || !email(s.parent_email))
      .length,
    classesNeedingCurriculum,
  }
}
