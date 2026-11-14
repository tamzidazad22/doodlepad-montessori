import { calculateTuitionBreakdown, type TuitionCalculationParams } from '@/lib/billing'

export type CopilotActionType =
  | 'draft_invoices'
  | 'schedule_session'
  | 'quick_enroll'
  | 'setup_curriculum'
  | 'query_state'

export interface ActionCard {
  id?: string
  type: string
  title?: string
  summary?: string
  breakdown?: { label: string; value?: string }[]
  confirmLabel?: string
  payload?: Record<string, unknown>
  successHref?: string
  successLabel?: string
}

export interface CopilotSchoolContext {
  schoolId: string
  schoolName: string
  currency: string
  timeZone: string
  families: Array<{ id: string; name: string; email: string }>
  activeClasses: Array<{ id: string; name: string; studentIds: string[]; guideIds: string[] }>
  curriculumPlans: Array<{ id: string; title: string; subjectId: string; units: Array<{ title: string }> }>
  invoicesCount: number
  unpaidInvoicesCount: number
  unpaidTotal: number
}

/**
 * Builds an ActionCard for drafting tuition invoices with sliding-scale and voucher deductions.
 */
export function buildDraftInvoicesCard(
  params: TuitionCalculationParams & {
    title?: string
    dueDate?: string
    familyId?: string
    familyEmail?: string
    studentId?: string
  },
  context: CopilotSchoolContext,
): ActionCard {
  const result = calculateTuitionBreakdown(params)
  const family = context.families.find((f) => f.id === params.familyId || f.email === params.familyEmail)
  const familyLabel = family ? `${family.name || family.email}` : 'All Active Families'
  const targetFamilyId = family ? family.id : params.familyId || (context.families[0]?.id ?? '')

  const title = params.title || `Monthly Tuition (${new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' })})`
  const dueDate = params.dueDate || new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0]

  const breakdown: { label: string; value?: string }[] = [
    { label: 'Target Families', value: familyLabel },
    { label: 'Base Tuition', value: `$${result.baseAmount.toFixed(2)}` },
  ]

  if (result.discountDeduction > 0) {
    breakdown.push({
      label: params.discountLabel || 'Sliding-Scale Discount',
      value: `-$${result.discountDeduction.toFixed(2)}`,
    })
  }

  if (result.voucherDeduction > 0) {
    breakdown.push({
      label: params.voucherName || 'State Voucher Remittance Credit',
      value: `-$${result.voucherDeduction.toFixed(2)}`,
    })
  }

  if (result.proration !== 0) {
    breakdown.push({
      label: 'Proration Adjustment',
      value: `${result.proration > 0 ? '+' : '-'}$${Math.abs(result.proration).toFixed(2)}`,
    })
  }

  breakdown.push({
    label: 'Parent Balance Due',
    value: `$${result.finalAmount.toFixed(2)}`,
  })

  return {
    id: 'draft_invoices',
    type: 'draft_invoices',
    title: 'Draft Tuition Invoices',
    summary: `Ready to issue ${title} for $${result.finalAmount.toFixed(2)} (with $${result.voucherDeduction.toFixed(2)} state voucher remittance tracking).`,
    breakdown,
    confirmLabel: 'Confirm & Send Invoices',
    payload: {
      familyId: targetFamilyId,
      title,
      description: result.breakdownText,
      amount: result.finalAmount,
      currency: context.currency || 'USD',
      dueDate,
      status: 'sent',
      voucherAmount: result.voucherDeduction,
      voucherProgram: params.voucherProgram,
      voucherReference: params.voucherReference,
    },
    successHref: '/billing',
    successLabel: 'View in Billing →',
  }
}

/**
 * Builds an ActionCard for scheduling a session.
 */
