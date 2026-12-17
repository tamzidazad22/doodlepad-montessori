export type AidTier =
  | 'none'
  | 'full'
  | 'half'
  | 'quarter'
  | 'half_aid'
  | 'sibling_discount'

export interface WorkTradeEntry {
  id: string
  date: string
  description: string
  hours: number
}

export interface ProgramFinanceRecord {
  id: string
  learnerName: string
  householdName: string
  programId: string
  tuition: number
  depositAmount: number
  depositStatus: 'pending' | 'paid'
  paymentLink: string
  aidTier: AidTier
  workTradeEntries: WorkTradeEntry[]
}

export const AID_TIERS: ReadonlyArray<{
  value: AidTier
  label: string
  description: string
  rate: number
}> = [
  {
    value: 'none',
    label: 'No financial aid',
    description: 'Standard tuition balance',
    rate: 0,
  },
  {
    value: 'full',
    label: 'DEKKO full tuition',
    description: '100% tuition award',
    rate: 1,
  },
  {
    value: 'half',
    label: 'DEKKO partial tuition',
    description: '50% tuition award',
    rate: 0.5,
  },
  {
    value: 'quarter',
    label: 'Choice Voucher co-pay',
    description: '25% tuition subsidy',
    rate: 0.25,
  },
]

export const EXTENDED_AID_TIERS: ReadonlyArray<{
  value: AidTier
  label: string
  description: string
  rate: number
}> = [
  ...AID_TIERS,
  {
    value: 'half_aid',
    label: 'DEKKO 50% Foundation Grant',
    description: '50% tuition award',
    rate: 0.5,
  },
  {
    value: 'sibling_discount',
    label: 'Sibling discount (10%)',
    description: '10% multi-child deduction',
    rate: 0.1,
  },
]

const money = (value: number) => Math.round(Math.max(0, value) * 100) / 100

export function calculateProgramFinance(
  record: ProgramFinanceRecord,
  hourlyRate: number,
) {
  const allTiers = [...EXTENDED_AID_TIERS, ...AID_TIERS]
  const aidRate = allTiers.find((tier) => tier.value === record.aidTier)?.rate ?? 0
  const aidAmount = money(record.tuition * aidRate)
  const depositCredit = record.depositStatus === 'paid' ? money(record.depositAmount) : 0
  const volunteerHours = money(
    record.workTradeEntries.reduce((sum, entry) => sum + Math.max(0, entry.hours), 0),
  )
  const workTradeCredit = money(volunteerHours * Math.max(0, hourlyRate))
  const balanceDue = money(record.tuition - aidAmount - depositCredit - workTradeCredit)

  return {
    aidRate,
    aidAmount,
    depositCredit,
    volunteerHours,
    workTradeCredit,
    balanceDue,
  }
}

export function formatProgramMoney(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(value)
}

export interface GrantCompetencyOutcome {
  id: string
  name: string
  masteryRate: number
  description: string
}

export const GRANT_COMPETENCY_OUTCOMES: ReadonlyArray<GrantCompetencyOutcome> = [
  {
    id: 'sel',
    name: 'SEL Emotional Regulation & Teamwork',
    masteryRate: 92,
    description: 'Demonstrated resilience, nonviolent conflict resolution, and small-group cooperation in nature cohorts.',
  },
  {
    id: 'bushcraft',
    name: 'Bushcraft & Outdoor Risk Assessment',
    masteryRate: 88,
    description: 'Mastery in seasonal shelter building, tool safety, perimeter risk identification, and weather navigation.',
  },
  {
    id: 'agriculture',
    name: 'Regenerative Agriculture & Soil Stewardship',
    masteryRate: 95,
    description: 'Hands-on competence in companion planting, vermicomposting, soil microbiome health, and rotational harvesting.',
  },
]

export interface GrantReportSummary {
  totalLearnersServed: number
  totalAidGranted: number
  dekkoFullAid: number
  dekkoFullCount: number
  dekkoHalfAid: number
  dekkoHalfCount: number
  voucherQuarterAid: number
  voucherQuarterCount: number
  totalVolunteerHours: number
  volunteerCreditValue: number
  competencyOutcomes: ReadonlyArray<GrantCompetencyOutcome>
}

export function calculateGrantReportSummary(
  records: ProgramFinanceRecord[],
  hourlyRate: number = 10,
): GrantReportSummary {
  let totalAidGranted = 0
  let dekkoFullAid = 0
  let dekkoFullCount = 0
  let dekkoHalfAid = 0
  let dekkoHalfCount = 0
  let voucherQuarterAid = 0
  let voucherQuarterCount = 0
  let totalVolunteerHours = 0

  for (const record of records) {
    const detail = calculateProgramFinance(record, hourlyRate)
    totalAidGranted += detail.aidAmount
    if (record.aidTier === 'full') {
      dekkoFullAid += detail.aidAmount
      dekkoFullCount += 1
    } else if (record.aidTier === 'half' || record.aidTier === 'half_aid') {
      dekkoHalfAid += detail.aidAmount
      dekkoHalfCount += 1
    } else if (record.aidTier === 'quarter') {
      voucherQuarterAid += detail.aidAmount
      voucherQuarterCount += 1
    }
    totalVolunteerHours += detail.volunteerHours
  }

  const volunteerCreditValue = money(totalVolunteerHours * Math.max(0, hourlyRate))

  return {
    totalLearnersServed: records.length,
    totalAidGranted: money(totalAidGranted),
    dekkoFullAid: money(dekkoFullAid),
    dekkoFullCount,
    dekkoHalfAid: money(dekkoHalfAid),
    dekkoHalfCount,
    voucherQuarterAid: money(voucherQuarterAid),
    voucherQuarterCount,
    totalVolunteerHours: money(totalVolunteerHours),
    volunteerCreditValue,
    competencyOutcomes: GRANT_COMPETENCY_OUTCOMES,
  }
}

