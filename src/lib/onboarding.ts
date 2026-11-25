import { isValidTimeZone } from './school-settings'
import { detectArchetype, normalizeModuleVisibility } from './modules'

export const SETUP_STEPS = [
  {
    id: 'school',
    title: 'Name your school',
    description: 'Give your workspace a name. You can adjust other school settings later.',
    requires: [],
    action: 'Save school name',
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
    description: 'Choose how many classes you need, then create each one and pick same-age or mixed-age.',
    requires: ['school'],
    action: 'Create class',
  },
  {
    id: 'curriculum',
    title: 'Choose what each class will learn',
    description: 'Choose a class, then add its subjects and topics. You can flesh out lesson plans and schedules later.',
    requires: ['class'],
    action: 'Choose curriculum',
  },
  {
    id: 'families',
    title: 'Add students/families',
    description:
      'Import your student and family roster from CSV, paste CSV data, or collect details from families through your enrollment link.',
    requires: ['school'],
    action: 'Import roster',
  },
] as const
export type SetupStepId = (typeof SETUP_STEPS)[number]['id']

export interface StepGuide {
  id: SetupStepId
  tagline: string
  whyItMatters: string
  howItWorks: string[]
  proTips: string[]
  faqs: Array<{ question: string; answer: string }>
  dependencyNote?: string
}