export function buildScheduleSessionCard(
  params: {
    classId?: string
    className?: string
    title?: string
    startsAt?: string
    durationMinutes?: number
    meetingUrl?: string
    notes?: string
  },
  context: CopilotSchoolContext,
): ActionCard {
  const targetClass =
    context.activeClasses.find(
      (c) =>
        c.id === params.classId ||
        (params.className && c.name.toLowerCase().includes(params.className.toLowerCase())),
    ) || context.activeClasses[0]

  const starts = params.startsAt || new Date(Date.now() + 86400000).toISOString()
  const duration = params.durationMinutes || 60
  const ends = new Date(new Date(starts).getTime() + duration * 60000).toISOString()
  const title = params.title || 'Inquiry & Project Studio'

  const breakdown: { label: string; value?: string }[] = [
    { label: 'Class / Cohort', value: targetClass ? targetClass.name : 'Unassigned Class' },
    { label: 'Session Title', value: title },
    { label: 'Start Time', value: new Date(starts).toLocaleString() },
    { label: 'Duration', value: `${duration} minutes` },
  ]

  if (params.meetingUrl) {
    breakdown.push({ label: 'Meeting Link', value: params.meetingUrl })
  }

  return {
    id: 'schedule_session',
    type: 'schedule_session',
    title: 'Schedule Learning Session',
    summary: `Schedule "${title}" for ${targetClass?.name || 'Class'} with integrated attendance & progress tracking.`,
    breakdown,
    confirmLabel: 'Confirm & Schedule Session',
    payload: {
      classId: targetClass?.id,
      title,
      startsAt: starts,
      endsAt: ends,
      durationMinutes: duration,
      meetingUrl: params.meetingUrl,
      notes: params.notes,
    },
    successHref: '/sessions',
    successLabel: 'View in Calendar →',
  }
}

/**
 * Builds an ActionCard for quick student enrollment.
 */
export function buildEnrollStudentCard(
  params: {
    firstName: string
    lastName: string
    parentEmail: string
    familyName?: string
    gradeLevel?: string
    slidingScaleTier?: string
    voucherProgram?: string
    voucherAmount?: number
  },
  _context: CopilotSchoolContext,
): ActionCard {
  const studentName = `${params.firstName} ${params.lastName}`.trim()
  const familyName = params.familyName || `${params.lastName} Family`

  const breakdown: { label: string; value?: string }[] = [
    { label: 'Student', value: studentName },
    { label: 'Parent Email', value: params.parentEmail },
    { label: 'Family Name', value: familyName },
    { label: 'Grade Level', value: params.gradeLevel || 'Multi-Age Studio' },
  ]

  if (params.slidingScaleTier) {
    breakdown.push({ label: 'Sliding Scale Tier', value: params.slidingScaleTier })
  }

  if (params.voucherProgram) {
    breakdown.push({
      label: 'Voucher Program',
      value: `${params.voucherProgram}${params.voucherAmount ? ` ($${params.voucherAmount}/mo)` : ''}`,
    })
  }

  return {
    id: 'quick_enroll',
    type: 'quick_enroll',
    title: 'Quick Enroll Student',
    summary: `Enroll ${studentName} into ${params.gradeLevel || 'microschool'} and provision parent portal access.`,
    breakdown,
    confirmLabel: 'Confirm Enrollment',
    payload: {
      firstName: params.firstName,
      lastName: params.lastName,
      parentEmail: params.parentEmail.toLowerCase(),
      familyName,
      gradeLevel: params.gradeLevel,
      slidingScaleTier: params.slidingScaleTier,
      voucherProgram: params.voucherProgram,
      voucherAmount: params.voucherAmount,
    },
    successHref: '/families',
    successLabel: 'View in Families →',
  }
}

/**
 * Builds an ActionCard for 1-click starter curriculum setup (unblocks Dhvani's QA feedback).
 */
export function buildSetupCurriculumCard(
  params: {
    subjectName?: string
    planTitle?: string
    unitTitles?: string[]
  },
  _context: CopilotSchoolContext,
): ActionCard {
  const subjectName = params.subjectName || 'Inquiry & Discovery'
  const planTitle = params.planTitle || 'Microschool Core Curriculum (2026-2027)'
  const unitTitles = params.unitTitles || [
    'Unit 1: How Energy Shapes Power',
    'Unit 2: Ecosystems & Community Systems',
    'Unit 3: Scientific Investigation & Mathematics in Action',
  ]

  return {
    id: 'setup_curriculum',
    type: 'setup_curriculum',
    title: 'Set Up Starter Curriculum Plan',
    summary: `Generate "${subjectName}" with 3 thematic units and starter activities so guides can immediately schedule sessions.`,
    breakdown: [
      { label: 'Subject', value: subjectName },
      { label: 'Curriculum Plan', value: planTitle },
      { label: 'Thematic Units', value: `${unitTitles.length} Units (${unitTitles.join(', ')})` },
      { label: 'Initial Activities', value: '3 Starter Inquiry Activities' },
    ],
    confirmLabel: 'Create Starter Curriculum',
    payload: {
      subjectName,
      planTitle,
      unitTitles,
    },
    successHref: '/sessions',
    successLabel: 'Go to Sessions →',
  }
}

