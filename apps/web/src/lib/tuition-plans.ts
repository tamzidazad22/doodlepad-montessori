/**
 * Doodlepad Tuition Plans & State Voucher Reconciliation Engine
 * 
 * Manages multi-tier tuition pricing (5-day full pod, 3-day core, 2-day enrichment),
 * dynamic multi-child sibling discounts, and state education voucher reconciliations
 * (Florida Step Up for Students, Arizona ESA, Utah Fits All, Ohio EdChoice, Massachusetts EEC).
 */

export interface TuitionPlan {
  id: string
  school_id?: string
  name: string
  description?: string | null
  amount: number
  currency: string
  billing_frequency: 'monthly' | 'weekly' | 'quarterly' | 'annual' | 'term'
  schedule_days: number
  is_active: boolean
  created_at?: string
  updated_at?: string
}

export interface ChildTuitionProfile {
  student_id: string
  student_name?: string
  family_id?: string
  family_name?: string
  tuition_plan_id?: string | null
  plan?: TuitionPlan | null
  state_voucher_program?: string
  state_voucher_id?: string | null
  state_voucher_amount?: number
  sibling_discount_pct?: number
  custom_amount?: number | null
  date_of_birth?: string | null
  birth_order?: number
  status?: string
}

export interface TuitionBreakdownResult {
  gross_amount: number
  sibling_discount_pct: number
  sibling_discount_amount: number
  subtotal_after_discount: number
  state_voucher_amount: number
  voucher_covered_amount: number
  parent_copay: number
  breakdown_text: string
}

export interface VoucherReconciliationRow {
  student_id: string
  student_name: string
  family_name?: string
  plan_name: string
  schedule_days: number
  gross_tuition: number
  sibling_discount: number
  net_tuition: number
  voucher_program: string
  voucher_id: string
  voucher_amount: number
  parent_copay: number
  status: 'claimed' | 'pending' | 'reconciled' | 'none'
  currency?: string
}

export interface VoucherProgramOption {
  value: string
  label: string
  state: string
  description: string
}

export const STATE_VOUCHER_PROGRAMS: VoucherProgramOption[] = [
  {
    value: 'none',
    label: 'No Voucher (Private Pay)',
    state: 'None',
    description: 'Direct family private-pay billing with no state voucher deduction.',
  },
  {
    value: 'fl_step_up_pep',
    label: 'Florida Step Up for Students (PEP)',
    state: 'FL',
    description: 'Personalized Education Program scholarship for Florida students.',
  },
  {
    value: 'fl_fes_ua',
    label: 'Florida FES-UA (Unique Abilities)',
    state: 'FL',
    description: 'Family Empowerment Scholarship for Students with Unique Abilities.',
  },
  {
    value: 'az_esa',
    label: 'Arizona ESA (Empowerment Scholarship Account)',
    state: 'AZ',
    description: 'Universal Arizona Empowerment Scholarship Account voucher.',
  },
  {
    value: 'ut_fits_all',
    label: 'Utah Fits All Scholarship',
    state: 'UT',
    description: 'Utah state education savings account voucher program.',
  },
  {
    value: 'oh_edchoice',
    label: 'Ohio EdChoice Scholarship',
    state: 'OH',
    description: 'Ohio Educational Choice scholarship voucher program.',
  },
  {
    value: 'ma_eec',
    label: 'Massachusetts EEC Childcare Subsidy',
    state: 'MA',
    description: 'Massachusetts Department of Early Education and Care state subsidy.',
  },
  {
    value: 'custom',
    label: 'Other State / Private Voucher',
    state: 'Other',
    description: 'Custom state voucher or third-party scholarship account.',
  },
]

export const STARTER_TUITION_PLANS: TuitionPlan[] = [
  {
    id: 'plan-starter-full-5day',
    name: 'Full Pod (5-Day)',
    description: 'Full week attendance (Monday through Friday, 8:30 AM - 3:00 PM)',
    amount: 1250.0,
    currency: 'USD',
    billing_frequency: 'monthly',
    schedule_days: 5,
    is_active: true,
  },
  {
    id: 'plan-starter-core-3day',
    name: 'Core Pod (3-Day)',
    description: 'Core academics attendance (Tuesday, Wednesday, Thursday)',
    amount: 850.0,
    currency: 'USD',
    billing_frequency: 'monthly',
    schedule_days: 3,
    is_active: true,
  },
  {
    id: 'plan-starter-enrichment-2day',
    name: 'Enrichment (2-Day)',
    description: 'Enrichment & project-based learning (Monday and Friday)',
    amount: 600.0,
    currency: 'USD',
    billing_frequency: 'monthly',
    schedule_days: 2,
    is_active: true,
  },
]