export const STEP_GUIDES: Record<SetupStepId, StepGuide> = {
  school: {
    id: 'school',
    tagline: 'Your microschool identity across portals, receipts, and emails',
    whyItMatters:
      'Your school name is the legal and branded anchor of your entire workspace. It appears at the top of the Parent Portal, Student Workbooks, tuition invoices, door tablet roll-call displays, and automated invite emails.',
    howItWorks: [
      'Enter your public microschool, learning pod, or studio name.',
      'Choose your school type. It decides which features are switched on to start with.',
      'You can update school branding, logo, and time zone anytime in Settings after setup.',
    ],
    proTips: [
      'Use the exact name parents recognize (e.g. "Wildwood Microschool" or "Maple Hill Learning Pod").',
      'If you have not legally incorporated yet, you can use your working pod name and change it later without losing any data.',
    ],
    faqs: [
      {
        question: 'Can I change my school name later?',
        answer:
          'Yes! You can rename your school or update branding anytime under School Settings without breaking student records or active invitations.',
      },
      {
        question: 'What does School type change?',
        answer:
          'It picks the starting set of features for your school. Microschool: flexible, project-based learning with mastery portfolios. Hybrid Microschool: adds a gradebook, mastery reporting and structured academics. Childcare: daily care logs and check-in, with rooms and caregivers instead of classes and teachers. Elementary: grade levels, curriculum and a formal gradebook. Custom: you pick every feature yourself. You can change the type, or turn individual features on or off, later in Settings under School model.',
      },
      {
        question: 'What time zone does my school use?',
        answer:
          'It defaults to your local browser time zone, which powers your daily attendance timestamps, schedule hours, and invoice due dates.',
      },
    ],
  },
  families: {
    id: 'families',
    tagline: 'Bring your existing student and family roster into school',
    whyItMatters:
      'Import students and their parent contacts together. Siblings sharing a parent email are grouped into one family. You can prepare classes and curriculum before importing the roster.',
    howItWorks: [
      'Download the blank CSV template and fill in one row per student.',
      'Upload a CSV exported from your spreadsheet, or paste CSV text including its header row.',
      'Review validation results and the roster preview, then confirm the import.',
      'Alternatively, open Enrollment and share your application link so families can provide their own details.',
    ],
    proTips: [
      'Use the same parent email for siblings who belong to one family.',
      'Check Families for existing records before importing your roster.',
    ],
    faqs: [
      {
        question: 'Can I import an Excel or Google Sheets roster?',
        answer: 'Export your sheet as CSV, then upload the file. You can also paste CSV text with the template headers.',
      },
      {
        question: 'Can families provide their own details?',
        answer: 'Yes. Open Enrollment and share the application link. Review and approve received applications there.',
      },
      {
        question: 'Does importing send invitations?',
        answer: 'Review the imported records in Families and send parent invitations when you are ready.',
      },
    ],
  },
  teachers: {
    id: 'teachers',
    tagline: 'Give staff access to their assigned classes or rooms',
    whyItMatters:
      'Connected staff can open their assigned class or room and use the features your school has enabled.',
    howItWorks: [
      'Add a staff member by name and email address.',
      'Share their personal invitation link with them (or send it via automated email).',
      'The staff member accepts the invite, sets a password, and connects their account.',
      'This step is ready when at least one staff member has connected their account.',
    ],
    proTips: [
      'Are you a solo founder who also teaches? You can add yourself as a teacher guide so you can lead classes and record attendance directly!',
      'You can also copy the teacher invite link in Staff and paste it into an incognito window to accept it yourself while setting up.',
    ],
    faqs: [
      {
        question: 'What if I am the only teacher and also run the school?',
        answer:
          'Microschool founders frequently teach their own pods! Simply invite your own email address (or an alias/secondary email) as a teacher guide.',
      },
      {
        question: 'What can teachers see, and what stays private to school admins?',
        answer:
          'Teachers can see only their assigned classes, daily roll call, learning plans and student progress. School financial data, tuition invoices and payroll are visible only to school owners and admins.',
      },
    ],
  },
  class: {
    id: 'class',
    tagline: 'Organize children and staff into classes or rooms',
    whyItMatters:
      'A class or room roster connects children with the staff who work with them. It helps staff see who is in their care and which activities are available.',
    howItWorks: [
      'Choose how many classes you need, then click Create first class. In the form that opens, name the class and pick same-age or mixed-age.',
      'Assign at least one connected staff member. Add children when your roster is ready.',
      'Use the roster for attendance, care or learning activities, depending on which features your school uses.',
    ],
    proTips: [
      'Mixed-age pods are ideal for Montessori, forest schools, and multi-grade microschools.',
      'You can easily transfer students between pods or add secondary co-teachers later.',
    ],
    dependencyNote:
      'Once you name your school, you can set up its classes or rooms before adding families or staff.',
    faqs: [
      {
        question: 'What is the difference between same-age and mixed-age?',
        answer:
          'Same-age groups students of identical grade levels. Mixed-age allows multi-year cohorts (e.g. Montessori primary, ages 3–6, or studio pods) where older and younger peers collaborate together.',
      },
      {
        question: 'Can a student belong to more than one class?',
        answer:
          'Yes! Students can be enrolled in a core morning studio and an afternoon elective or enrichment pod.',
      },
    ],
  },
  curriculum: {
    id: 'curriculum',
    tagline: 'Define what each class will learn, discover, and build',
    whyItMatters:
      'Curriculum plans provide structure to your school day. When you link a curriculum plan with units and topics to a class, teachers can schedule daily learning sessions, set milestone checklists, and students can submit portfolio projects.',
    howItWorks: [
      'Select a class that needs learning plans.',
      'Add subjects (e.g. Math, Literacy, Nature Study, STEM, Practical Life).',
      'Add units or learning topics to each subject (either one-by-one or in bulk, one per line).',
      'Assign the plan to your class studio.',
    ],
    proTips: [
      'You can flesh out lesson plans and schedules later.',
      'You can use the "Add topics in bulk, one per line" tool to paste 10–20 unit titles from your existing curriculum in one click.',
      'You can start with a simple 2-unit outline for Week 1 and expand topics as the term progresses.',
    ],
    dependencyNote:
      'Why is Class setup required first? Curriculum is assigned to specific studios or pods. Once you create at least one class, you can assign learning plans to it here.',
    faqs: [
      {
        question: 'Can I customize learning plans for individual students?',
        answer:
          'Yes. Once assigned to a class, teachers can adjust milestone goals and learning speed for individual learners on their progress pages.',
      },
      {
        question: 'Do I need a full year of curriculum right now?',
        answer:
          'No! You only need one active subject with at least one topic unit to open your doors. You can flesh out future quarters anytime.',
      },
    ],
  },
}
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
  school: { name: string; time_zone?: string; setup_class_count?: number | null; module_visibility?: unknown } | null
  families?: Family[]
  students: Student[]
  teachers: Teacher[]
  plans: Plan[]
  classes: Class[]
  activities?: Activity[]
  sessions?: Session[]
}
export function setupProgress(data: SetupData, options: { guided?: boolean } = {}) {
  const visibility = normalizeModuleVisibility(data.school?.module_visibility)
  const schoolModel = detectArchetype(visibility)
  const activeFamilies = (data.families ?? []).filter((f) => f.status === 'active')
  const familyIds = new Set(activeFamilies.map((f) => f.id))
  // Only children who belong to an active family count: they are the ones a parent can see.
  const activeStudents = data.students.filter((s) => s.status === 'active')
  const students = activeStudents.filter((s) => s.family_id && familyIds.has(s.family_id))
  const teachers = data.teachers.filter(
    (g) => g.role === 'teacher_guide' && (options.guided
      ? g.status === 'active' || g.status === 'invited'
      : g.status === 'active' && Boolean(g.user_id)),
  )
  const plans = data.plans.filter((p) => p.units?.some((u) => u.title?.trim()))
  const composedClasses = data.classes.filter(
    (c) =>
      !c.archived &&
      ['same_age', 'mixed_age'].includes(c.grouping) &&
      teachers.some((g) => c.guide_ids.includes(g.id)),
  )
  const teachingClasses = composedClasses.filter((c) =>
    c.assignments?.some(
      (a) =>
        plans.some((p) => p.id === a.plan_id) && a.snapshot?.units?.some((u) => u.title?.trim()),
    ),
  )
  const classesNeedingCurriculum = composedClasses
    .filter((c) => !teachingClasses.some((ready) => ready.id === c.id))
    .map((c, index) => ({ id: c.id, name: c.name || `Class ${index + 1}` }))
  const done: Record<SetupStepId, boolean> = {
    school: Boolean(data.school?.name.trim() && (!options.guided || (visibility.school_model && isValidTimeZone(data.school.time_zone)))),
    families: students.length > 0,
    teachers: teachers.length > 0,
    class: composedClasses.length >= Math.max(1, data.school?.setup_class_count || 1),
    curriculum: teachingClasses.length >= Math.max(1, data.school?.setup_class_count || 1),
  }
  const steps = SETUP_STEPS.filter((step) => step.id !== 'curriculum' || visibility.curriculum).map((step) => {
    const childcareLabels = schoolModel === 'childcare' && step.id === 'class'
      ? { title: 'Set up your rooms', description: 'Create your rooms and assign caregivers. Add children when your roster is ready.', action: 'Create room' }
      : schoolModel === 'childcare' && step.id === 'teachers'
        ? { title: 'Connect a caregiver', description: 'Add a caregiver and share their invitation. This step is ready after they connect their account.', action: 'Add caregiver' }
        : {}
    const needsChild = step.id === 'families' && activeFamilies.length > 0 && !done.families
    return {
      ...step,
      ...childcareLabels,
      ...(needsChild
        ? {
            title: 'Add students/families',
            description:
              'Import student details for your existing families, or collect them through your enrollment link.',
          }
        : {}),
      required: !options.guided || (step.id !== 'families' && step.id !== 'curriculum'),
      done: done[step.id],
      missing: step.requires.filter((id) => !done[id]),
      guide: STEP_GUIDES[step.id],
    }
  })
  return {
    steps,
    schoolModel,
    completed: steps.filter((s) => s.required && s.done).length,
    total: steps.filter((s) => s.required).length,
    ready: steps.filter((s) => s.required).every((s) => s.done),
    next: steps.find((s) => s.required && !s.done && s.missing.length === 0)?.id || 'school',
    waitingTeachers: data.teachers.filter((g) => g.role === 'teacher_guide' && g.status === 'invited')
      .length,
    activeFamilies: activeFamilies.length,
    activeStudents: students.length,
    classesNeedingCurriculum,
  }
}