export function generateGrantReportCsv(
  records: ProgramFinanceRecord[],
  options?: {
    schoolName?: string
    hourlyRate?: number
    timestamp?: string
  },
): string {
  const schoolName = options?.schoolName ?? 'Giving Gardens of Indiana'
  const hourlyRate = options?.hourlyRate ?? 10
  const timestamp = options?.timestamp ?? new Date().toISOString()
  const summary = calculateGrantReportSummary(records, hourlyRate)

  const rows: string[] = [
    `"501(c)(3) Grant & Foundation Outcome Report"`,
    `"Organization","${schoolName}"`,
    `"Generated At","${timestamp}"`,
    `"Target Grantors","DEKKO Foundation & Regional Community Grantors"`,
    `""`,
    `"--- AGGREGATE IMPACT METRICS ---"`,
    `"Metric","Count / Value"`,
    `"Total Learners Served across Nature Programs","${summary.totalLearnersServed}"`,
    `"Total Financial Aid & Subsidy Value Granted","${formatProgramMoney(summary.totalAidGranted)}"`,
    `"DEKKO 100% Full Tuition Awards","${summary.dekkoFullCount} learners (${formatProgramMoney(summary.dekkoFullAid)})"`,
    `"DEKKO 50% Partial Tuition Awards","${summary.dekkoHalfCount} learners (${formatProgramMoney(summary.dekkoHalfAid)})"`,
    `"Choice Voucher 25% Subsidies","${summary.voucherQuarterCount} learners (${formatProgramMoney(summary.voucherQuarterAid)})"`,
    `"Total Volunteer Work-Trade Hours Contributed","${summary.totalVolunteerHours} hrs (${formatProgramMoney(summary.volunteerCreditValue)} value at $${hourlyRate}/hr)"`,
    `""`,
    `"--- CORE GRANT COMPETENCY OUTCOMES ---"`,
    `"Competency Domain","Mastery Rate","Description"`,
    ...summary.competencyOutcomes.map(
      (comp) => `"${comp.name}","${comp.masteryRate}%","${comp.description.replace(/"/g, '""')}"`,
    ),
    `""`,
    `"--- LEARNER FINANCIAL AID & TUITION BREAKDOWN ---"`,
    `"Learner Name","Household Name","Program ID","Tuition","Aid Tier","Aid Granted","Deposit Credit","Volunteer Hours","Work-Trade Credit","Balance Due"`,
  ]

  for (const record of records) {
    const detail = calculateProgramFinance(record, hourlyRate)
    const aidLabel =
      EXTENDED_AID_TIERS.find((t) => t.value === record.aidTier)?.label ??
      AID_TIERS.find((t) => t.value === record.aidTier)?.label ??
      record.aidTier
    rows.push(
      [
        `"${record.learnerName.replace(/"/g, '""')}"`,
        `"${record.householdName.replace(/"/g, '""')}"`,
        `"${record.programId}"`,
        formatProgramMoney(record.tuition),
        `"${aidLabel}"`,
        formatProgramMoney(detail.aidAmount),
        formatProgramMoney(detail.depositCredit),
        `${detail.volunteerHours} hrs`,
        formatProgramMoney(detail.workTradeCredit),
        formatProgramMoney(detail.balanceDue),
      ].join(','),
    )
  }

  // Work-trade volunteer audit log section
  const allWorkTradeEntries = records.flatMap((r) =>
    r.workTradeEntries.map((w) => ({
      learnerName: r.learnerName,
      householdName: r.householdName,
      date: w.date,
      description: w.description,
      hours: w.hours,
      value: money(w.hours * hourlyRate),
    })),
  )

  if (allWorkTradeEntries.length > 0) {
    rows.push(
      `""`,
      `"--- VOLUNTEER WORK-TRADE AUDIT LOG ---"`,
      `"Learner Name","Household Name","Date","Work Description","Hours","Credit Value"`,
    )
    for (const entry of allWorkTradeEntries) {
      rows.push(
        [
          `"${entry.learnerName.replace(/"/g, '""')}"`,
          `"${entry.householdName.replace(/"/g, '""')}"`,
          `"${entry.date}"`,
          `"${entry.description.replace(/"/g, '""')}"`,
          `${entry.hours} hrs`,
          formatProgramMoney(entry.value),
        ].join(','),
      )
    }
  }

  return rows.join('\n')
}

