import { dayString, type InvoiceLineItem } from '@/lib/billing'

export type BillingCycle = {
  cycleMonth: string // YYYY-MM
  period_start: string // YYYY-MM-01
  period_end: string // YYYY-MM-lastDay
  billing_period: string // YYYY-MM-01
  monthName: string // e.g. "November"
  year: number // e.g. 2026
  monthYear: string // e.g. "November 2026"
  defaultDueDate: string // e.g. YYYY-MM-15
}

export type StudentBillingProfile = {
  id: string
  first_name: string
  last_name: string
  family_id: string | null
  grade_level?: string | null
  grade_id?: string | null
  tuition_plan_id?: string | null
  state_voucher_program?: string | null
  state_voucher_id?: string | null
  state_voucher_amount?: number | string | null
  sibling_discount_pct?: number | string | null
  status?: string | null
  admission_status?: string | null
}

export type FamilyBillingProfile = {
  id: string
  name: string
  email: string
  status?: string | null
}

export type PlanSummary = {
  id: string
  name: string
  amount: number
  currency?: string | null
  is_active?: boolean | null
}

export type CalculatedTuition = {
  amount: number
  baseAmount: number
  voucherDeduction: number
  siblingDeduction: number
  source: 'tuition_plan' | 'grade_fee' | 'school_monthly_fee' | 'default'
  planName: string | null
  description: string
  lineItems?: InvoiceLineItem[]
}

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

/**
 * Parses and normalizes a cycle string (e.g. "2026-11", "2026-11-01", or empty for current month).
 */
export function parseBillingCycle(cycleMonth?: string | null, referenceDate = new Date()): BillingCycle {
  let year = referenceDate.getFullYear()
  let month = referenceDate.getMonth() + 1 // 1-12

  if (cycleMonth && typeof cycleMonth === 'string') {
    const trimmed = cycleMonth.trim()
    const match = trimmed.match(/^(\d{4})-(\d{1,2})/)
    if (match) {
      year = parseInt(match[1], 10)
      month = Math.max(1, Math.min(12, parseInt(match[2], 10)))
    }
  }

  const cycleMonthStr = `${year}-${String(month).padStart(2, '0')}`
  const period_start = `${cycleMonthStr}-01`

  // Last day of month
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const period_end = `${cycleMonthStr}-${String(lastDay).padStart(2, '0')}`
  const billing_period = period_start

  const monthName = MONTH_NAMES[month - 1] || 'Current Month'
  const monthYear = `${monthName} ${year}`
  const defaultDueDate = `${cycleMonthStr}-15`

  return {
    cycleMonth: cycleMonthStr,
    period_start,
    period_end,
    billing_period,
    monthName,
    year,
    monthYear,
    defaultDueDate,
  }
}

/**
 * Calculates net tuition amount for a student based on:
 * 1. Assigned active tuition plan (with voucher/sibling adjustments)
 * 2. School grade fee (if applicable)
 * 3. School monthly fee
 * 4. Fallback default ($1,000.00)
 */