export const GIVING_GARDENS_TUITION_PLANS: TuitionPlan[] = [
  {
    id: 'plan-gg-wild-willow-prek',
    name: 'Wild Willow Pre-K (M/W/F)',
    description: 'Ages 3-6, Monday/Wednesday/Friday 9:00 AM – 12:00 PM, 9 hrs/wk, 37-week term',
    amount: 127.00,
    currency: 'USD',
    billing_frequency: 'weekly',
    schedule_days: 3,
    is_active: true,
  },
]

const roundCents = (val: number): number => Math.round(Number(val || 0) * 100) / 100

/**
 * Calculates tuition breakdown for an individual child:
 * Gross Amount -> Sibling Discount Deduction -> State Voucher Deduction -> Parent Co-Pay Balance.
 */
export function calculateTuitionBreakdown(params: {
  grossAmount: number
  siblingDiscountPct?: number
  stateVoucherAmount?: number
}): TuitionBreakdownResult {
  const gross = Math.max(0, roundCents(params.grossAmount))
  const discountPct = Math.max(0, Math.min(100, Number(params.siblingDiscountPct || 0)))
  const discountAmount = roundCents(gross * (discountPct / 100))
  const subtotal = Math.max(0, roundCents(gross - discountAmount))
  const voucherAmount = Math.max(0, roundCents(params.stateVoucherAmount || 0))
  const voucherCovered = Math.min(subtotal, voucherAmount)
  const parentCopay = Math.max(0, roundCents(subtotal - voucherAmount))

  const lines = [
    `Gross Plan Tuition: $${gross.toFixed(2)}`,
    discountPct > 0
      ? `Sibling Discount (${discountPct}%): -$${discountAmount.toFixed(2)} (Subtotal: $${subtotal.toFixed(2)})`
      : null,
    voucherAmount > 0
      ? `State Voucher Deduction: -$${voucherAmount.toFixed(2)} (Covered: $${voucherCovered.toFixed(2)})`
      : null,
    `Parent Out-of-Pocket Co-Pay: $${parentCopay.toFixed(2)}`,
  ].filter(Boolean)

  return {
    gross_amount: gross,
    sibling_discount_pct: discountPct,
    sibling_discount_amount: discountAmount,
    subtotal_after_discount: subtotal,
    state_voucher_amount: voucherAmount,
    voucher_covered_amount: voucherCovered,
    parent_copay: parentCopay,
    breakdown_text: lines.join(' | '),
  }
}

/**
 * Dynamic sibling discount tiers by birth order:
 * 1st child (oldest): 0% discount (pays 100%)
 * 2nd child: 10% discount
 * 3rd child and subsequent: 15% discount
 */
export const DEFAULT_SIBLING_DISCOUNT_TIERS = [0, 10, 15]

export {
  calculateFamilyCheckoutStatement,
  getSiblingDiscountRate,
  SIBLING_DISCOUNT_TIERS,
} from './sibling-discount-engine.ts'

/**
 * Calculates tuition breakdown for all children in a family batch,
 * applying dynamic sibling discounts based on birth order (oldest to youngest).
 */