export type BillingProgramFilter =
  | 'All Programs'
  | 'Farm & Forest'
  | 'Wild Willow'
  | 'Little Willows'
  | 'Summer Camps'

export const BILLING_PROGRAM_OPTIONS: BillingProgramFilter[] = [
  'All Programs',
  'Farm & Forest',
  'Wild Willow',
  'Little Willows',
  'Summer Camps',
]

export function matchesTuitionPlanProgram(
  plan: { name?: string | null; description?: string | null },
  program: BillingProgramFilter,
): boolean {
  if (program === 'All Programs') return true
  const text = `${plan.name || ''} ${plan.description || ''}`.toLowerCase()
  if (program === 'Farm & Forest') {
    return (
      text.includes('farm') ||
      text.includes('forest') ||
      text.includes('core') ||
      text.includes('full pod') ||
      text.includes('farm & forest') ||
      text.includes('farm and forest')
    )
  }
  if (program === 'Wild Willow') {
    return (
      (text.includes('wild willow') || text.includes('middle') || text.includes('willow')) &&
      !text.includes('little willow')
    )
  }
  if (program === 'Little Willows') {
    return (
      text.includes('little willow') ||
      text.includes('little willows') ||
      text.includes('early') ||
      text.includes('toddler') ||
      text.includes('parent-child')
    )
  }
  if (program === 'Summer Camps') {
    return text.includes('summer') || text.includes('camp') || text.includes('camps')
  }
  return false
}

export function matchesInvoiceProgram(
  invoice: {
    title?: string | null
    description?: string | null
    payment_note?: string | null
    payment_reference?: string | null
    student_id?: string | null
    line_items?: Array<{ description?: string | null; notes?: string | null }> | null
    students?: { first_name?: string | null; last_name?: string | null; grade_level?: string | null } | null
  },
  program: BillingProgramFilter,
  studentProfiles: Array<{ student_id: string; plan?: { name?: string | null; description?: string | null } | null }> = [],
): boolean {
  if (program === 'All Programs') return true

  // 1. Match student program association if present
  if (invoice.student_id) {
    const profile = studentProfiles.find((s) => s.student_id === invoice.student_id)
    if (profile?.plan && matchesTuitionPlanProgram(profile.plan, program)) {
      return true
    }
  }

  // 2. Match invoice description, title, notes, or student grade/program info
  const invoiceText = [
    invoice.title,
    invoice.description,
    invoice.payment_note,
    invoice.payment_reference,
    invoice.students?.grade_level,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  // 3. Match line item descriptions / notes
  const lineItemText = (invoice.line_items || [])
    .map((li) => `${li.description || ''} ${li.notes || ''}`)
    .join(' ')
    .toLowerCase()

  const combined = `${invoiceText} ${lineItemText}`

  if (program === 'Farm & Forest') {
    return (
      combined.includes('farm & forest') ||
      combined.includes('farm and forest') ||
      combined.includes('farm') ||
      combined.includes('forest') ||
      combined.includes('core') ||
      combined.includes('full pod')
    )
  }
  if (program === 'Wild Willow') {
    return (
      (combined.includes('wild willow') || combined.includes('middle') || combined.includes('willow')) &&
      !combined.includes('little willow')
    )
  }
  if (program === 'Little Willows') {
    return (
      combined.includes('little willow') ||
      combined.includes('little willows') ||
      combined.includes('early') ||
      combined.includes('toddler') ||
      combined.includes('parent-child')
    )
  }
  if (program === 'Summer Camps') {
    return (
      combined.includes('summer camp') ||
      combined.includes('summer camps') ||
      combined.includes('summer') ||
      combined.includes('camp') ||
      combined.includes('camps')
    )
  }
  return false
}

export type TimesheetsProgramFilter =
  | 'All Programs'
  | 'Farm & Forest'
  | 'Wild Willow'
  | 'Little Willows'

export const TIMESHEETS_PROGRAM_OPTIONS: TimesheetsProgramFilter[] = [
  'All Programs',
  'Farm & Forest',
  'Wild Willow',
  'Little Willows',
]

export const STAFF_PROGRAM_MAP: Record<string, TimesheetsProgramFilter> = {
  'James Okoye': 'Farm & Forest',
  'Maria Alvarez': 'Wild Willow',
  'Priya Raman': 'Farm & Forest',
}

export function getStaffProgram(staffNameOrEmail: string | null | undefined): TimesheetsProgramFilter | null {
  if (!staffNameOrEmail) return null
  const trimmed = staffNameOrEmail.trim().toLowerCase().replace(/[._-]/g, ' ')
  for (const [name, prog] of Object.entries(STAFF_PROGRAM_MAP)) {
    const cleanName = name.toLowerCase()
    if (trimmed.includes(cleanName)) {
      return prog
    }
    const parts = cleanName.split(/\s+/)
    if (parts.length > 1 && parts.every((p) => trimmed.includes(p))) {
      return prog
    }
  }
  return null
}