export function calculateStudentTuition(
  student: StudentBillingProfile,
  plans?: PlanSummary[] | null,
  gradeFees?: Map<string, number> | null,
  schoolMonthlyFee?: number | string | null,
  defaultFee = 1000,
): CalculatedTuition {
  const voucherAmount = Number(student.state_voucher_amount || 0)
  const siblingPct = Number(student.sibling_discount_pct || 0)

  // 1. Check tuition plan
  if (student.tuition_plan_id && plans?.length) {
    const plan = plans.find((p) => p.id === student.tuition_plan_id && p.is_active !== false)
    if (plan && Number(plan.amount) > 0) {
      const base = Number(plan.amount)
      const voucherDeduction = voucherAmount > 0 ? Math.min(base, voucherAmount) : 0
      const afterVoucher = Math.max(0, base - voucherDeduction)
      const siblingDeduction = siblingPct > 0 ? Math.round(((afterVoucher * siblingPct) / 100) * 100) / 100 : 0
      const net = Math.max(0, Math.round((afterVoucher - siblingDeduction) * 100) / 100)

      const descLines: string[] = [`Tuition Plan: ${plan.name} ($${base.toFixed(2)})`]
      if (voucherDeduction > 0) descLines.push(`• State Voucher Deduction: -$${voucherDeduction.toFixed(2)}`)
      if (siblingDeduction > 0) descLines.push(`• Sibling Discount (${siblingPct}%): -$${siblingDeduction.toFixed(2)}`)

      const lineItems: InvoiceLineItem[] = [
        {
          id: 'base_tuition',
          description: `Tuition Plan: ${plan.name}`,
          amount: base,
          kind: 'tuition',
        },
      ]
      if (voucherDeduction > 0) {
        lineItems.push({
          id: 'scholarship_voucher',
          description: 'State Voucher / Scholarship Deduction',
          amount: -voucherDeduction,
          kind: 'scholarship',
        })
      }
      if (siblingDeduction > 0) {
        lineItems.push({
          id: 'discount_sibling',
          description: `Sibling Discount (${siblingPct}%)`,
          amount: -siblingDeduction,
          kind: 'discount',
        })
      }

      return {
        amount: net,
        baseAmount: base,
        voucherDeduction,
        siblingDeduction,
        source: 'tuition_plan',
        planName: plan.name,
        description: descLines.join('\n'),
        lineItems,
      }
    }
  }

  // 2. Check grade fee
  if (student.grade_id && gradeFees && gradeFees.has(student.grade_id)) {
    const fee = gradeFees.get(student.grade_id) ?? 0
    if (fee > 0) {
      return {
        amount: fee,
        baseAmount: fee,
        voucherDeduction: 0,
        siblingDeduction: 0,
        source: 'grade_fee',
        planName: null,
        description: `Tuition based on grade level fee ($${fee.toFixed(2)})`,
        lineItems: [
          {
            id: 'grade_tuition',
            description: 'Grade Level Tuition',
            amount: fee,
            kind: 'tuition',
          },
        ],
      }
    }
  }

  // 3. Check school monthly fee
  const schoolFee = Number(schoolMonthlyFee)
  if (!Number.isNaN(schoolFee) && schoolFee > 0) {
    return {
      amount: schoolFee,
      baseAmount: schoolFee,
      voucherDeduction: 0,
      siblingDeduction: 0,
      source: 'school_monthly_fee',
      planName: null,
      description: `Standard school monthly tuition ($${schoolFee.toFixed(2)})`,
      lineItems: [
        {
          id: 'school_monthly_tuition',
          description: 'Standard Monthly Tuition',
          amount: schoolFee,
          kind: 'tuition',
        },
      ],
    }
  }

  // 4. Default fallback
  return {
    amount: defaultFee,
    baseAmount: defaultFee,
    voucherDeduction: 0,
    siblingDeduction: 0,
    source: 'default',
    planName: null,
    description: `Standard default tuition ($${defaultFee.toFixed(2)})`,
    lineItems: [
      {
        id: 'default_tuition',
        description: 'Standard Monthly Tuition',
        amount: defaultFee,
        kind: 'tuition',
      },
    ],
  }
}

export type ExistingInvoiceCheck = {
  id: string
  student_id?: string | null
  family_id?: string | null
  status: string
  title?: string | null
  billing_period?: string | null
  period_start?: string | null
  period_end?: string | null
}

/**
 * Checks if a student or family already has an invoice for the target billing cycle.
 */
export function isStudentInvoicedForCycle(
  studentId: string,
  existingInvoices: ExistingInvoiceCheck[],
  cycle: BillingCycle,
): { invoiced: boolean; existingInvoiceId: string | null } {
  for (const inv of existingInvoices) {
    if (inv.status === 'void') continue
    if (inv.student_id !== studentId) continue

    // Exact billing period match
    if (inv.billing_period && inv.billing_period.slice(0, 7) === cycle.cycleMonth) {
      return { invoiced: true, existingInvoiceId: inv.id }
    }

    // Exact period start match
    if (inv.period_start && inv.period_start.slice(0, 7) === cycle.cycleMonth) {
      return { invoiced: true, existingInvoiceId: inv.id }
    }

    // Overlapping coverage period
    if (inv.period_start && inv.period_end) {
      if (inv.period_start <= cycle.period_start && inv.period_end >= cycle.period_start) {
        return { invoiced: true, existingInvoiceId: inv.id }
      }
    }

    // Title match check (e.g. "Tuition — November 2026")
    if (inv.title && inv.title.toLowerCase().includes(cycle.monthYear.toLowerCase())) {
      return { invoiced: true, existingInvoiceId: inv.id }
    }
  }

  return { invoiced: false, existingInvoiceId: null }
}