export function calculateFamilyTuitionBatch(
  children: ChildTuitionProfile[],
  options?: { defaultSiblingTiers?: number[] },
): {
  items: Array<{ child: ChildTuitionProfile; breakdown: TuitionBreakdownResult }>
  totalGross: number
  totalDiscounts: number
  totalVouchers: number
  totalParentCopay: number
} {
  const tiers = options?.defaultSiblingTiers || DEFAULT_SIBLING_DISCOUNT_TIERS

  // Order children oldest to youngest if DOB is present; otherwise preserve given order
  const sorted = [...children].sort((a, b) => {
    if (a.date_of_birth && b.date_of_birth) {
      return a.date_of_birth.localeCompare(b.date_of_birth)
    }
    if (typeof a.birth_order === 'number' && typeof b.birth_order === 'number') {
      return a.birth_order - b.birth_order
    }
    return 0
  })

  let totalGross = 0
  let totalDiscounts = 0
  let totalVouchers = 0
  let totalParentCopay = 0

  const items = sorted.map((child, index) => {
    const gross =
      child.custom_amount !== null && child.custom_amount !== undefined
        ? Number(child.custom_amount)
        : child.plan?.amount
          ? Number(child.plan.amount)
          : 0

    // Apply explicit discount pct if passed, otherwise use tier by birth order
    const tierDiscount = index < tiers.length ? tiers[index] : tiers[tiers.length - 1]
    const siblingDiscountPct =
      typeof child.sibling_discount_pct === 'number' && child.sibling_discount_pct > 0
        ? child.sibling_discount_pct
        : tierDiscount

    const breakdown = calculateTuitionBreakdown({
      grossAmount: gross,
      siblingDiscountPct,
      stateVoucherAmount: child.state_voucher_amount || 0,
    })

    totalGross = roundCents(totalGross + breakdown.gross_amount)
    totalDiscounts = roundCents(totalDiscounts + breakdown.sibling_discount_amount)
    totalVouchers = roundCents(totalVouchers + breakdown.voucher_covered_amount)
    totalParentCopay = roundCents(totalParentCopay + breakdown.parent_copay)

    return { child: { ...child, sibling_discount_pct: siblingDiscountPct }, breakdown }
  })

  return {
    items,
    totalGross,
    totalDiscounts,
    totalVouchers,
    totalParentCopay,
  }
}

/**
 * Determines voucher claim status badge:
 * - 'claimed': voucher ID / case reference is provided and state allocation is > 0
 * - 'pending': voucher program is selected but case ID is missing or pending assignment
 * - 'reconciled': state allocation covers full tuition or copay settled
 * - 'none': private pay / no voucher
 */
export function determineVoucherClaimStatus(
  voucherProgram?: string | null,
  voucherId?: string | null,
  voucherAmount?: number | null,
): 'claimed' | 'pending' | 'reconciled' | 'none' {
  if (!voucherProgram || voucherProgram === 'none') return 'none'
  const hasAmount = Number(voucherAmount || 0) > 0
  const hasId = Boolean(voucherId && voucherId.trim())

  if (hasId && hasAmount) return 'claimed'
  if (hasAmount && !hasId) return 'pending'
  if (!hasAmount && hasId) return 'pending'
  return 'pending'
}

/**
 * Converts a student tuition profile into a clean reconciliation row.
 */
export function buildVoucherReconciliationRow(
  profile: ChildTuitionProfile,
  plan?: TuitionPlan | null,
): VoucherReconciliationRow {
  const activePlan = plan || profile.plan || null
  const planName = activePlan?.name || 'Unassigned (Ad-hoc)'
  const scheduleDays = activePlan?.schedule_days ?? 5
  const gross =
    profile.custom_amount !== null && profile.custom_amount !== undefined
      ? Number(profile.custom_amount)
      : activePlan?.amount
        ? Number(activePlan.amount)
        : 0

  const breakdown = calculateTuitionBreakdown({
    grossAmount: gross,
    siblingDiscountPct: profile.sibling_discount_pct || 0,
    stateVoucherAmount: profile.state_voucher_amount || 0,
  })

  const program = profile.state_voucher_program || 'none'
  const progOption = STATE_VOUCHER_PROGRAMS.find((p) => p.value === program)
  const voucherProgramLabel = progOption ? progOption.label : program
  const status = determineVoucherClaimStatus(
    program,
    profile.state_voucher_id,
    profile.state_voucher_amount,
  )

  return {
    student_id: profile.student_id,
    student_name: profile.student_name || 'Student',
    family_name: profile.family_name || '',
    plan_name: planName,
    schedule_days: scheduleDays,
    gross_tuition: breakdown.gross_amount,
    sibling_discount: breakdown.sibling_discount_amount,
    net_tuition: breakdown.subtotal_after_discount,
    voucher_program: voucherProgramLabel,
    voucher_id: profile.state_voucher_id || '',
    voucher_amount: breakdown.state_voucher_amount,
    parent_copay: breakdown.parent_copay,
    status,
    currency: activePlan?.currency || 'USD',
  }
}

/**
 * Exports state-compliant voucher claim data to RFC-4180 CSV format.
 */
