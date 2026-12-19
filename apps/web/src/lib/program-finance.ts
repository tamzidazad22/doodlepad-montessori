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
  proofFileName?: string | null
  proofFileUrl?: string | null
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

export interface DepositOffsetResult {
  termTuition: number
  weeklyTuition: number
  totalWeeks: number
  depositAmount: number
  depositPaid: boolean
  depositCredit: number
  creditedWeeks: number
  remainingWeeks: number
  remainingTermBalance: number
  statementLineItem: string
}

export function calculateDepositTermOffset(params: {
  termTuition: number
  weeklyTuition?: number
  totalWeeks?: number
  depositAmount: number
  depositPaid: boolean
}): DepositOffsetResult {
  const termTuition = money(params.termTuition)
  const depositAmount = money(params.depositAmount)
  const depositPaid = Boolean(params.depositPaid)
  const totalWeeks = params.totalWeeks || 37
  const weeklyTuition =
    params.weeklyTuition !== undefined
      ? money(params.weeklyTuition)
      : totalWeeks > 0
        ? money(termTuition / totalWeeks)
        : 127

  const depositCredit = depositPaid ? money(depositAmount) : 0
  const creditedWeeks =
    depositPaid && weeklyTuition
      ? Math.round(depositCredit / weeklyTuition)
      : depositPaid
        ? 1
        : 0
  const remainingWeeks = Math.max(0, (params.totalWeeks || 37) - creditedWeeks)
  const remainingTermBalance = money(termTuition - depositCredit)
  const statementLineItem = depositPaid
    ? `Registration Deposit Offset: -$${depositCredit.toFixed(2)} (1 Week Prepaid)`
    : 'Deposit Pending'

  return {
    termTuition,
    weeklyTuition,
    totalWeeks,
    depositAmount,
    depositPaid,
    depositCredit,
    creditedWeeks,
    remainingWeeks,
    remainingTermBalance,
    statementLineItem,
  }
}

