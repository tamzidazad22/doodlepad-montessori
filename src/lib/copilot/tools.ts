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
): string {
  const lower = userMessage.toLowerCase().trim()

  // 1. Greetings
  if (/^(hi|hello|hey|good\s+(morning|afternoon|evening)|howdy|sup)\b/i.test(lower) || lower === 'who are you') {
    return 'Hello! I am your Operator Copilot. I can help you draft tuition with sliding scale discounts or state vouchers, schedule learning sessions, enroll students, check school readiness, or pull staff hours. What would you like to work on?'
  }

  // 2. Explanations of active action card or follow-up
  if (/(what is that|what is this|what does this do|what does that do|explain|tell me more|can you explain|what does that mean)/i.test(lower)) {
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
      if (lastActionCard.type === 'summarize_payroll_hours' || lastActionCard.id === 'summarize_payroll_hours') {
        return `That is a summary of your staff teaching hours and estimated gross pay for the week. You can click Open Payroll Export to download the CSV for Gusto or ADP.`
      }
      return `That card is for ${lastActionCard.title || 'your school action'}: ${lastActionCard.summary || ''} You can review the details and click "${lastActionCard.confirmLabel || 'Confirm'}" to proceed.`
    }
    return 'I do not see an active action card right now. Tell me what you would like to do, such as drafting tuition, scheduling a class session, or enrolling a student, and I will prepare a card for you.'
  }

  // 3. Modifying parameters / time
  if (/(change the time|change time|different time|change date|reschedule|update time)/i.test(lower)) {
    return 'To change the time or details, tell me the exact session and time you prefer (for example, "Schedule Math session for tomorrow at 2:00 PM"), and I will generate an updated card for you.'
  }

  // 4. Invoices / billing questions
  if (/(how many unpaid invoices|unpaid invoices|how much is owed|who owes money|unpaid balance|outstanding balance)/i.test(lower)) {
    if (context.unpaidInvoicesCount === 0) {
      return 'You currently have zero unpaid invoices; all family accounts are up to date.'
    }
    return `You currently have ${context.unpaidInvoicesCount} unpaid invoice(s) totaling $${context.unpaidTotal.toFixed(2)}. Would you like me to draft monthly tuition or review family balances in Billing?`
  }

  // 5. Classes / cohorts questions
  if (/(how many classes|what classes|active cohorts|list classes)/i.test(lower)) {
    if (context.activeClasses.length > 0) {
      return `You have ${context.activeClasses.length} active class cohort(s): ${context.activeClasses.map((c) => c.name).join(', ')}. Let me know if you would like to schedule a session for any of them.`
    }
    return 'You do not have any active class cohorts configured yet. You can create your first cohort in Classes.'
  }

  // 6. Families / student count questions
  if (/(how many students|how many families|who is enrolled|enrolled families)/i.test(lower)) {
    return `You currently have ${context.families.length} enrolled family/families in ${context.schoolName}. You can manage student records in Families or tell me to enroll a new student anytime.`
  }

  // 7. General conversational overview
  return `Here is a quick overview of ${context.schoolName}: you have ${context.activeClasses.length} active class cohort(s), ${context.families.length} enrolled family/families, and ${context.unpaidInvoicesCount} unpaid invoice(s) totaling $${context.unpaidTotal.toFixed(2)}. What would you like to work on?`
}
