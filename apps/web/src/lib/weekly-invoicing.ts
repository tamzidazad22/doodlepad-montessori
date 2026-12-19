/**
 * Doodlepad Campus Weekly Recurring Invoicing Engine (GG-103)
 *
 * Implements automated weekly recurring billing for multi-week microschool
 * and outdoor immersion programs (e.g., Wild Willow Pre-K 37-week academic term).
 *
 * Key specifications:
 * - 37-week programs (e.g. Wild Willow Pre-K @ $127/week, total term $4,699.00).
 * - 1 deposit week prepaid at enrollment ($127.00) offsets Week 1.
 * - Generates the remaining 36 weekly recurring invoices @ $127/week, totaling exactly $4,572.00.
 * - Supports sequential weekly due dates, schedule offsets, and tiered sibling discounts.
 */

export interface WeeklyProgramConfig {
  programId?: string
  programName: string
  academicWeeks: number // e.g. 37
  weeklyTuition: number // e.g. 127.00
  depositAmount?: number // e.g. 127.00
  depositPaid?: boolean // default true
  termStartDate?: string // YYYY-MM-DD
  currency?: string // default 'USD'
  schoolId?: string
  billingDayOfWeek?: number // 0=Sunday, 1=Monday... default 1 (Monday)
}

export interface StudentWeeklyEnrollment {
  studentId: string
  studentName: string
  familyId?: string | null
  familyName?: string
  email?: string
  depositPaid?: boolean
  depositAmount?: number
  siblingDiscountPct?: number // e.g. 10% for child 2, 15% for child 3+
  customWeeklyRate?: number
}

export interface WeeklyInvoiceLineItem {
  id: string
  description: string
  amount: number
  kind: 'tuition' | 'discount' | 'fee' | 'scholarship'
}

export interface WeeklyRecurringInvoiceDraft {
  id?: string
  invoice_number?: string
  school_id?: string
  family_id?: string | null
  student_id: string
  student_name: string
  program_name: string
  week_number: number // absolute academic week (e.g. 2 through 37)
  remaining_week_index: number // relative index (1 through 36)
  total_program_weeks: number // 37
  title: string
  description: string
  amount: number
  currency: string
  due_date: string
  period_start: string
  period_end: string
  billing_period: string
  status: 'draft' | 'sent' | 'paid'
  deposit_prepaid_credited: number
  line_items: WeeklyInvoiceLineItem[]
}

export interface WeeklyInvoicingSchedule {
  programName: string
  academicWeeks: number
  weeklyTuition: number
  termTuition: number
  depositAmount: number
  depositPaid: boolean
  depositCredit: number
  depositWeeksCredited: number
  remainingWeeks: number
  effectiveWeeklyRate: number
  totalRemainingInvoiced: number
  invoices: WeeklyRecurringInvoiceDraft[]
}

export const WILD_WILLOW_PREK_DEFAULTS: WeeklyProgramConfig = {
  programId: 'plan-gg-wild-willow-prek',
  programName: 'Wild Willow Pre-K',
  academicWeeks: 37,
  weeklyTuition: 127.00,
  depositAmount: 127.00,
  depositPaid: true,
  currency: 'USD',
  billingDayOfWeek: 1, // Monday
}

const roundCents = (val: number): number => Math.round(Number(val || 0) * 100) / 100

/**
 * Adds N days to a YYYY-MM-DD date string and returns formatted YYYY-MM-DD.
 */
