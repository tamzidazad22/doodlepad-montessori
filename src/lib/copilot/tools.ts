import { calculateTuitionBreakdown, type TuitionCalculationParams } from '@/lib/billing'
import {
  parseFamilyBillingProfile,
  SLIDING_SCALE_TIERS,
  VOUCHER_PROGRAMS,
  type FamilyBillingProfile,
} from '@/lib/family-billing-profile'
import {
  STARTER_FORM_TEMPLATES,
  getStarterTemplateById,
  computeMissingFormsSummary,
} from '@/lib/form-templates'

export type CopilotActionType =
  | 'draft_invoices'
  | 'schedule_session'
  | 'quick_enroll'
  | 'setup_curriculum'
  | 'draft_form_template'
  | 'summarize_payroll_hours'
  | 'query_state'
  | 'setup_school_suite'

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
  families: Array<{
    id: string
    name: string
    email: string
    notes?: string | null
    billingProfile?: FamilyBillingProfile
  }>
  activeClasses: Array<{ id: string; name: string; studentIds: string[]; guideIds: string[] }>
  curriculumPlans: Array<{ id: string; title: string; subjectId: string; units: Array<{ title: string }> }>
  invoicesCount: number
  unpaidInvoicesCount: number
  unpaidTotal: number
  /** Optional roster + form-submission data used by the missing-forms tool. */
  students?: Array<{ id: string; name: string }>
  formSubmissions?: Array<{ studentId: string; templateKey: string }>
  /** Optional weekly staff hours used by the payroll-summary tool. */
  staffWeeklyHours?: StaffWeeklyHours[]
}

