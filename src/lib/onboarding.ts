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
    requires: ['school'],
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
      'Select your educational philosophy (Montessori, Classical, Waldorf, STEM, Project-Based, etc.) if applicable.',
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
        question: 'What time zone does my school use?',
        answer:
          'It defaults to your local browser time zone, which powers your daily attendance timestamps, schedule hours, and invoice due dates.',
      },
    ],
  },
  families: {
    id: 'families',
    tagline: 'Connect parents and their children to your school community',
    whyItMatters:
      'A microschool revolves around families. In Doodlepad, one family record holds the primary parent (and optional co-parent) along with all their enrolled children. You do NOT need to type families one by one—choose from 3 flexible enrollment paths.',
    howItWorks: [
      'Choose your preferred enrollment method: (1) Bulk CSV Spreadsheet Roster Import, (2) Parent Self-Enrollment Link, or (3) Copilot Quick-Enroll or Manual Entry.',
      'Bulk CSV Import: Upload your existing roster spreadsheet in seconds with automatic sibling grouping.',
      'Parent Self-Enrollment Link: Share your school enrollment link with parents so they enter their family and child details directly.',
      'Copilot or manual entry: Provide the actual student and family details. Review them before confirming enrolment.',
      'Once saved, parents can be invited to their portal to review daily feeds, attendance, and tuition.',
    ],
    proTips: [
      'You do NOT need to enter families one by one! Use the "Bulk Import" button on Families to upload an entire spreadsheet roster in seconds.',
      'You can share your Parent Self-Enrollment Link on your website or email newsletter for seamless self-serve registration.',
      'Use the Families page to check whether a family already has a record before enrolling another child.',
    ],
    faqs: [
      {
        question: 'Do I have to enter families manually one by one?',
        answer:
          'No! You can upload an entire spreadsheet roster via CSV Bulk Import in seconds, send parents a Self-Enrollment Link to register themselves, or use Copilot Quick-Enroll.',
      },
      {
        question: 'Do parents receive an email immediately?',
        answer:
          'Parents only receive an email when you click "Send Invite" or share their private onboarding link. Adding a family won’t notify parents prematurely.',
      },
      {
        question: 'Can I bulk import our existing spreadsheet?',
        answer:
          'Yes! You can bulk import student and family rosters via CSV with automatic sibling grouping.',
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
        question: 'What if I am the sole teacher and operator?',
        answer:
          'Microschool founders frequently teach their own pods! Simply invite your own email address (or an alias/secondary email) as a teacher guide.',
      },
      {
        question: 'What can teachers see vs. what is private to operators?',
        answer:
          'Teachers see only their assigned classes, daily roll call, learning plans, and student progress. They NEVER see school financial data, tuition invoices, or operator payroll.',
      },
    ],
  },
  class: {
    id: 'class',
    tagline: 'Organize children and staff into classes or rooms',
    whyItMatters:
      'A class or room roster connects children with the staff who work with them. It helps staff see who is in their care and which activities are available.',
    howItWorks: [
      'Choose whether the group is same-age or mixed-age.',
      'Assign at least one staff member and your enrolled children to the roster.',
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
  school: { name: string; setup_class_count?: number | null; module_visibility?: unknown } | null
  families?: Family[]
  students: Student[]
  teachers: Teacher[]
  plans: Plan[]
  classes: Class[]
  activities?: Activity[]
  sessions?: Session[]
}
export function setupProgress(data: SetupData) {
  const visibility = normalizeModuleVisibility(data.school?.module_visibility)
  const schoolModel = detectArchetype(visibility)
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
    c.assignments?.some(
      (a) =>
        plans.some((p) => p.id === a.plan_id) && a.snapshot?.units?.some((u) => u.title?.trim()),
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
  const steps = SETUP_STEPS.filter((step) => step.id !== 'curriculum' || visibility.curriculum).map((step) => {
    const childcareLabels = schoolModel === 'childcare' && step.id === 'class'
      ? { title: 'Set up your rooms', description: 'Create your rooms and assign children and caregivers to each one.', action: 'Create room' }
      : schoolModel === 'childcare' && step.id === 'teachers'
        ? { title: 'Connect a caregiver', description: 'Add a caregiver and share their invitation. This step is ready after they connect their account.', action: 'Add caregiver' }
        : {}
    const needsChild = step.id === 'families' && activeFamilies.length > 0 && !done.families
    return {
      ...step,
      ...childcareLabels,
      ...(needsChild
        ? {
            title: 'Add a child to a family',
            description:
              'Your family is added. Add at least one child to it to continue.',
          }
        : {}),
      done: done[step.id],
      missing: step.requires.filter((id) => !done[id]),
      guide: STEP_GUIDES[step.id],
    }
  })
  return {
    steps,
    schoolModel,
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