export function addDays(dateStr: string, days: number): string {
  const parts = dateStr.split('-').map(Number)
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
  date.setUTCDate(date.getUTCDate() + days)
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Computes default term start date (e.g. next coming Monday or fixed baseline).
 */
export function getBaselineTermStartDate(reference = '2026-09-07'): string {
  return reference
}

/**
 * Calculates the weekly invoicing schedule and generates recurring draft invoices (GG-103).
 *
 * For Wild Willow Pre-K:
 * - 37 total academic weeks @ $127/week = $4,699.00 term tuition.
 * - 1 deposit week ($127.00) prepaid at enrollment.
 * - Generates 36 weekly invoices @ $127/week = $4,572.00 total.
 */
export function generateWeeklyRecurringInvoices(params: {
  program?: Partial<WeeklyProgramConfig>
  student: StudentWeeklyEnrollment
  startDate?: string
  schoolId?: string
}): WeeklyInvoicingSchedule {
  const config: WeeklyProgramConfig = {
    ...WILD_WILLOW_PREK_DEFAULTS,
    ...(params.program || {}),
  }

  const { student } = params
  const startDate = params.startDate || config.termStartDate || getBaselineTermStartDate()
  const schoolId = params.schoolId || config.schoolId || 'giving-gardens-default'

  const academicWeeks = config.academicWeeks || 37
  const baseWeeklyTuition = student.customWeeklyRate !== undefined
    ? Number(student.customWeeklyRate)
    : config.weeklyTuition || 127.00

  // Sibling discount rate adjustment if applicable
  const siblingPct = Math.max(0, Math.min(100, Number(student.siblingDiscountPct || 0)))
  const weeklyDiscountAmount = siblingPct > 0 ? roundCents(baseWeeklyTuition * (siblingPct / 100)) : 0
  const effectiveWeeklyRate = roundCents(baseWeeklyTuition - weeklyDiscountAmount)

  // Term tuition calculation
  const termTuition = roundCents(baseWeeklyTuition * academicWeeks)
  const depositPaid = student.depositPaid !== undefined
    ? Boolean(student.depositPaid)
    : config.depositPaid !== false

  const depositAmount = student.depositAmount !== undefined
    ? Number(student.depositAmount)
    : config.depositAmount || 127.00

  const depositCredit = depositPaid ? roundCents(depositAmount) : 0
  const depositWeeksCredited = depositPaid && baseWeeklyTuition > 0
    ? Math.min(academicWeeks, Math.round(depositCredit / baseWeeklyTuition))
    : 0

  const remainingWeeks = Math.max(0, academicWeeks - depositWeeksCredited)
  const totalRemainingInvoiced = roundCents(effectiveWeeklyRate * remainingWeeks)

  const invoices: WeeklyRecurringInvoiceDraft[] = []

  // Generate an invoice for each remaining week
  for (let idx = 0; idx < remainingWeeks; idx += 1) {
    const remainingWeekIndex = idx + 1 // 1..36
    const absoluteWeekNumber = depositWeeksCredited + remainingWeekIndex // e.g. 2..37

    // Due date scheduled 7 days apart from the start date offset
    const weekStartOffsetDays = (absoluteWeekNumber - 1) * 7
    const periodStart = addDays(startDate, weekStartOffsetDays)
    const periodEnd = addDays(periodStart, 6)
    const dueDate = periodStart // due on Monday / week start

    const invoiceNumber = `INV-${config.programName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase()}-WK${String(
      absoluteWeekNumber,
    ).padStart(2, '0')}`

    const lineItems: WeeklyInvoiceLineItem[] = [
      {
        id: `tuition-wk-${absoluteWeekNumber}`,
        description: `${config.programName} Tuition (Week ${absoluteWeekNumber} of ${academicWeeks})`,
        amount: baseWeeklyTuition,
        kind: 'tuition',
      },
    ]

    if (weeklyDiscountAmount > 0) {
      lineItems.push({
        id: `discount-sibling-wk-${absoluteWeekNumber}`,
        description: `Sibling Discount (${siblingPct}%): -$${weeklyDiscountAmount.toFixed(2)}`,
        amount: -weeklyDiscountAmount,
        kind: 'discount',
      })
    }

    const descLines = [
      `Program: ${config.programName} (${academicWeeks}-Week Academic Term)`,
      `Billing Cadence: Weekly Recurring (Week ${absoluteWeekNumber} of ${academicWeeks})`,
      depositPaid
        ? `Deposit Credit: Week 1 ($${depositAmount.toFixed(2)}) prepaid via registration deposit`
        : null,
      `Weekly Tuition: $${baseWeeklyTuition.toFixed(2)}`,
      siblingPct > 0 ? `Sibling Discount (${siblingPct}%): -$${weeklyDiscountAmount.toFixed(2)}` : null,
      `Net Weekly Due: $${effectiveWeeklyRate.toFixed(2)}`,
      `Service Period: ${periodStart} to ${periodEnd}`,
    ].filter(Boolean)

    invoices.push({
      invoice_number: invoiceNumber,
      school_id: schoolId,
      family_id: student.familyId || null,
      student_id: student.studentId,
      student_name: student.studentName,
      program_name: config.programName,
      week_number: absoluteWeekNumber,
      remaining_week_index: remainingWeekIndex,
      total_program_weeks: academicWeeks,
      title: `${config.programName} Tuition · Week ${absoluteWeekNumber} of ${academicWeeks} · ${student.studentName}`,
      description: descLines.join('\n'),
      amount: effectiveWeeklyRate,
      currency: config.currency || 'USD',
      due_date: dueDate,
      period_start: periodStart,
      period_end: periodEnd,
      billing_period: `${periodStart}_${periodEnd}`,
      status: 'draft',
      deposit_prepaid_credited: idx === 0 ? depositCredit : 0,
      line_items: lineItems,
    })
  }

  return {
    programName: config.programName,
    academicWeeks,
    weeklyTuition: baseWeeklyTuition,
    termTuition,
    depositAmount,
    depositPaid,
    depositCredit,
    depositWeeksCredited,
    remainingWeeks,
    effectiveWeeklyRate,
    totalRemainingInvoiced,
    invoices,
  }
}

/**
 * Specialized high-level engine runner for Wild Willow Pre-K (GG-103).
 *
 * Enforces the contract:
 * - 37-week term
 * - 1 deposit week prepaid ($127.00)
 * - 36 remaining weekly invoices @ $127/week
 * - Totaling exactly $4,572.00
 */
export function generateWildWillowPreKInvoices(params: {
  studentName: string
  studentId?: string
  familyId?: string
  familyName?: string
  startDate?: string
  depositPaid?: boolean
  siblingDiscountPct?: number
}): WeeklyInvoicingSchedule {
  return generateWeeklyRecurringInvoices({
    program: WILD_WILLOW_PREK_DEFAULTS,
    student: {
      studentId: params.studentId || `stu-${Date.now()}`,
      studentName: params.studentName,
      familyId: params.familyId || null,
      familyName: params.familyName,
      depositPaid: params.depositPaid !== false,
      depositAmount: 127.00,
      siblingDiscountPct: params.siblingDiscountPct,
    },
    startDate: params.startDate,
  })
}