/**
 * Generates an informative markdown reply for query prompts (readiness, testing, overview).
 */
export function buildQueryResponse(
  queryType: 'overview' | 'invoices' | 'readiness' | 'student_testing',
  context: CopilotSchoolContext,
): { message: string; actionCard?: ActionCard } {
  switch (queryType) {
    case 'invoices': {
      return {
        message: `### 💳 Financial & Invoice Summary
- **Active Families Enrolled**: ${context.families.length}
- **Total Invoices Recorded**: ${context.invoicesCount}
- **Open / Unpaid Invoices**: ${context.unpaidInvoicesCount}
- **Outstanding Parent Balance**: $${context.unpaidTotal.toFixed(2)} ${context.currency}

You can draft new monthly tuition invoices with sliding scale tiers or state voucher credits anytime by saying *"Draft monthly tuition"*.`,
        actionCard: buildDraftInvoicesCard(
          {
            baseTuition: 1000,
            voucherProgram: 'ma_eec',
            voucherAmount: 650,
            voucherName: 'Massachusetts EEC Voucher',
          },
          context,
        ),
      }
    }

    case 'readiness': {
      const hasClasses = context.activeClasses.length > 0
      const hasCurriculum = context.curriculumPlans.length > 0
      const hasStudents = context.families.length > 0

      const checks = [
        hasStudents ? '✅ Families & Students enrolled' : '⚠️ No students enrolled yet',
        hasClasses ? '✅ Active classes and cohorts configured' : '⚠️ No active classes set up',
        hasCurriculum ? '✅ Curriculum outlines and units ready' : '❌ Curriculum plan required for activities',
      ]

      let advice = ''
      let actionCard: ActionCard | undefined

      if (!hasCurriculum) {
        advice = '\n\n👉 **Immediate Step**: To schedule sessions and activities without friction, create a starter curriculum plan below:'
        actionCard = buildSetupCurriculumCard({}, context)
      } else if (!hasClasses) {
        advice = '\n\n👉 **Next Step**: Create your first multi-age cohort in `/classes`.'
      } else {
        advice = '\n\n🎉 **All systems operational!** Your microschool is ready for daily sessions and mastery tracking.'
      }

      return {
        message: `### 📋 School Readiness Assessment\n${checks.join('\n')}${advice}`,
        actionCard,
      }
    }

    case 'student_testing': {
      return {
        message: `### 🔑 How to Test as a Student (QA Guide for Dhvani)

Students sign in at \`/login\` using a dedicated username (or username@students.doodlepad.invalid) and password.

#### Quick 3-Step Setup:
1. **Navigate to Families**: Go to \`/families\` and select any admitted student (or create one).
2. **Set Student Login**: In the student drawer, scroll to **Student Login**. Type a username (e.g. \`maya101\`) and set a password of at least 8 characters (e.g. \`TestStudent123!\`).
3. **Log in as Student**:
   - Open an incognito window or sign out.
   - Go to \`/login\`.
   - Enter username \`maya101\` and password \`TestStudent123!\`.
   - You will land directly in the **Student Portal** with today's timetable, assignments, and submitted work!`,
      }
    }

    case 'overview':
    default: {
      return {
        message: `### 🏫 ${context.schoolName} Overview
- **Active Cohorts & Classes**: ${context.activeClasses.length}
- **Enrolled Families**: ${context.families.length}
- **Curriculum Plans**: ${context.curriculumPlans.length}
- **Unpaid Invoices**: ${context.unpaidInvoicesCount} ($${context.unpaidTotal.toFixed(2)})

I am your **Operator Copilot**. Tell me what you'd like to do in plain English:
- *"Draft tuition with 20% sliding scale and EEC voucher"*
- *"Schedule Grade 3-5 Math session for Tuesday"*
- *"Quick enroll Maya Lin with Step Up scholarship"*
- *"Check school readiness & missing waivers"*`,
      }
    }
  }
}
