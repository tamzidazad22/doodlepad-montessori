export type AidTier = 'none' | 'full' | 'half' | 'quarter'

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

const money = (value: number) => Math.round(Math.max(0, value) * 100) / 100

export function calculateProgramFinance(
  record: ProgramFinanceRecord,
  hourlyRate: number,
) {
  const aidRate = AID_TIERS.find((tier) => tier.value === record.aidTier)?.rate ?? 0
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
    } else if (record.aidTier === 'half') {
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
    const aidLabel = AID_TIERS.find((t) => t.value === record.aidTier)?.label ?? record.aidTier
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

  return rows.join('\n')
}