export function calculateProgramFinance(
  record: ProgramFinanceRecord,
  hourlyRate: number,
) {
  const allTiers = [...EXTENDED_AID_TIERS, ...AID_TIERS]
  const aidRate = allTiers.find((tier) => tier.value === record.aidTier)?.rate ?? 0
  const aidAmount = money(record.tuition * aidRate)
  const depositOffset = calculateDepositTermOffset({
    termTuition: record.tuition,
    depositAmount: record.depositAmount,
    depositPaid: record.depositStatus === 'paid',
  })
  const depositCredit = depositOffset.depositCredit
  const volunteerHours = money(
    record.workTradeEntries.reduce((sum, entry) => sum + Math.max(0, entry.hours), 0),
  )
  const workTradeCredit = money(volunteerHours * Math.max(0, hourlyRate))
  const balanceDue = money(record.tuition - aidAmount - depositCredit - workTradeCredit)

  return {
    aidRate,
    aidAmount,
    depositCredit,
    depositOffset,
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
      proofFileName: w.proofFileName || 'None',
    })),
  )

  if (allWorkTradeEntries.length > 0) {
    rows.push(
      `""`,
      `"--- VOLUNTEER WORK-TRADE AUDIT LOG ---"`,
      `"Learner Name","Household Name","Date","Work Description","Hours","Credit Value","Proof Attachment"`,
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
          `"${entry.proofFileName.replace(/"/g, '""')}"`,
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

export function matchGivingGardensProgramId(
  programs: Array<{ id: string; name: string }>,
  targetName: string,
): string {
  const targetLower = targetName.toLowerCase().trim()
  const found = programs.find((p) => {
    const pName = p.name.toLowerCase().trim()
    return pName === targetLower || pName.includes(targetLower) || targetLower.includes(pName)
  })
  if (found) return found.id

  if (targetLower.includes('farm') || targetLower.includes('forest')) {
    const match = programs.find((p) => /farm|forest/i.test(p.name))
    if (match) return match.id
    return 'farm-and-forest'
  }
  if (targetLower.includes('little') || (targetLower.includes('willow') && !targetLower.includes('wild'))) {
    const match = programs.find((p) => /little/i.test(p.name))
    if (match) return match.id
    return 'little-willows'
  }
  if (targetLower.includes('wild')) {
    const match = programs.find((p) => /wild/i.test(p.name))
    if (match) return match.id
    return 'wild-willow'
  }
  if (targetLower.includes('camp')) {
    const match = programs.find((p) => /camp/i.test(p.name))
    if (match) return match.id
    return 'summer-camps'
  }

  return targetName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

export function getGivingGardensSeedRecords(
  programs: Array<{ id: string; name: string }>,
): ProgramFinanceRecord[] {
  const farmForestId = matchGivingGardensProgramId(programs, 'Farm & Forest')
  const littleWillowsId = matchGivingGardensProgramId(programs, 'Little Willows')
  const wildWillowId = matchGivingGardensProgramId(programs, 'Wild Willow')
  const summerCampId = matchGivingGardensProgramId(programs, 'Summer Camps')

  return [
    {
      id: 'gg-rec-owen-brandt',
      learnerName: 'Owen Brandt',
      householdName: 'Brandt Family',
      programId: farmForestId,
      tuition: 850,
      depositAmount: 14,
      depositStatus: 'paid',
      paymentLink: '',
      aidTier: 'none',
      workTradeEntries: [],
    },
    {
      id: 'gg-rec-lila-brandt',
      learnerName: 'Lila Brandt',
      householdName: 'Brandt Family',
      programId: littleWillowsId,
      tuition: 650,
      depositAmount: 14,
      depositStatus: 'paid',
      paymentLink: '',
      aidTier: 'sibling_discount',
      workTradeEntries: [],
    },
    {
      id: 'gg-rec-jaylen-hollis',
      learnerName: 'Jaylen Hollis',
      householdName: 'Hollis Family',
      programId: farmForestId,
      tuition: 850,
      depositAmount: 14,
      depositStatus: 'pending',
      paymentLink: '',
      aidTier: 'none',
      workTradeEntries: [],
    },
    {
      id: 'gg-rec-nora-kowalski',
      learnerName: 'Nora Kowalski',
      householdName: 'Kowalski Family',
      programId: farmForestId,
      tuition: 850,
      depositAmount: 14,
      depositStatus: 'paid',
      paymentLink: '',
      aidTier: 'half_aid', // 50% DEKKO Foundation Grant
      workTradeEntries: [],
    },
    {
      id: 'gg-rec-henry-kowalski',
      learnerName: 'Henry Kowalski',
      householdName: 'Kowalski Family',
      programId: farmForestId,
      tuition: 850,
      depositAmount: 14,
      depositStatus: 'paid',
      paymentLink: '',
      aidTier: 'half_aid', // 50% DEKKO Foundation Grant
      workTradeEntries: [],
    },
    {
      id: 'gg-rec-violet-fischer',
      learnerName: 'Violet Fischer',
      householdName: 'Fischer Family',
      programId: wildWillowId,
      tuition: 750,
      depositAmount: 14,
      depositStatus: 'paid',
      paymentLink: '',
      aidTier: 'none',
      workTradeEntries: [
        {
          id: 'work-fischer-hoop-house',
          date: '2026-12-12',
          description: 'Greenhouse prep & hoop house repair',
          hours: 25,
        },
      ],
    },
    {
      id: 'gg-rec-summer-camp-2026',
      learnerName: 'Summer Nature Camp 2026 Deposit',
      householdName: 'Giving Gardens Summer Camp',
      programId: summerCampId,
      tuition: 150,
      depositAmount: 150,
      depositStatus: 'paid',
      paymentLink: '',
      aidTier: 'none',
      workTradeEntries: [],
    },
  ]
}

export interface CampusParentInvoice {
  id: string
  school_id: string | null
  family_id?: string | null
  title: string
  description: string | null
  amount: number
  currency: string | null
  due_date: string | null
  period_start?: string | null
  period_end?: string | null
  credit_applied_amount?: number | null
  status: 'sent' | 'paid' | 'void' | 'draft'
  paid_at: string | null
  offline_paid_amount?: number | null
  payment_method?: string | null
  receipt_url?: string | null
  students?: { first_name: string; last_name: string } | null
  line_items?: Array<{
    id: string
    description: string
    amount: number
    kind: 'tuition' | 'discount' | 'scholarship' | 'fee' | 'proration'
  }> | null
}

export function createParentInvoicesFromCampusFinance(
  records: ProgramFinanceRecord[],
  programs: Array<{ id: string; name: string }>,
  schoolId: string,
  options?: {
    parentEmail?: string | null
    children?: Array<{ first_name: string; last_name: string }>
  },
): CampusParentInvoice[] {
  const progMap = new Map(programs.map((p) => [p.id, p.name]))

  // If specific children were passed, check if any match records
  let filteredRecords = records
  if (options?.children && options.children.length > 0) {
    const childMatches = records.filter((r) =>
      options.children!.some(
        (c) =>
          r.learnerName.toLowerCase().includes(c.first_name.toLowerCase()) &&
          r.learnerName.toLowerCase().includes(c.last_name.toLowerCase()),
      ),
    )
    if (childMatches.length > 0) {
      filteredRecords = childMatches
    }
  }

  return filteredRecords.map((record) => {
    const programName = progMap.get(record.programId) || 'Giving Gardens Nature Program'
    const detail = calculateProgramFinance(record, 10)
    const nameParts = record.learnerName.split(' ')
    const firstName = nameParts[0] || record.learnerName
    const lastName = nameParts.slice(1).join(' ') || ''

    const line_items: Array<{
      id: string
      description: string
      amount: number
      kind: 'tuition' | 'discount' | 'scholarship' | 'fee' | 'proration'
    }> = [
      {
        id: `${record.id}-tuition`,
        description: `${programName} Base Tuition`,
        amount: record.tuition,
        kind: 'tuition',
      },
    ]

    if (detail.aidAmount > 0) {
      let aidLabel = 'DEKKO Foundation Aid Grant'
      if (record.aidTier === 'sibling_discount') {
        aidLabel = 'Sibling Discount (10%)'
      } else if (record.aidTier === 'half_aid' || record.aidTier === 'half') {
        aidLabel = 'DEKKO 50% Foundation Grant'
      } else if (record.aidTier === 'full') {
        aidLabel = 'DEKKO 100% Full Foundation Award'
      } else if (record.aidTier === 'quarter') {
        aidLabel = 'Choice Voucher Co-Pay Subsidy (25%)'
      }

      line_items.push({
        id: `${record.id}-aid`,
        description: aidLabel,
        amount: -detail.aidAmount,
        kind: 'scholarship',
      })
    }

    if (record.depositStatus === 'paid' && detail.depositCredit > 0) {
      line_items.push({
        id: `${record.id}-deposit`,
        description: `Seat Deposit Paid Credit ($${record.depositAmount})`,
        amount: -detail.depositCredit,
        kind: 'discount',
      })
    }

    if (detail.workTradeCredit > 0) {
      line_items.push({
        id: `${record.id}-worktrade`,
        description: `Volunteer Work-Trade Credit (${detail.volunteerHours} hrs @ $10/hr)`,
        amount: -detail.workTradeCredit,
        kind: 'discount',
      })
    }

    const isFullyPaid = detail.balanceDue <= 0
    return {
      id: `campus-inv-${record.id}`,
      school_id: schoolId,
      family_id: null,
      title: `${programName} Tuition · ${record.learnerName}`,
      description: `${programName} · Seat Deposit: ${
        record.depositStatus === 'paid' ? 'Paid ($14.00)' : 'Pending ($14.00)'
      }${
        detail.aidAmount > 0
          ? ` · ${
              record.aidTier === 'sibling_discount'
                ? 'Sibling Discount (10%)'
                : 'DEKKO 50% Foundation Grant'
            }`
          : ''
      }${detail.workTradeCredit > 0 ? ` · Work-Trade Credit (${detail.volunteerHours}h)` : ''}`,
      amount: record.tuition,
      currency: 'USD',
      due_date: '2026-12-20',
      period_start: '2026-12-01',
      period_end: '2026-12-31',
      credit_applied_amount: detail.aidAmount + detail.depositCredit + detail.workTradeCredit,
      status: isFullyPaid ? 'paid' : 'sent',
      paid_at: isFullyPaid ? '2026-12-01T12:00:00Z' : null,
      offline_paid_amount: detail.depositCredit,
      payment_method: record.depositStatus === 'paid' ? 'stripe' : null,
      receipt_url: null,
      students: {
        first_name: firstName,
        last_name: lastName,
      },
      line_items,
    }
  })
}

// GG-103: Recurring Weekly Invoicing Engine Re-exports
export {
  generateWeeklyRecurringInvoices,
  generateWildWillowPreKInvoices,
  WILD_WILLOW_PREK_DEFAULTS,
  type WeeklyProgramConfig,
  type StudentWeeklyEnrollment,
  type WeeklyRecurringInvoiceDraft,
  type WeeklyInvoicingSchedule,
} from './weekly-invoicing.ts'

// GG-104: Sibling Discount Engine Re-exports
export {
  SIBLING_DISCOUNT_TIERS,
  DEFAULT_SIBLING_TIER_PERCENTAGES,
  getSiblingDiscountRate,
  calculateChildSiblingDiscount,
  calculateFamilyCheckoutStatement,
  sortChildrenByBirthOrder,
  type SiblingChildInput,
  type ChildSiblingDiscountResult,
  type FamilyCheckoutStatement,
  type ConsolidatedFamilyInvoice,
} from './sibling-discount-engine.ts'


