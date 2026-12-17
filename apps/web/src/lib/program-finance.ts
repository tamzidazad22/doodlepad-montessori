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