export type StaffWeeklyHours = {
  staffId?: string
  name: string
  role?: string
  /** Total teaching + prep hours for the week. */
  hours: number
  /** Hourly rate; falls back to the tool's default when omitted. */
  hourlyRate?: number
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
  const family = context.families.find((f) => f.id === params.familyId || f.email === params.familyEmail)
  const familyLabel = family ? `${family.name || family.email}` : 'All Active Families'
  const targetFamilyId = family ? family.id : params.familyId || (context.families[0]?.id ?? '')

  // If no explicit discount or voucher overrides were passed in params, auto-apply family billing profile
  let resolvedParams = { ...params }
  const hasExplicitDiscount =
    (params.discountType && params.discountType !== 'none') ||
    Boolean(params.discountPercent) ||
    Boolean(params.discountAmount)
  const hasExplicitVoucher =
    (params.voucherProgram && params.voucherProgram !== 'none') || Boolean(params.voucherAmount)

  if (family && (!hasExplicitDiscount || !hasExplicitVoucher)) {
    const profile =
      family.billingProfile ||
      (family.notes ? parseFamilyBillingProfile(family.notes, family.id) : null)

    if (profile) {
      if (!hasExplicitDiscount) {
        const tier = profile.tier || 'tier_1_full'
        const isSlidingScale = tier !== 'tier_1_full'
        const tierPreset = SLIDING_SCALE_TIERS[tier]
        const discountPercent =
          profile.discountPercent !== undefined && profile.discountPercent > 0
            ? profile.discountPercent
            : isSlidingScale
              ? tierPreset?.defaultDiscountPercent || 0
              : 0
        const discountAmount = profile.discountAmount || 0

        if (isSlidingScale || discountPercent > 0 || discountAmount > 0) {
          resolvedParams.discountType = isSlidingScale ? 'sliding_scale' : 'custom'
          resolvedParams.discountLabel =
            profile.tierLabel || (isSlidingScale ? tierPreset?.label : 'Sliding-Scale Discount')
          if (discountPercent > 0) {
            resolvedParams.discountPercent = discountPercent
          } else if (discountAmount > 0) {
            resolvedParams.discountAmount = discountAmount
          }
        }
      }

      if (!hasExplicitVoucher) {
        if (profile.voucherProgram && profile.voucherProgram !== 'none') {
          const voucherAmount = Number(profile.monthlyVoucherAmount) || 0
          if (voucherAmount > 0) {
            resolvedParams.voucherProgram = profile.voucherProgram
            resolvedParams.voucherName =
              profile.voucherProgramLabel ||
              VOUCHER_PROGRAMS[profile.voucherProgram]?.defaultName ||
              'State Voucher Remittance Credit'
            resolvedParams.voucherReference = profile.voucherCaseNumber || ''
            resolvedParams.voucherAmount = voucherAmount
          }
        }
      }
    }
  }

  const result = calculateTuitionBreakdown(resolvedParams)
  const title = resolvedParams.title || `Monthly Tuition (${new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' })})`
  const dueDate = resolvedParams.dueDate || new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0]

  const breakdown: { label: string; value?: string }[] = [
    { label: 'Target Families', value: familyLabel },
    { label: 'Base Tuition', value: `$${result.baseAmount.toFixed(2)}` },
  ]

  if (result.discountDeduction > 0) {
    breakdown.push({
      label: resolvedParams.discountLabel || 'Sliding-Scale Discount',
      value: `-$${result.discountDeduction.toFixed(2)}`,
    })
  }

  if (result.voucherDeduction > 0) {
    breakdown.push({
      label: resolvedParams.voucherName || 'State Voucher Remittance Credit',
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
      voucherProgram: resolvedParams.voucherProgram,
      voucherReference: resolvedParams.voucherReference,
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
  const normClass = (params.className || '').toLowerCase().trim()
  const targetClass =
    context.activeClasses.find(
      (c) =>
        c.id === params.classId ||
        (normClass &&
          (c.name.toLowerCase().includes(normClass) || normClass.includes(c.name.toLowerCase()))),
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

  if (params.notes) {
    breakdown.push({ label: 'Studio Notes', value: params.notes })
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
    firstName?: string
    lastName?: string
    studentName?: string
    parentEmail?: string
    familyName?: string
    gradeLevel?: string
    slidingScaleTier?: string
    voucherProgram?: string
    voucherAmount?: number
  },
  _context: CopilotSchoolContext,
): ActionCard {
  let firstName = (params.firstName || '').trim()
  let lastName = (params.lastName || '').trim()

  if ((!firstName || !lastName) && params.studentName) {
    const parts = params.studentName.trim().split(/\s+/)
    firstName = firstName || parts[0] || 'Student'
    lastName = lastName || parts.slice(1).join(' ') || 'Learner'
  }

  firstName = firstName || 'Student'
  lastName = lastName || 'Learner'

  const studentName = `${firstName} ${lastName}`.trim()
  const familyName = params.familyName || `${lastName} Family`
  const parentEmail = (
    params.parentEmail || `${firstName.toLowerCase()}.${lastName.toLowerCase()}@family.example.com`
  ).toLowerCase()

  const breakdown: { label: string; value?: string }[] = [
    { label: 'Student', value: studentName },
    { label: 'Parent Email', value: parentEmail },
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
      firstName,
      lastName,
      parentEmail,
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

export interface SetupSchoolSuiteParams {
  schoolName?: string
  philosophy?: string
  cohorts?: Array<{ name: string; ageRange?: string; description?: string }> | string[]
  leadTeacherName?: string
  leadTeacherEmail?: string
  monthlyTuition?: number
  curriculumTrack?: string
}

/**
 * Builds an ActionCard for conversational microschool setup wizard.
 */
export function buildSetupSchoolSuiteCard(
  params: SetupSchoolSuiteParams,
  context: CopilotSchoolContext,
): ActionCard {
  const schoolName = (params.schoolName || context.schoolName || 'Microschool').trim()
  const philosophy = (params.philosophy || 'Inquiry & Discovery').trim()

  let cohortList: Array<{ name: string; ageRange?: string; description?: string }> = []
  if (Array.isArray(params.cohorts) && params.cohorts.length > 0) {
    cohortList = params.cohorts.map((c) => {
      if (typeof c === 'string') {
        return { name: c.trim() }
      }
      return {
        name: c.name?.trim() || 'Studio Cohort',
        ageRange: c.ageRange?.trim(),
        description: c.description?.trim(),
      }
    })
  } else {
    if (/montessori/i.test(philosophy)) {
      cohortList = [
        { name: 'Primary Studio', ageRange: 'Ages 3–6' },
        { name: 'Elementary Studio', ageRange: 'Ages 6–12' },
      ]
    } else if (/stem|project/i.test(philosophy)) {
      cohortList = [
        { name: 'Maker Studio', ageRange: 'Grades 1–4' },
        { name: 'Innovation Lab', ageRange: 'Grades 5–8' },
      ]
    } else if (/forest|outdoor/i.test(philosophy)) {
      cohortList = [
        { name: 'Sapling Studio', ageRange: 'Ages 4–7' },
        { name: 'Explorer Pod', ageRange: 'Ages 8–12' },
      ]
    } else if (/classical/i.test(philosophy)) {
      cohortList = [
        { name: 'Grammar Studio', ageRange: 'Grades 1–4' },
        { name: 'Logic Cohort', ageRange: 'Grades 5–8' },
      ]
    } else {
      cohortList = [
        { name: 'Primary Studio', ageRange: 'Ages 3–6' },
        { name: 'Elementary Studio', ageRange: 'Ages 6–11' },
      ]
    }
  }

  const cohortNames = cohortList.map((c) => c.name).join(', ')
  const curriculumTrack = params.curriculumTrack || `${philosophy} Core Framework`
  const tuitionText =
    params.monthlyTuition && params.monthlyTuition > 0
      ? `$${params.monthlyTuition.toLocaleString()}/mo`
      : '$1,200/mo'

  const staffText = params.leadTeacherEmail
    ? `${params.leadTeacherName || 'Lead Guide'} (${params.leadTeacherEmail})`
    : 'School Founder as Lead Guide'

  const summary = `Create ${cohortList.length} studio cohorts (${cohortNames}), initialize ${philosophy} curriculum, configure ${tuitionText} tuition rate, and invite ${params.leadTeacherName || 'Lead Guide'} as Lead Guide.`

  const breakdown: { label: string; value?: string }[] = [
    { label: 'School', value: `${schoolName} (${philosophy})` },
    { label: 'Cohorts', value: `${cohortList.length} Studios (${cohortNames})` },
    { label: 'Curriculum', value: `${curriculumTrack} (3 thematic units)` },
    { label: 'Tuition', value: tuitionText },
    { label: 'Staff', value: staffText },
  ]

  return {
    id: 'setup_school_suite',
    type: 'setup_school_suite',
    title: `Launch School Setup: ${schoolName}`,
    summary,
    breakdown,
    confirmLabel: 'Confirm & Launch School',
    payload: {
      schoolName,
      philosophy,
      cohorts: cohortList,
      leadTeacherName: params.leadTeacherName,
      leadTeacherEmail: params.leadTeacherEmail,
      monthlyTuition: params.monthlyTuition,
      curriculumTrack,
    },
    successHref: '/getting-started',
    successLabel: 'View School Dashboard →',
  }
}

const CATEGORY_LABELS: Record<string, string> = {
  health: 'Health & Safety',
  liability: 'Liability Waiver',
  consent: 'Media Consent',
  billing: 'Billing / Voucher',
}

/**
 * Builds an ActionCard that creates and publishes one of the starter parent-form
 * templates (Epic 6.1). Confirming it inserts the form via the execute route.
 */
export function buildDraftFormTemplateCard(
  params: { templateId?: string },
  _context: CopilotSchoolContext,
): ActionCard {
  const template = getStarterTemplateById(params.templateId || '') || STARTER_FORM_TEMPLATES[0]

  return {
    id: 'draft_form_template',
    type: 'draft_form_template',
    title: 'Draft Parent Form',
    summary: `Create "${template.title}" with ${template.fields.length} pre-filled fields and publish it to parents.`,
    breakdown: [
      { label: 'Template', value: template.title },
      { label: 'Category', value: CATEGORY_LABELS[template.category] || template.category },
      { label: 'Fields', value: `${template.fields.length} fields` },
    ],
    confirmLabel: 'Create & Publish Form',
    payload: {
      templateId: template.id,
      title: template.title,
      description: template.description,
      fields: template.fields,
      audience: 'parents',
      status: 'published',
    },
    successHref: '/forms',
    successLabel: 'View in Forms →',
  }
}

/**
 * Summarizes which required starter forms are still outstanding across the roster,
 * and offers a 1-click draft of the most-missing template as an Action Card.
 */
export function buildMissingFormsResponse(
  context: CopilotSchoolContext,
): { message: string; actionCard?: ActionCard } {
  const requiredKeys = STARTER_FORM_TEMPLATES.map((t) => t.id)
  const summary = computeMissingFormsSummary(
    context.students || [],
    context.formSubmissions || [],
    requiredKeys,
  )

  if (summary.totalStudents === 0) {
    return {
      message: `### 📋 Missing Parent Forms\nNo enrolled students yet, so there are no forms to chase. Once families are admitted, I can track the four starter forms (medical/emergency, field-trip waiver, media release, and voucher split-pay) and flag who is missing what.`,
      actionCard: buildDraftFormTemplateCard({ templateId: 'medical-emergency' }, context),
    }
  }

  const topTemplateId = [...requiredKeys].sort(
    (a, b) => (summary.missingByTemplate[b] || 0) - (summary.missingByTemplate[a] || 0),
  )[0]
  const topTemplate = getStarterTemplateById(topTemplateId)

  const outstandingLines = summary.outstandingStudents
    .slice(0, 6)
    .map((s) => {
      const names = s.missing
        .map((key) => getStarterTemplateById(key)?.title || key)
        .join(', ')
      return `- **${s.studentName}** — missing ${s.missing.length}: ${names}`
    })
    .join('\n')

  const message = `### 📋 Missing Parent Forms
- **Students tracked**: ${summary.totalStudents}
- **Required forms per student**: ${summary.requiredKeys.length}
- **Completed**: ${summary.totalSubmitted} / ${summary.totalRequired} (${summary.completionPercent}%)
- **Outstanding forms**: ${summary.totalMissing}

${summary.outstandingStudents.length > 0 ? `**Families still owing forms:**\n${outstandingLines}${summary.outstandingStudents.length > 6 ? `\n- …and ${summary.outstandingStudents.length - 6} more` : ''}` : '🎉 Every tracked student has submitted all required forms.'}

${topTemplate ? `The most-missing form is **${topTemplate.title}**. I can draft and publish it in one click below.` : ''}`

  return {
    message,
    actionCard:
      summary.totalMissing > 0 ? buildDraftFormTemplateCard({ templateId: topTemplateId }, context) : undefined,
  }
}

/** Default hourly rate used when a staff entry has no explicit rate. */
export const DEFAULT_STAFF_HOURLY_RATE = 35

/**
 * Builds an ActionCard summarizing weekly staff teaching hours and estimated gross
 * pay, linking to the /staff payroll CSV export (Epic 0.3).
 */
export function buildPayrollSummaryCard(
  params: { weekLabel?: string; staff?: StaffWeeklyHours[]; defaultHourlyRate?: number },
  context: CopilotSchoolContext,
): ActionCard {
  const defaultRate = params.defaultHourlyRate ?? DEFAULT_STAFF_HOURLY_RATE
  const staff = params.staff ?? context.staffWeeklyHours ?? []
  const weekLabel = params.weekLabel || 'this week'

  const rows = staff.map((member) => {
    const hours = Math.max(0, Number(member.hours) || 0)
    const rate = member.hourlyRate && member.hourlyRate > 0 ? member.hourlyRate : defaultRate
    const gross = Math.round(hours * rate * 100) / 100
    return { name: member.name, role: member.role, hours, rate, gross }
  })

  const totalHours = Math.round(rows.reduce((sum, r) => sum + r.hours, 0) * 100) / 100
  const totalGross = Math.round(rows.reduce((sum, r) => sum + r.gross, 0) * 100) / 100
  const currency = context.currency || 'USD'

  const breakdown: { label: string; value?: string }[] = rows
    .slice(0, 8)
    .map((r) => ({
      label: `${r.name}${r.role ? ` · ${r.role}` : ''}`,
      value: `${r.hours.toFixed(2)} hrs · $${r.gross.toFixed(2)}`,
    }))

  if (rows.length > 8) {
    breakdown.push({ label: `+${rows.length - 8} more staff`, value: '' })
  }

  breakdown.push({ label: 'Total teaching hours', value: `${totalHours.toFixed(2)} hrs` })
  breakdown.push({ label: 'Estimated gross pay', value: `$${totalGross.toFixed(2)} ${currency}` })

  return {
    id: 'summarize_payroll_hours',
    type: 'summarize_payroll_hours',
    title: 'Weekly Staff Hours & Payroll',
    summary:
      rows.length > 0
        ? `${rows.length} staff logged ${totalHours.toFixed(2)} teaching hours ${weekLabel}, an estimated $${totalGross.toFixed(2)} ${currency} gross. Export to Gusto / ADP / Wave from Staff.`
        : `No staff teaching hours recorded ${weekLabel} yet. Once sessions are scheduled with assigned guides, I can total hours and estimate gross pay here.`,
    breakdown,
    payload: {
      weekLabel,
      totalHours,
      totalGross,
      currency,
      staff: rows,
    },
    successHref: '/staff',
    successLabel: 'Open Payroll Export →',
  }
}

/**
 * Generates an informative markdown reply for query prompts (readiness, testing, overview).
 */
export function buildQueryResponse(
  queryType: 'overview' | 'invoices' | 'readiness' | 'student_testing' | { intent?: string; notes?: string },
  context: CopilotSchoolContext,
): { message: string; actionCard?: ActionCard } {
  const type = typeof queryType === 'string' ? queryType : queryType?.intent || 'overview'
  switch (type) {
    case 'invoices': {
      return {
        message: `Financial & Invoice Summary
Active Families Enrolled: ${context.families.length}
Total Invoices Recorded: ${context.invoicesCount}
Open / Unpaid Invoices: ${context.unpaidInvoicesCount}
Outstanding Parent Balance: $${context.unpaidTotal.toFixed(2)} ${context.currency}

You can draft new monthly tuition invoices with sliding scale tiers or state voucher credits anytime by saying "Draft monthly tuition".`,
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
        hasStudents ? 'Families & Students enrolled' : 'No students enrolled yet',
        hasClasses ? 'Active classes and cohorts configured' : 'No active classes set up',
        hasCurriculum ? 'Curriculum outlines and units ready' : 'Curriculum plan required for activities',
      ]

      let advice = ''
      let actionCard: ActionCard | undefined

      if (!hasCurriculum) {
        advice = '\n\nImmediate Step: To schedule sessions and activities without friction, create a starter curriculum plan below.'
        actionCard = buildSetupCurriculumCard({}, context)
      } else if (!hasClasses) {
        advice = '\n\nNext Step: Create your first multi-age cohort in Classes.'
      } else {
        advice = '\n\nAll systems operational. Your microschool is ready for daily sessions and mastery tracking.'
      }

      return {
        message: `School Readiness Assessment\n${checks.join('\n')}${advice}`,
        actionCard,
      }
    }

    case 'student_testing': {
      return {
        message: `How to Test as a Student (QA Guide)

Students sign in at /login using a dedicated username and password.

Quick 3-Step Setup:
1. Navigate to Families: Go to /families and select any admitted student (or create one).
2. Set Student Login: In the student drawer, scroll to Student Login. Type a username (e.g. maya101) and set a password of at least 8 characters (e.g. TestStudent123!).
3. Log in as Student:
   - Open an incognito window or sign out.
   - Go to /login.
   - Enter username maya101 and password TestStudent123!.
   - You will land directly in the Student Portal with today's timetable, assignments, and submitted work!`,
      }
    }

    case 'overview':
    default: {
      return {
        message: `${context.schoolName} Overview
Active Cohorts & Classes: ${context.activeClasses.length}
Enrolled Families: ${context.families.length}
Curriculum Plans: ${context.curriculumPlans.length}
Unpaid Invoices: ${context.unpaidInvoicesCount} ($${context.unpaidTotal.toFixed(2)})

I am your Operator Copilot. Tell me what you would like to do in plain English:
- Draft tuition with 20% sliding scale and EEC voucher
- Schedule Grade 3-5 Math session for Tuesday
- Quick enroll Maya Lin with Step Up scholarship
- Check school readiness & missing waivers`,
      }
    }
  }
}

/**
 * Strips raw markdown headers, bold/italic markers, and forbidden sparkle emojis
 * so copilot responses read like a natural human colleague.
 */
export function cleanConversationalText(text: string): string {
  if (!text) return ''
  return text
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/^#+\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim()
}

/**
 * Generates natural, human conversational answers for common queries and follow-ups
 * when Gemini API key is absent/invalid or for instant contextual explanations.
 */
export function buildConversationalResponse(
  userMessage: string,
  context: CopilotSchoolContext,
  lastActionCard?: ActionCard,
  _history?: Array<{ role: string; content?: string; text?: string }>,
  role?: string,
): string {
  const lower = userMessage.toLowerCase().trim()
  const clean = lower.replace(/[?!.,;]/g, '').trim()

  // 1. Identity / "Who are you" questions
  if (/(who are you|what are you|who r u|what is your name|tell me about yourself|introduce yourself)\b/i.test(clean)) {
    if (role === 'teacher_guide') {
      return `I am your Teacher Copilot, an AI classroom co-guide for ${context.schoolName}. I can help you brainstorm studio sessions, plan differentiated inquiry quests, draft student observations and family updates, and track learner progress. What would you like to explore today?`
    }
    return `I am your Operator Copilot, an AI school co-director for ${context.schoolName}. I can help you check tuition and voucher balances, review licensing readiness, manage cohort enrollment, summarize payroll hours, or draft school-wide announcements. What would you like to work on?`
  }

  // 2. Greetings
  if (/^(hi|hello|hey|good\s+(morning|afternoon|evening)|howdy|sup)\b/i.test(clean)) {
    if (role === 'teacher_guide') {
      return `Hello! I am your Teacher Copilot, an AI classroom co-guide for ${context.schoolName}. I can help you brainstorm studio sessions, plan differentiated inquiry quests, draft student observations and family updates, and track learner progress. What would you like to explore today?`
    }
    return 'Hello! I am your Operator Copilot and AI school co-director. I can help you brainstorm studio sessions and curriculum plans, check tuition collections and state voucher balances, draft family updates, review school readiness, or schedule upcoming classes. What would you like to work on?'
  }

  // 3. Gratitude / Pleasantries
  if (/^(thanks|thank you|awesome|great|cool|perfect|sounds good)\b/i.test(clean)) {
    return `You're very welcome! Let me know if there's anything else you'd like to work on for ${context.schoolName}.`
  }

  // 4. How are you
  if (/^(how are you|how's it going|how are things)\b/i.test(clean)) {
    return `I'm doing well, ready to help you with ${context.schoolName}! What's on your agenda today?`
  }

  // 5. Explanations of active action card or follow-up
  if (/(what is that|what is this|what does this do|what does that do|explain|tell me more|can you explain|what does that mean)/i.test(clean)) {
    if (lastActionCard) {
      if (lastActionCard.type === 'draft_invoices' || lastActionCard.id === 'draft_invoices') {
        return `That is a draft to issue tuition invoices for your families. It calculates any sliding scale discounts or state voucher credits before anything is sent. If it looks right, click "${lastActionCard.confirmLabel || 'Confirm & Send Invoices'}" to issue them.`
      }
      if (lastActionCard.type === 'schedule_session' || lastActionCard.id === 'schedule_session') {
        return `That is a learning session scheduling card. It sets up the session on your calendar with an integrated Google Meet room and attendance tracking. Click "${lastActionCard.confirmLabel || 'Confirm & Schedule Session'}" when you are ready to post it.`
      }
      if (lastActionCard.type === 'quick_enroll' || lastActionCard.id === 'quick_enroll') {
        return `That is a quick enrollment card to register a new student with their grade level and scholarship voucher tracking. Confirming it will create their student and family records.`
      }
      if (lastActionCard.type === 'setup_curriculum' || lastActionCard.id === 'setup_curriculum') {
        return `That is a starter curriculum plan with inquiry units so you can begin scheduling sessions and student activities immediately.`
      }
      if (lastActionCard.type === 'draft_form_template' || lastActionCard.id === 'draft_form_template') {
        return `That is a draft parent form ready to be published to your families. Once confirmed, parents will receive it in their portal to fill out.`
      }
      if (lastActionCard.type === 'setup_school_suite' || lastActionCard.id === 'setup_school_suite') {
        return `That is your school setup wizard card. Confirming it will provision your studio cohorts, initialize your starter curriculum framework, set your tuition rate, and invite your lead guide so your school is ready for families.`
      }
      if (lastActionCard.type === 'summarize_payroll_hours' || lastActionCard.id === 'summarize_payroll_hours') {
        return `That is a summary of your staff teaching hours and estimated gross pay for the week. You can click Open Payroll Export to download the CSV for Gusto or ADP.`
      }
      return `That card is for ${lastActionCard.title || 'your school action'}: ${lastActionCard.summary || ''} You can review the details and click "${lastActionCard.confirmLabel || 'Confirm'}" to proceed.`
    }
    return 'I do not see an active action card right now. Tell me what you would like to do, such as drafting tuition, scheduling a class session, or enrolling a student, and I will prepare a card for you.'
  }

  // 6. Modifying parameters / time
  if (/(change the time|change time|different time|change date|reschedule|update time)/i.test(clean)) {
    return 'To change the time or details, tell me the exact session and time you prefer (for example, "Schedule Math session for tomorrow at 2:00 PM"), and I will generate an updated card for you.'
  }

  // 7. Session Planning & Studio Brainstorming (Conversational inquiry - NO action card)
  if (
    clean.includes('brainstorm') ||
    clean.includes('plan a session') ||
    clean.includes('plan a science') ||
    clean.includes('studio idea') ||
    clean.includes('science workshop') ||
    clean.includes('activity idea') ||
    clean.includes('help me plan') ||
    (clean.includes('plan') && (clean.includes('studio') || clean.includes('workshop') || clean.includes('session')))
  ) {
    const cohortHint = context.activeClasses[0]?.name ? `for ${context.activeClasses[0].name}` : 'for your multi-age cohorts'
    return `I would love to help you plan and brainstorm an inquiry studio session! Here are three hands-on concepts tailored for cross-grade exploration:
1. Kinetic Energy & Maker Physics: Learners prototype custom ramps and ball tracks to test velocity, momentum, and friction using natural and recycled materials.
2. Ecosystem Micro-Habitats: An outdoor observation walk where students map soil layers, sample micro-organisms, and sketch botanical specimens in field journals.
3. Hydraulic Filtration Lab: Launching with a community design question on clean water, students build small-scale multi-layer gravity filters and record filtration efficiency.
Which cohort should we run this ${cohortHint}, and what day and time were you thinking? Let me know if you would like this held in the studio or with a remote Google Meet link, and once you confirm the details, I can prepare the calendar schedule for you.`
  }

  // 8. Tuition & Voucher Status / Financial Inquiries (Conversational inquiry - NO action card)
  if (
    (clean.includes('tuition') && (clean.includes('how') || clean.includes('check') || clean.includes('balance') || clean.includes('status') || clean.includes('doing'))) ||
    clean.includes('voucher balance') ||
    clean.includes('financial status') ||
    clean.includes('billing status')
  ) {
    return `Here is our financial and tuition summary for ${context.schoolName}: We currently have ${context.families.length} enrolled family/families and ${context.invoicesCount} total invoice(s) recorded. There are ${context.unpaidInvoicesCount} unpaid invoice(s) totaling $${context.unpaidTotal.toFixed(2)}. Our state voucher remittance tracking (like Florida Step Up / PEP and Massachusetts EEC) and sliding-scale tiers are ready. Would you like me to draft tuition invoices for this cycle, or look into specific family accounts?`
  }

  // 9. Invoices / billing questions (e.g. "how many unpaid invoices?")
  if (/(how many unpaid invoices|unpaid invoices|how much is owed|who owes money|unpaid balance|outstanding balance)/i.test(clean)) {
    if (context.unpaidInvoicesCount === 0) {
      return 'You currently have zero unpaid invoices; all family accounts are up to date.'
    }
    return `You currently have ${context.unpaidInvoicesCount} unpaid invoice(s) totaling $${context.unpaidTotal.toFixed(2)}. Would you like me to draft monthly tuition or review family balances in Billing?`
  }

  // 10. Family Update / Announcement Drafting (Conversational inquiry - NO action card)
  if (
    clean.includes('update for families') ||
    clean.includes('message for parents') ||
    clean.includes('announcement') ||
    clean.includes('newsletter') ||
    (clean.includes('draft') && (clean.includes('update') || clean.includes('email') || clean.includes('note') || clean.includes('announcement')))
  ) {
    return `Here is a warm, thoughtfully structured draft update you can share with your school families:

Dear Families,

We have had an inspiring week in our learning studios! Our learners have shown remarkable curiosity and peer collaboration as they tackled their hands-on inquiry projects and daily studio challenges.

A few key highlights and reminders for the coming week:
- Studio Focus: Next week we will be expanding on our interdisciplinary investigations—ask your learner about their latest design experiments and journal reflections.
- Weekly Timetable: Please check your parent portal for upcoming studio schedules and any special materials needed.
- Outstanding Waivers: If you have not yet completed your seasonal emergency forms or media releases, please take a moment to submit them through your portal.

Thank you for your partnership and for being such a wonderful part of our microschool community!

Warmly,
The Lead Guide Team

Feel free to customize any specific announcements or dates, or let me know if you would like me to tailor this for a specific cohort!`
  }

  // 11. Licensing & School Readiness (Conversational inquiry - NO action card)
  if (
    clean.includes('licensing') ||
    clean.includes('readiness') ||
    clean.includes('checklist') ||
    clean.includes('check school') ||
    clean.includes('are we ready')
  ) {
    return `Here is your school readiness and licensing assessment for ${context.schoolName}:
- Cohorts & Classrooms: ${context.activeClasses.length > 0 ? `${context.activeClasses.length} active class cohort(s) configured (${context.activeClasses.map((c) => c.name).join(', ')}).` : 'No active classes configured yet; create your first cohort in Classes.'}
- Enrolled Families: ${context.families.length > 0 ? `${context.families.length} family/families currently active on your roster.` : 'No enrolled families yet; you can invite families or quick-enroll learners in Families.'}
- Curriculum Foundations: ${context.curriculumPlans.length > 0 ? `${context.curriculumPlans.length} curriculum plan(s) created.` : 'Starter curriculum recommended to structure inquiry goals.'}
- Health, Safety & Waivers: Ensure parents have completed required medical waivers, emergency contacts, and state voucher split-pay documentation.
${context.activeClasses.length > 0 && context.families.length > 0 ? 'Your operational foundations are strong and ready for daily studio sessions!' : 'You are well on your way—let me know if you would like help setting up starter curriculum or adding your cohorts.'}`
  }

  // 12. Classes / cohorts questions
  if (/(how many classes|what classes|what are our cohorts|active cohorts|list classes|cohorts)/i.test(clean)) {
    if (context.activeClasses.length > 0) {
      return `You have ${context.activeClasses.length} active class cohort(s): ${context.activeClasses.map((c) => c.name).join(', ')}. Let me know if you would like to schedule a session for any of them.`
    }
    return 'You do not have any active class cohorts configured yet. You can create your first cohort in Classes.'
  }

  // 13. Families / student count questions
  if (/(how many students|how many families|who is enrolled|enrolled families)/i.test(clean)) {
    return `You currently have ${context.families.length} enrolled family/families in ${context.schoolName}. You can manage student records in Families or tell me to enroll a new student anytime.`
  }

  // 14. Testing student login guide
  if (clean.includes('test student login') || clean.includes('how to test student') || clean.includes('student portal')) {
    return `To test student login in QA:
1. Navigate to Families: Open any admitted student drawer.
2. Set Credentials: Under Student Login, enter a username (e.g. maya101) and password (e.g. TestStudent123!).
3. Sign In: Open an incognito window, navigate to /login, and enter the student credentials to access the Student Portal with timetables and assignments.`
  }

  // 15. Capabilities / "What can you do" questions
  if (/(what can you do|how can you help|how do you work|what are your capabilities|help me)\b/i.test(clean)) {
    if (role === 'teacher_guide') {
      return `I can help you brainstorm studio sessions, plan differentiated inquiry quests, draft student observations and family updates, and track learner progress for ${context.schoolName}. What would you like to explore today?`
    }
    return `I can help you check tuition and voucher balances, review licensing readiness, manage cohort enrollment, summarize payroll hours, or draft school-wide announcements for ${context.schoolName}. What would you like to work on?`
  }

  // 16. Catch-all fallback
  if (role === 'teacher_guide') {
    return `I'm here to support your teaching studio at ${context.schoolName}. We can brainstorm hands-on project ideas, draft family updates, or organize upcoming sessions. What's on your mind?`
  }
  return `I'm here to partner with you on running ${context.schoolName}. We can check tuition and vouchers, review licensing readiness, or plan upcoming sessions. What would you like to tackle?`
}

/**
 * Checks if a user message is an explicit action command (e.g. "Schedule X on Tuesday", "Draft tuition invoices")
 * rather than a conversational inquiry or brainstorming question.
 */
export function isExplicitActionRequest(message: string): { isAction: boolean; actionType?: CopilotActionType } {
  const lower = message.toLowerCase().replace(/[’‘]/g, "'").trim()

  // Questions or exploratory inquiries are NOT explicit actions
  const isQuestion =
    lower.endsWith('?') ||
    ((lower.startsWith('can you help') || lower.startsWith('could you help') || lower.startsWith('help me')) &&
      !lower.includes('set up') &&
      !lower.includes('setup')) ||
    lower.startsWith('how do i') ||
    lower.startsWith('how to') ||
    lower.startsWith('how are') ||
    lower.startsWith('what are') ||
    lower.startsWith('what is') ||
    lower.startsWith('tell me about') ||
    lower.startsWith('brainstorm') ||
    lower.startsWith('review') ||
    lower.startsWith('check') ||
    lower.includes('help me plan') ||
    lower.includes('help me brainstorm') ||
    lower.includes('ideas for') ||
    lower.includes('should we')

  if (isQuestion) {
    return { isAction: false }
  }

  // 0. Setup school suite wizard
  if (
    lower.includes('set up my school') ||
    lower.includes('setup my school') ||
    lower.includes('set up our school') ||
    lower.includes('setup our school') ||
    lower.includes('set up the school') ||
    lower.includes('setup the school') ||
    lower.includes('setup school') ||
    lower.includes('set up school') ||
    lower.includes('launch school setup') ||
    lower.includes('launch my school') ||
    lower.includes('launch our school') ||
    lower.includes('school setup wizard') ||
    /(starting|launching|opening)\s+(a\s+|an\s+)?([a-z0-9\s-]+)?microschool/i.test(lower) ||
    /(configure|initialize)\s+(my\s+|our\s+)?(school|microschool)/i.test(lower)
  ) {
    return { isAction: true, actionType: 'setup_school_suite' }
  }

  // 1. Explicit scheduling command
  if (
    /^(\s*(yes,?\s+)?(please\s+)?(schedule|book|create)\s+(a\s+|an\s+|the\s+)?([a-z0-9\s&–—-]+)\s+(on|for|at)\s+)/i.test(lower) ||
    /^(\s*yes,?\s+schedule\b)/i.test(lower) ||
    /^(\s*(please\s+)?schedule\s+([a-z0-9\s&–—-]+)\s+(studio|session|workshop|class|tutoring))/i.test(lower) ||
    (lower.startsWith('schedule ') && (lower.includes(' at ') || lower.includes(' on ') || lower.includes(' tuesday') || lower.includes(' wednesday') || lower.includes(' monday') || lower.includes(' thursday') || lower.includes(' friday') || lower.includes(' am') || lower.includes(' pm')))
  ) {
    return { isAction: true, actionType: 'schedule_session' }
  }

  // 2. Explicit invoice drafting command
  if (
    !lower.includes('how are we doing') &&
    !lower.includes('check tuition') &&
    !lower.includes('how much') &&
    (
      /^(\s*(yes,?\s+)?(please\s+)?(draft|issue|create|generate|send)\s+(monthly\s+|core\s+)?(tuition|invoice))/i.test(lower) ||
      lower.startsWith('draft tuition') ||
      lower.startsWith('draft monthly tuition') ||
      lower.startsWith('draft invoices') ||
      lower.startsWith('issue invoices')
    )
  ) {
    return { isAction: true, actionType: 'draft_invoices' }
  }

  // 3. Explicit student enrollment command
  if (
    !lower.startsWith('how to') &&
    !lower.startsWith('can you help') &&
    (
      /^(\s*(yes,?\s+)?(please\s+)?(quick\s+)?enroll\s+)/i.test(lower) ||
      lower.startsWith('enroll student') ||
      lower.startsWith('quick enroll')
    )
  ) {
    return { isAction: true, actionType: 'quick_enroll' }
  }

  // 4. Starter curriculum setup
  if (
    lower.startsWith('set up starter curriculum') ||
    lower.startsWith('setup starter curriculum') ||
    lower.startsWith('create starter curriculum') ||
    lower === 'set up curriculum' ||
    lower === 'setup curriculum'
  ) {
    return { isAction: true, actionType: 'setup_curriculum' }
  }

  // 5. Draft form template
  if (
    (lower.startsWith('draft form') || lower.startsWith('create form') || lower.startsWith('publish form')) &&
    (lower.includes('waiver') || lower.includes('emergency') || lower.includes('medical') || lower.includes('media') || lower.includes('voucher') || lower.includes('consent'))
  ) {
    return { isAction: true, actionType: 'draft_form_template' }
  }

  // 6. Summarize staff payroll hours
  if (
    lower.startsWith('summarize') &&
    (lower.includes('payroll') || lower.includes('staff hour') || lower.includes('teaching hour'))
  ) {
    return { isAction: true, actionType: 'summarize_payroll_hours' }
  }

  return { isAction: false }
}

/**
 * Extracts custom parameters from a user's explicit scheduling command.
 */
export function extractScheduleParameters(
  message: string,
  context: CopilotSchoolContext,
): {
  title: string
  classId?: string
  className?: string
  startsAt: string
  durationMinutes: number
  meetingUrl?: string
  notes?: string
} {
  const lower = message.toLowerCase()

  // 1. Extract class/cohort from active classes
  let matchedClass = context.activeClasses.find((c) =>
    lower.includes(c.name.toLowerCase()),
  )
  if (!matchedClass) {
    matchedClass = context.activeClasses.find((c) => {
      const words = c.name.toLowerCase().split(/\s+/)
      return words.some((w) => w.length > 3 && lower.includes(w))
    })
  }

  // 2. Extract Title
  let title = 'Inquiry & Project Studio'
  const titleMatch = message.match(
    /(?:schedule|book|create)\s+(?:a\s+|an\s+|the\s+)?(.+?)(?:\s+(?:for|on|at|with)\s+|$)/i,
  )
  if (titleMatch && titleMatch[1]) {
    const rawTitle = titleMatch[1].trim()
    if (
      !/^(that|it|session|class)$/i.test(rawTitle) &&
      rawTitle.length > 2 &&
      rawTitle.length < 80
    ) {
      title = rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1)
    }
  }

  // 3. Extract Time / StartsAt
  let startsAt = new Date(Date.now() + 86400000).toISOString()
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
  const targetDayIdx = days.findIndex((d) => lower.includes(d))

  let hour = 10
  let minute = 0
  const timeMatch = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i)
  if (timeMatch) {
    let h = parseInt(timeMatch[1], 10)
    minute = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0
    const meridian = timeMatch[3].toLowerCase()
    if (meridian === 'pm' && h < 12) h += 12
    if (meridian === 'am' && h === 12) h = 0
    hour = h
  }

  if (targetDayIdx !== -1) {
    const now = new Date()
    const currentDayIdx = now.getDay()
    let diffDays = targetDayIdx - currentDayIdx
    if (diffDays <= 0) diffDays += 7
    const targetDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffDays, hour, minute, 0)
    startsAt = targetDate.toISOString()
  } else if (timeMatch) {
    const now = new Date()
    const targetDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, hour, minute, 0)
    startsAt = targetDate.toISOString()
  }

  // 4. Duration
  let durationMinutes = 60
  const durMatch = lower.match(/\b(\d{2,3})\s*(?:min|minute|minutes)\b/i)
  if (durMatch) {
    durationMinutes = parseInt(durMatch[1], 10)
  } else if (lower.includes('90 min') || lower.includes('1.5 hour')) {
    durationMinutes = 90
  }

  // 5. Meeting Url
  let meetingUrl: string | undefined
  if (lower.includes('meet') || lower.includes('zoom') || lower.includes('remote') || lower.includes('virtual') || lower.includes('online')) {
    meetingUrl = 'https://meet.google.com/new'
  }

  return {
    title,
    classId: matchedClass?.id,
    className: matchedClass?.name,
    startsAt,
    durationMinutes,
    meetingUrl,
  }
}

/**
 * Extracts custom parameters from a user's explicit invoice drafting command.
 */
export function extractInvoiceParameters(
  message: string,
  context: CopilotSchoolContext,
): Parameters<typeof buildDraftInvoicesCard>[0] {
  const lower = message.toLowerCase()

  let voucherProgram: 'none' | 'ma_eec' | 'fl_step_up_pep' | 'fl_fes_ua' | 'custom' = 'none'
  let voucherAmount = 0
  let voucherName = ''

  if (lower.includes('massachusetts') || lower.includes('eec')) {
    voucherProgram = 'ma_eec'
    voucherAmount = 650
    voucherName = 'Massachusetts EEC State Childcare Voucher'
  } else if (lower.includes('step up') || lower.includes('pep')) {
    voucherProgram = 'fl_step_up_pep'
    voucherAmount = 750
    voucherName = 'Florida Step Up / PEP Scholarship'
  } else if (lower.includes('voucher') || lower.includes('scholarship')) {
    voucherProgram = 'custom'
    voucherAmount = 500
    voucherName = 'State Voucher Remittance Credit'
  }

  let discountPercent = 0
  let discountType: 'none' | 'military' | 'sliding_scale' = 'none'
  if (lower.includes('military')) {
    discountType = 'military'
    discountPercent = 10
  } else if (lower.includes('tier 3') || lower.includes('50%')) {
    discountType = 'sliding_scale'
    discountPercent = 50
  } else if (lower.includes('sliding') || lower.includes('tier') || lower.includes('20%')) {
    discountType = 'sliding_scale'
    discountPercent = 20
  }

  let baseTuition = 1000
  const amountMatch = message.match(/\$(\d{3,5})/)
  if (amountMatch) {
    baseTuition = parseInt(amountMatch[1], 10)
  }

  const matchedFamily = context.families.find((f) =>
    lower.includes(f.name.toLowerCase()),
  )

  const monthName = new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' })
  const title = `Monthly Tuition & Care (${monthName})`

  return {
    baseTuition,
    period: 'monthly',
    discountType,
    discountPercent,
    voucherProgram,
    voucherAmount,
    voucherName,
    title,
    familyId: matchedFamily?.id,
  }
}

/**
 * Extracts custom parameters from a user's explicit enrollment command.
 */
export function extractEnrollParameters(
  message: string,
  _context: CopilotSchoolContext,
): {
  firstName: string
  lastName: string
  parentEmail: string
  gradeLevel?: string
  slidingScaleTier?: string
  voucherProgram?: string
  voucherAmount?: number
} {
  const lower = message.toLowerCase()

  let firstName = 'Maya'
  let lastName = 'Lin'

  const nameMatch = message.match(/(?:enroll|register)(?:\s+student)?\s+([A-Z][a-z]+)\s+([A-Z][a-z]+)/i)
  if (nameMatch) {
    firstName = nameMatch[1]
    lastName = nameMatch[2]
  }

  let parentEmail = `parent.${lastName.toLowerCase()}@example.com`
  const emailMatch = message.match(/[\w.-]+@[\w.-]+\.\w+/)
  if (emailMatch) {
    parentEmail = emailMatch[0].toLowerCase()
  }

  let gradeLevel = 'Grade 4 (Elementary Studio)'
  const gradeMatch = message.match(/grade\s*([k0-9]+)/i)
  if (gradeMatch) {
    gradeLevel = `Grade ${gradeMatch[1].toUpperCase()}`
  } else if (lower.includes('kindergarten')) {
    gradeLevel = 'Kindergarten'
  } else if (lower.includes('primary')) {
    gradeLevel = 'Primary Studio (Ages 3–6)'
  }

  let voucherProgram: string | undefined
  let voucherAmount: number | undefined
  if (lower.includes('step up') || lower.includes('pep')) {
    voucherProgram = 'Florida Step Up / PEP Scholarship'
    voucherAmount = 750
  } else if (lower.includes('eec') || lower.includes('massachusetts')) {
    voucherProgram = 'Massachusetts EEC State Childcare Voucher'
    voucherAmount = 650
  } else if (lower.includes('voucher') || lower.includes('scholarship')) {
    voucherProgram = 'State Voucher Remittance Credit'
    voucherAmount = 500
  }

  let slidingScaleTier: string | undefined
  if (lower.includes('tier 2') || lower.includes('20%')) {
    slidingScaleTier = 'Tier 2 Indexed (20% reduction)'
  } else if (lower.includes('tier 3') || lower.includes('50%')) {
    slidingScaleTier = 'Tier 3 (50% reduction)'
  } else if (lower.includes('sliding')) {
    slidingScaleTier = 'Sliding Scale Tier 2'
  }

  return {
    firstName,
    lastName,
    parentEmail,
    gradeLevel,
    slidingScaleTier,
    voucherProgram,
    voucherAmount,
  }
}

/**
 * Extracts parameters for conversational microschool setup wizard.
 */
export function extractSetupSchoolSuiteParameters(
  message: string,
  context: CopilotSchoolContext,
): SetupSchoolSuiteParams {
  const lower = message.toLowerCase()

  // 1. Philosophy
  let philosophy = 'Inquiry & Project-Based'
  if (/montessori/i.test(lower)) {
    philosophy = 'Montessori'
  } else if (/stem|project-based|pbl|maker/i.test(lower)) {
    philosophy = 'STEM & Project-Based'
  } else if (/forest|outdoor|nature/i.test(lower)) {
    philosophy = 'Outdoor & Forest'
  } else if (/classical/i.test(lower)) {
    philosophy = 'Classical'
  } else if (/reggio/i.test(lower)) {
    philosophy = 'Reggio Emilia'
  } else if (/waldorf/i.test(lower)) {
    philosophy = 'Waldorf Inspired'
  }

  // 2. School Name
  let schoolName = context.schoolName || 'Oak Creek Microschool'
  const nameMatch =
    message.match(/(?:named|called|name is)\s+["']?([^"',.\n]+?)["']?(?:\s+(?:with|for|and|in)\b|[.,\n]|$)/i) ||
    message.match(/(?:starting|launching|opening|set up)\s+["']?([A-Z][A-Za-z0-9\s&'-]+?\s+(?:Microschool|School|Academy|Studio|Learning Pod|Lab))["']?/i)
  if (nameMatch && nameMatch[1]) {
    const candidate = nameMatch[1].trim()
    if (candidate.length > 2 && candidate.length < 80) {
      schoolName = candidate
    }
  }

  // 3. Tuition
  let monthlyTuition: number | undefined
  const tuitionMatch = message.match(/\$(\d{3,5})(?:\s*\/\s*mo|\s*per\s*month|\s*monthly)?/i)
  if (tuitionMatch) {
    monthlyTuition = parseInt(tuitionMatch[1], 10)
  }

  // 4. Lead Teacher
  let leadTeacherName: string | undefined
  let leadTeacherEmail: string | undefined
  const emailMatch = message.match(/[\w.-]+@[\w.-]+\.\w+/)
  if (emailMatch) {
    leadTeacherEmail = emailMatch[0].toLowerCase()
  }

  const teacherMatch =
    message.match(/(?:lead\s+teacher|lead\s+guide|teacher|guide)\s+(?:named\s+|is\s+|called\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i) ||
    message.match(/invite\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+as\s+(?:lead\s+guide|lead\s+teacher|teacher|guide)/i)
  if (teacherMatch && teacherMatch[1]) {
    leadTeacherName = teacherMatch[1].trim()
  }

  // 5. Cohorts
  const countMatch = message.match(/(\d+)\s+(?:cohorts|classes|studios|pods|groups)/i)
  const cohortCount = countMatch ? parseInt(countMatch[1], 10) : undefined

  let cohorts: Array<{ name: string; ageRange?: string }> = []
  if (/montessori/i.test(philosophy)) {
    cohorts = [
      { name: 'Primary Studio', ageRange: 'Ages 3–6' },
      { name: 'Elementary Studio', ageRange: 'Ages 6–12' },
    ]
  } else if (/stem|project/i.test(philosophy)) {
    cohorts = [
      { name: 'Maker Studio', ageRange: 'Grades 1–4' },
      { name: 'Innovation Lab', ageRange: 'Grades 5–8' },
    ]
  } else if (/forest|outdoor/i.test(philosophy)) {
    cohorts = [
      { name: 'Sapling Studio', ageRange: 'Ages 4–7' },
      { name: 'Explorer Pod', ageRange: 'Ages 8–12' },
    ]
  } else if (/classical/i.test(philosophy)) {
    cohorts = [
      { name: 'Grammar Studio', ageRange: 'Grades 1–4' },
      { name: 'Logic Cohort', ageRange: 'Grades 5–8' },
    ]
  } else {
    cohorts = [
      { name: 'Primary Studio', ageRange: 'Ages 3–6' },
      { name: 'Elementary Studio', ageRange: 'Ages 6–11' },
    ]
  }

  if (cohortCount === 1) {
    cohorts = [cohorts[0]]
  } else if (cohortCount && cohortCount >= 3) {
    cohorts = [
      ...cohorts,
      { name: 'Middle Studio / Quest Cohort', ageRange: 'Grades 6–9' },
    ]
  }

  const curriculumTrack = `${philosophy} Core Framework`

  return {
    schoolName,
    philosophy,
    cohorts,
    leadTeacherName,
    leadTeacherEmail,
    monthlyTuition,
    curriculumTrack,
  }
}