export function formatVoucherReconciliationCsv(rows: VoucherReconciliationRow[]): string {
  const headers = [
    'Student ID',
    'Student Name',
    'Family Name',
    'Plan Name',
    'Schedule Days',
    'Gross Tuition',
    'Sibling Discount',
    'Net Tuition',
    'Voucher Program',
    'Voucher / Case ID',
    'State Allocation',
    'Parent Co-Pay',
    'Claim Status',
    'Currency',
  ]

  const escapeCsv = (val: unknown): string => {
    if (val === null || val === undefined) return '""'
    const str = String(val).replace(/"/g, '""')
    return `"${str}"`
  }

  const csvRows = rows.map((r) => [
    escapeCsv(r.student_id),
    escapeCsv(r.student_name),
    escapeCsv(r.family_name || ''),
    escapeCsv(r.plan_name),
    escapeCsv(r.schedule_days),
    escapeCsv(r.gross_tuition.toFixed(2)),
    escapeCsv(r.sibling_discount.toFixed(2)),
    escapeCsv(r.net_tuition.toFixed(2)),
    escapeCsv(r.voucher_program),
    escapeCsv(r.voucher_id),
    escapeCsv(r.voucher_amount.toFixed(2)),
    escapeCsv(r.parent_copay.toFixed(2)),
    escapeCsv(r.status),
    escapeCsv(r.currency || 'USD'),
  ])

  return [headers.map(escapeCsv).join(','), ...csvRows.map((r) => r.join(','))].join('\r\n')
}

// ---------------------------------------------------------------------------
// In-Memory Fallback Stores for Offline / Testing / Demo Environments
// ---------------------------------------------------------------------------

let inMemoryPlans: TuitionPlan[] = [...STARTER_TUITION_PLANS]
let inMemoryStudentProfiles: ChildTuitionProfile[] = []

export function getInMemoryTuitionPlans(schoolId?: string): TuitionPlan[] {
  if (schoolId) {
    const schoolPlans = inMemoryPlans.filter((p) => !p.school_id || p.school_id === schoolId)
    return schoolPlans.length > 0 ? schoolPlans : [...STARTER_TUITION_PLANS]
  }
  return inMemoryPlans
}

export function saveInMemoryTuitionPlan(
  planInput: Partial<TuitionPlan> & { name: string; amount: number },
): TuitionPlan {
  const now = new Date().toISOString()
  if (planInput.id) {
    const idx = inMemoryPlans.findIndex((p) => p.id === planInput.id)
    if (idx >= 0) {
      const updated: TuitionPlan = {
        ...inMemoryPlans[idx],
        ...planInput,
        amount: Number(planInput.amount),
        updated_at: now,
      }
      inMemoryPlans[idx] = updated
      return updated
    }
  }

  const newPlan: TuitionPlan = {
    id: planInput.id || `plan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    school_id: planInput.school_id,
    name: planInput.name.trim(),
    description: planInput.description?.trim() || null,
    amount: Number(planInput.amount),
    currency: planInput.currency || 'USD',
    billing_frequency: planInput.billing_frequency || 'monthly',
    schedule_days: planInput.schedule_days ?? 5,
    is_active: planInput.is_active ?? true,
    created_at: now,
    updated_at: now,
  }
  inMemoryPlans.push(newPlan)
  return newPlan
}

export function deleteInMemoryTuitionPlan(id: string): boolean {
  const initialLength = inMemoryPlans.length
  inMemoryPlans = inMemoryPlans.filter((p) => p.id !== id)
  return inMemoryPlans.length < initialLength
}

export function getInMemoryStudentTuitionProfiles(schoolId?: string): ChildTuitionProfile[] {
  return inMemoryStudentProfiles
}

export function updateInMemoryStudentTuition(
  studentId: string,
  updates: Partial<ChildTuitionProfile>,
): ChildTuitionProfile {
  const idx = inMemoryStudentProfiles.findIndex((p) => p.student_id === studentId)
  if (idx >= 0) {
    inMemoryStudentProfiles[idx] = {
      ...inMemoryStudentProfiles[idx],
      ...updates,
    }
    return inMemoryStudentProfiles[idx]
  }
  const created: ChildTuitionProfile = {
    student_id: studentId,
    state_voucher_program: 'none',
    state_voucher_amount: 0,
    sibling_discount_pct: 0,
    ...updates,
  }
  inMemoryStudentProfiles.push(created)
  return created
}

export function resetInMemoryStore(): void {
  inMemoryPlans = [...STARTER_TUITION_PLANS]
  inMemoryStudentProfiles = []
}
