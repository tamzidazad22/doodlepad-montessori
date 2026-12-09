/**
 * Doodlepad Microschools - Dedicated Operator Payroll Engine
 *
 * Interfaces, pay period generators, earning code categorization (REG, OVT, PREP, MEET),
 * FLSA weekly overtime calculations (1.5x), gross pay computation, and pre-flight anomaly audits.
 */

import type { SessionRecord } from './timesheets'

export type PayCycleType = 'weekly' | 'biweekly' | 'semimonthly' | 'monthly'

export type PayrollCycleStatus = 'draft' | 'review' | 'approved' | 'synced' | 'paid'

export type PayrollItemStatus = 'ready' | 'missing_adp_id' | 'approved' | 'synced' | 'paid'

export type CompensationType = 'salary' | 'salary_overtime' | 'hourly' | 'project' | 'per_session'

export const PAYMENT_METHODS = [
  'Direct Deposit / EFT',
  'Paper Check',
  'External Payroll (Gusto/QuickBooks)',
  'Cash / Other',
] as const

export type PaymentMethod = (typeof PAYMENT_METHODS)[number] | string

export interface PayrollPaymentRecord {
  staff_id: string
  paid: boolean
  paid_at: string
  payment_date: string
  payment_method: string
  payment_reference?: string | null
}

export type EarningCode = 'REG' | 'OVT' | 'PREP' | 'MEET'

export type EmploymentClassification = 'w2' | '1099_contractor'
export type PayoutMethod = 'direct_deposit_ach' | 'stripe_connect' | 'check'

export interface StaffBenefitsConfig {
  health_stipend?: number
  monthly_supply_allowance?: number
  pto_days_annual?: number
  retirement_match_pct?: number
}

export interface StaffPayoutAccount {
  payout_method: PayoutMethod
  bank_name?: string
  routing_last_4?: string
  account_last_4?: string
  stripe_connect_account_id?: string
}

export interface StaffCompensationProfile {
  staff_id: string
  staff_name: string
  email?: string
  role?: string
  hourly_rate: number // Regular instructional rate (REG)
  prep_rate?: number // Lesson prep & curriculum rate (PREP), defaults to hourly_rate
  meeting_rate?: number // Staff meeting & PD rate (MEET), defaults to hourly_rate
  overtime_rate?: number // Overtime rate (OVT), defaults to 1.5x hourly_rate
  adp_associate_oid?: string | null // ADP Associate OID (AOID)
  employee_id?: string | null
  pay_type?: 'hourly' | 'salary' | 'stipend' // legacy; prefer compensation_type
  stipend_amount?: number
  is_exempt?: boolean
  // New multi-structure compensation fields
  compensation_type?: CompensationType
  salary_amount?: number
  salary_frequency?: 'biweekly' | 'monthly' | 'annual'
  project_fee?: number
  project_description?: string
  per_session_rate?: number
  // HR profile fields
  employment_classification?: EmploymentClassification
  reporting_to_staff_id?: string | null
  supervisor_name?: string | null
  benefits?: StaffBenefitsConfig
  payout_account?: StaffPayoutAccount
}

export interface PayrollEarningBreakdown {
  earning_code: EarningCode
  hours: number
  rate: number
  amount: number
}

export interface PayrollItem {
  id?: string
  payroll_cycle_id?: string
  staff_id: string
  staff_name: string
  email?: string
  role?: string
  adp_associate_oid?: string | null
  employee_id?: string | null
  regular_hours: number // REG: instructional up to 40 hrs/wk
  overtime_hours: number // OVT: hours > 40 hrs/wk at 1.5x regular rate
  prep_hours: number // PREP: lesson prep & curriculum hours
  meeting_hours: number // MEET: staff meetings & PD
  total_hours: number
  hourly_rate: number
  prep_rate: number
  meeting_rate: number
  overtime_rate: number
  regular_pay: number
  overtime_pay: number
  prep_pay: number
  meeting_pay: number
  stipend_pay: number
  gross_pay: number
  status: PayrollItemStatus
  audit_flags: string[]
  earnings?: PayrollEarningBreakdown[]
  is_paid?: boolean
  paid_at?: string | null
  payment_date?: string | null
  payment_method?: string | null
  payment_reference?: string | null
  is_configured?: boolean
  compensation_type?: CompensationType
}

export interface PayrollAuditAlert {
  code: 'MISSING_ADP_OID' | 'UNCLOSED_SHIFT' | 'NEGATIVE_HOURS' | 'UNAUTHORIZED_OVERTIME' | string
  severity: 'error' | 'warning' | 'info'
  staff_id?: string
  staff_name?: string
  message: string
  action_label?: string
  action_href?: string
}

export interface PayrollCycle {
  id: string
  school_id: string
  cycle_type: PayCycleType
  start_date: string // YYYY-MM-DD
  end_date: string // YYYY-MM-DD
  status: PayrollCycleStatus
  total_gross_pay: number
  total_hours: number
  total_regular_hours: number
  total_overtime_hours: number
  total_prep_hours: number
  total_meeting_hours: number
  total_staff_count: number
  adp_batch_id?: string | null
  synced_at?: string | null
  paid_at?: string | null
  paid_count?: number
  items: PayrollItem[]
  audit_alerts: PayrollAuditAlert[]
  created_at?: string
  updated_at?: string
}

export interface AdpSyncResult {
  success: boolean
  batch_id: string
  synced_at: string
  worker_count: number
  total_gross_pay: number
  total_hours: number
  adp_status: string
  errors?: string[]
  warnings?: string[]
}

export interface PayPeriodDefinition {
  id: string
  cycleType: PayCycleType
  startDate: string
  endDate: string
  label: string
}

/**
 * Format a Date object to YYYY-MM-DD string using local calendar parts.
 */
export function formatDateLocal(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Parse YYYY-MM-DD date safely in local time.
 */
export function parseDateLocal(dateStr: string): Date {
  const parts = dateStr.slice(0, 10).split('-')
  if (parts.length === 3) {
    const y = parseInt(parts[0], 10)
    const m = parseInt(parts[1], 10) - 1
    const d = parseInt(parts[2], 10)
    return new Date(y, m, d)
  }
  return new Date(dateStr)
}

/**
 * Friendly label for date range (e.g. "Nov 1 – Nov 14, 2026")
 */
export function formatPeriodRangeLabel(startDateStr: string, endDateStr: string): string {
  const start = parseDateLocal(startDateStr)
  const end = parseDateLocal(endDateStr)
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const startMonth = monthNames[start.getMonth()]
  const endMonth = monthNames[end.getMonth()]

  if (start.getFullYear() === end.getFullYear()) {
    if (start.getMonth() === end.getMonth()) {
      return `${startMonth} ${start.getDate()} – ${end.getDate()}, ${start.getFullYear()}`
    }
    return `${startMonth} ${start.getDate()} – ${endMonth} ${end.getDate()}, ${start.getFullYear()}`
  }
  return `${startMonth} ${start.getDate()}, ${start.getFullYear()} – ${endMonth} ${end.getDate()}, ${end.getFullYear()}`
}

/**
 * Format a staff payment badge label: e.g. "Paid · Nov 19 (Direct Deposit)"
 */
export function formatPaymentBadgeLabel(dateStr?: string | null, method?: string | null): string {
  let methodShort = method || ''
  if (methodShort.includes('Direct Deposit')) methodShort = 'Direct Deposit'
  else if (methodShort.includes('Check')) methodShort = 'Check'
  else if (methodShort.includes('External Payroll') || methodShort.includes('Gusto') || methodShort.includes('QuickBooks')) methodShort = 'External Payroll'
  else if (methodShort.includes('Cash')) methodShort = 'Cash / Other'

  if (!dateStr) {
    return methodShort ? `Paid (${methodShort})` : 'Paid'
  }

  const date = parseDateLocal(dateStr)
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const formattedDate = !isNaN(date.getTime()) ? `${monthNames[date.getMonth()]} ${date.getDate()}` : dateStr

  return methodShort ? `Paid · ${formattedDate} (${methodShort})` : `Paid · ${formattedDate}`
}

/**
 * Pay period generator supporting Weekly, Bi-Weekly, Semi-Monthly, and Monthly cycles.
 */
export function generatePayPeriod(
  cycleType: PayCycleType,
  referenceDate: Date | string = new Date()
): PayPeriodDefinition {
  const ref = typeof referenceDate === 'string' ? parseDateLocal(referenceDate) : new Date(referenceDate)
  let start = new Date(ref)
  let end = new Date(ref)

  switch (cycleType) {
    case 'weekly': {
      // Monday to Sunday of the current week
      const day = ref.getDay()
      const diffToMonday = day === 0 ? -6 : 1 - day
      start = new Date(ref)
      start.setDate(ref.getDate() + diffToMonday)
      end = new Date(start)
      end.setDate(start.getDate() + 6)
      break
    }
    case 'biweekly': {
      // 14 days period aligned to Monday
      const day = ref.getDay()
      const diffToMonday = day === 0 ? -6 : 1 - day
      start = new Date(ref)
      start.setDate(ref.getDate() + diffToMonday - 7) // 2-week block
      end = new Date(start)
      end.setDate(start.getDate() + 13)
      break
    }
    case 'semimonthly': {
      // 1st - 15th OR 16th - end of month
      const day = ref.getDate()
      const y = ref.getFullYear()
      const m = ref.getMonth()
      if (day <= 15) {
        start = new Date(y, m, 1)
        end = new Date(y, m, 15)
      } else {
        start = new Date(y, m, 16)
        end = new Date(y, m + 1, 0)
      }
      break
    }
    case 'monthly': {
      // 1st to last day of month
      const y = ref.getFullYear()
      const m = ref.getMonth()
      start = new Date(y, m, 1)
      end = new Date(y, m + 1, 0)
      break
    }
  }

  const startDate = formatDateLocal(start)
  const endDate = formatDateLocal(end)
  const label = `${formatPeriodRangeLabel(startDate, endDate)} (${cycleType.charAt(0).toUpperCase() + cycleType.slice(1)})`

  return {
    id: `${cycleType}-${startDate}_${endDate}`,
    cycleType,
    startDate,
    endDate,
    label,
  }
}

/**
 * Generate a list of recent and upcoming pay periods for `<select>` picker.
 */
export function listPayPeriods(
  cycleType: PayCycleType,
  count = 6,
  referenceDate: Date | string = new Date()
): PayPeriodDefinition[] {
  const periods: PayPeriodDefinition[] = []
  const ref = typeof referenceDate === 'string' ? parseDateLocal(referenceDate) : new Date(referenceDate)

  for (let i = 0; i < count; i++) {
    const periodRef = new Date(ref)
    if (cycleType === 'weekly') {
      periodRef.setDate(ref.getDate() - i * 7)
    } else if (cycleType === 'biweekly') {
      periodRef.setDate(ref.getDate() - i * 14)
    } else if (cycleType === 'semimonthly') {
      periodRef.setDate(ref.getDate() - i * 15)
    } else if (cycleType === 'monthly') {
      periodRef.setMonth(ref.getMonth() - i)
    }

    const period = generatePayPeriod(cycleType, periodRef)
    if (!periods.some((p) => p.startDate === period.startDate && p.endDate === period.endDate)) {
      periods.push(period)
    }
  }

  return periods
}

/**
 * Calculates weekly overtime (>40 hours/week) according to standard FLSA rules.
 * Breaks down entries by Monday-Sunday calendar week.
 */
export function calculateWeeklyOvertime(
  entries: Array<{ date?: string; hours: number }>,
  threshold = 40
): { regularHours: number; overtimeHours: number } {
  let regularHours = 0
  let overtimeHours = 0

  const weekBuckets = new Map<string, number>()
  let hasValidDates = false

  for (const entry of entries) {
    const hrs = typeof entry.hours === 'number' && !isNaN(entry.hours) ? entry.hours : 0
    if (entry.date && entry.date.length >= 10) {
      hasValidDates = true
      const d = parseDateLocal(entry.date)
      if (!isNaN(d.getTime())) {
        const day = d.getDay()
        const diff = day === 0 ? -6 : 1 - day
        const mon = new Date(d)
        mon.setDate(d.getDate() + diff)
        const weekKey = formatDateLocal(mon)
        weekBuckets.set(weekKey, (weekBuckets.get(weekKey) || 0) + hrs)
      }
    }
  }

  if (hasValidDates && weekBuckets.size > 0) {
    weekBuckets.forEach((weekTotal) => {
      if (weekTotal > threshold) {
        const ot = weekTotal - threshold
        overtimeHours += ot
        regularHours += threshold
      } else {
        regularHours += weekTotal
      }
    })
  } else {
    // If no dates provided, evaluate aggregate sum against threshold
    const total = entries.reduce((acc, curr) => acc + (curr.hours || 0), 0)
    if (total > threshold) {
      overtimeHours = total - threshold
      regularHours = threshold
    } else {
      regularHours = total
      overtimeHours = 0
    }
  }

  return {
    regularHours: Math.round(regularHours * 100) / 100,
    overtimeHours: Math.round(overtimeHours * 100) / 100,
  }
}

/**
 * Calculates gross pay for all compensation structures.
 * compensationType defaults to 'hourly' for backward compatibility.
 */
export function calculateGrossPay(params: {
  compensationType?: CompensationType
  // Hourly / salary_overtime
  regularHours?: number
  overtimeHours?: number
  prepHours?: number
  meetingHours?: number
  hourlyRate?: number
  prepRate?: number
  meetingRate?: number
  overtimeRate?: number
  // Flat salary
  salaryAmount?: number
  // Project
  projectFee?: number
  // Per session
  perSessionRate?: number
  sessionsCount?: number
  // Legacy
  stipendAmount?: number
}): {
  regularPay: number
  overtimePay: number
  prepPay: number
  meetingPay: number
  stipendPay: number
  grossPay: number
} {
  const effectiveType = params.compensationType ?? 'hourly'

  if (effectiveType === 'salary') {
    const regularPay = Math.round((params.salaryAmount ?? 0) * 100) / 100
    return { regularPay, overtimePay: 0, prepPay: 0, meetingPay: 0, stipendPay: 0, grossPay: regularPay }
  }

  if (effectiveType === 'salary_overtime') {
    const regularPay = Math.round((params.salaryAmount ?? 0) * 100) / 100
    const overtimeHours = params.overtimeHours ?? 0
    const overtimeRate = params.overtimeRate ?? 0
    const overtimePay = Math.round(overtimeHours * overtimeRate * 100) / 100
    const grossPay = Math.round((regularPay + overtimePay) * 100) / 100
    return { regularPay, overtimePay, prepPay: 0, meetingPay: 0, stipendPay: 0, grossPay }
  }

  if (effectiveType === 'project') {
    const regularPay = Math.round((params.projectFee ?? 0) * 100) / 100
    return { regularPay, overtimePay: 0, prepPay: 0, meetingPay: 0, stipendPay: 0, grossPay: regularPay }
  }

  if (effectiveType === 'per_session') {
    const regularPay = Math.round((params.perSessionRate ?? 0) * (params.sessionsCount ?? 1) * 100) / 100
    return { regularPay, overtimePay: 0, prepPay: 0, meetingPay: 0, stipendPay: 0, grossPay: regularPay }
  }

  // Default: hourly
  const regularHours = params.regularHours ?? 0
  const overtimeHours = params.overtimeHours ?? 0
  const prepHours = params.prepHours ?? 0
  const meetingHours = params.meetingHours ?? 0
  const hourlyRate = params.hourlyRate ?? 0
  const prepRate = params.prepRate ?? hourlyRate
  const meetingRate = params.meetingRate ?? hourlyRate
  const overtimeRate = params.overtimeRate !== undefined ? params.overtimeRate : Math.round(hourlyRate * 1.5 * 100) / 100
  const stipendAmount = params.stipendAmount ?? 0

  const regularPay = Math.round(regularHours * hourlyRate * 100) / 100
  const overtimePay = Math.round(overtimeHours * overtimeRate * 100) / 100
  const prepPay = Math.round(prepHours * prepRate * 100) / 100
  const meetingPay = Math.round(meetingHours * meetingRate * 100) / 100
  const stipendPay = Math.round(stipendAmount * 100) / 100
  const grossPay = Math.round((regularPay + overtimePay + prepPay + meetingPay + stipendPay) * 100) / 100

  return { regularPay, overtimePay, prepPay, meetingPay, stipendPay, grossPay }
}

/**
 * Aggregates teaching sessions, timeclock punches, and manual prep entries
 * into structured PayrollItem objects categorized by earning codes:
 * REG (Regular teaching), OVT (Overtime), PREP (Lesson preparation), MEET (Staff meetings).
 */
export function aggregatePayrollItems(params: {
  staff: Array<{ id: string; name: string | null; email?: string; role?: string }>
  compensationProfiles?: Record<string, Partial<StaffCompensationProfile>>
  sessions?: SessionRecord[]
  timeEntries?: Array<{
    staff_member_id: string
    clock_in_at: string
    clock_out_at?: string | null
    note?: string
  }>
  manualEntries?: Array<{
    staffId: string
    date: string
    category: 'teaching' | 'prep' | 'meeting' | 'field_trip' | string
    hours: number
    notes?: string
  }>
  payments?: Record<string, Partial<PayrollPaymentRecord>>
  startDate: string
  endDate: string
}): PayrollItem[] {
  const {
    staff,
    compensationProfiles = {},
    sessions = [],
    timeEntries = [],
    manualEntries = [],
    payments = {},
    startDate,
    endDate,
  } = params

  const items: PayrollItem[] = []

  for (const member of staff) {
    const profile = compensationProfiles[member.id] || {}
    const effectiveType = getEffectiveCompensationType(profile)
    const hourlyRate = profile.hourly_rate ?? 40
    const prepRate = profile.prep_rate ?? hourlyRate
    const meetingRate = profile.meeting_rate ?? hourlyRate
    const overtimeRate = profile.overtime_rate ?? Math.round(hourlyRate * 1.5 * 100) / 100
    const stipendAmount = profile.stipend_amount ?? 0
    const adpAssociateOid = profile.adp_associate_oid || null
    const employeeId = profile.employee_id || null

    // Determine if profile is meaningfully configured
    const isConfigured = !!(
      profile.compensation_type ||
      profile.pay_type ||
      (profile.salary_amount && profile.salary_amount > 0) ||
      (profile.project_fee && profile.project_fee > 0) ||
      (profile.per_session_rate && profile.per_session_rate > 0)
    )

    const instructionalEntries: Array<{ date: string; hours: number }> = []
    let prepHours = 0
    let meetingHours = 0

    // 1. Process learning sessions assigned to this staff member
    for (const session of sessions) {
      if (!session || !session.starts_at || !session.ends_at || session.status === 'cancelled') continue

      const isAssigned =
        (Array.isArray(session.guide_ids) && session.guide_ids.includes(member.id)) ||
        session.guide_id === member.id ||
        session.teacher_id === member.id ||
        session.staff_id === member.id

      if (!isAssigned) continue

      const sessionDate = session.starts_at.slice(0, 10)
      if (sessionDate < startDate || sessionDate > endDate) continue

      const startMs = new Date(session.starts_at).getTime()
      const endMs = new Date(session.ends_at).getTime()
      if (endMs > startMs) {
        const hours = (endMs - startMs) / (1000 * 60 * 60)
        instructionalEntries.push({ date: sessionDate, hours })
      }
    }

    // 2. Process timeclock punches (shift clock-ins)
    for (const shift of timeEntries) {
      if (shift.staff_member_id !== member.id || !shift.clock_in_at || !shift.clock_out_at) continue

      const shiftDate = shift.clock_in_at.slice(0, 10)
      if (shiftDate < startDate || shiftDate > endDate) continue

      const inMs = new Date(shift.clock_in_at).getTime()
      const outMs = new Date(shift.clock_out_at).getTime()
      if (outMs > inMs) {
        const hours = (outMs - inMs) / (1000 * 60 * 60)
        // If notes mention prep or meeting, categorize accordingly; else instructional
        const noteLower = (shift.note || '').toLowerCase()
        if (noteLower.includes('prep') || noteLower.includes('curriculum') || noteLower.includes('lesson plan')) {
          prepHours += hours
        } else if (noteLower.includes('meeting') || noteLower.includes('pd') || noteLower.includes('staff')) {
          meetingHours += hours
        } else {
          instructionalEntries.push({ date: shiftDate, hours })
        }
      }
    }

    // 3. Process manual prep & meeting entries
    for (const manual of manualEntries) {
      if (manual.staffId !== member.id) continue
      if (manual.date < startDate || manual.date > endDate) continue

      const hrs = typeof manual.hours === 'number' && !isNaN(manual.hours) ? manual.hours : 0
      if (manual.category === 'prep') {
        prepHours += hrs
      } else if (manual.category === 'meeting') {
        meetingHours += hrs
      } else if (manual.category === 'teaching') {
        instructionalEntries.push({ date: manual.date, hours: hrs })
      } else {
        prepHours += hrs
      }
    }

    // Calculate weekly overtime on instructional teaching hours
    const { regularHours, overtimeHours } = calculateWeeklyOvertime(instructionalEntries, 40)

    prepHours = Math.round(prepHours * 100) / 100
    meetingHours = Math.round(meetingHours * 100) / 100

    // For non-hourly types, hours are not logged
    const usesHours = effectiveType === 'hourly' || effectiveType === 'salary_overtime'
    const totalHours = usesHours
      ? Math.round((regularHours + overtimeHours + prepHours + meetingHours) * 100) / 100
      : 0

    const payCalculations = calculateGrossPay({
      compensationType: effectiveType,
      regularHours,
      overtimeHours,
      prepHours,
      meetingHours,
      hourlyRate,
      prepRate,
      meetingRate,
      overtimeRate,
      stipendAmount,
      salaryAmount: profile.salary_amount,
      projectFee: profile.project_fee,
      perSessionRate: profile.per_session_rate,
    })

    const auditFlags: string[] = []
    const payment = payments[member.id]
    const isPaid = Boolean(payment && payment.paid)
    const status: PayrollItemStatus = isPaid ? 'paid' : 'ready'

    if (overtimeHours > 0 && usesHours) {
      auditFlags.push('OVERTIME_DETECTED')
    }

    const earnings: PayrollEarningBreakdown[] = []
    if (regularHours > 0 && usesHours) {
      earnings.push({
        earning_code: 'REG',
        hours: regularHours,
        rate: hourlyRate,
        amount: payCalculations.regularPay,
      })
    }
    if (overtimeHours > 0 && usesHours) {
      earnings.push({
        earning_code: 'OVT',
        hours: overtimeHours,
        rate: overtimeRate,
        amount: payCalculations.overtimePay,
      })
    }
    if (prepHours > 0 && usesHours) {
      earnings.push({
        earning_code: 'PREP',
        hours: prepHours,
        rate: prepRate,
        amount: payCalculations.prepPay,
      })
    }
    if (meetingHours > 0 && usesHours) {
      earnings.push({
        earning_code: 'MEET',
        hours: meetingHours,
        rate: meetingRate,
        amount: payCalculations.meetingPay,
      })
    }

    items.push({
      staff_id: member.id,
      staff_name: member.name || 'Unnamed Guide',
      email: member.email,
      role: member.role || 'Teacher Guide',
      adp_associate_oid: adpAssociateOid,
      employee_id: employeeId,
      regular_hours: usesHours ? regularHours : 0,
      overtime_hours: usesHours ? overtimeHours : 0,
      prep_hours: usesHours ? prepHours : 0,
      meeting_hours: usesHours ? meetingHours : 0,
      total_hours: totalHours,
      hourly_rate: hourlyRate,
      prep_rate: prepRate,
      meeting_rate: meetingRate,
      overtime_rate: overtimeRate,
      regular_pay: payCalculations.regularPay,
      overtime_pay: payCalculations.overtimePay,
      prep_pay: payCalculations.prepPay,
      meeting_pay: payCalculations.meetingPay,
      stipend_pay: payCalculations.stipendPay,
      gross_pay: payCalculations.grossPay,
      status,
      audit_flags: auditFlags,
      earnings,
      is_paid: isPaid,
      paid_at: isPaid ? (payment?.paid_at || null) : null,
      payment_date: isPaid ? (payment?.payment_date || null) : null,
      payment_method: isPaid ? (payment?.payment_method || null) : null,
      payment_reference: isPaid ? (payment?.payment_reference || null) : null,
      is_configured: isConfigured,
      compensation_type: effectiveType,
    })
  }

  return items
}

/**
 * Pre-flight anomaly audit:
 * Detects missing employee/AOID numbers, unclosed shifts, negative hours, or unauthorized overtime.
 */
export function auditPayrollItems(
  items: PayrollItem[],
  openShifts:
    | Array<{ id?: string; staff_member_id?: string; clock_in_at?: string; clock_out_at?: string | null }>
    | number = 0
): {
  alerts: PayrollAuditAlert[]
  status: 'clean' | 'has_warnings' | 'blocked'
  missingAoidCount: number
  openShiftsCount: number
  overtimeCount: number
  negativeHoursCount: number
  totalGrossPay: number
  totalHours: number
} {
  const alerts: PayrollAuditAlert[] = []

  let missingAoidCount = 0
  let overtimeCount = 0
  let negativeHoursCount = 0
  let totalGrossPay = 0
  let totalHours = 0

  const openShiftsCount =
    typeof openShifts === 'number'
      ? Math.max(0, openShifts)
      : Array.isArray(openShifts)
        ? openShifts.filter((s) => !s.clock_out_at).length
        : 0

  if (openShiftsCount > 0) {
    alerts.push({
      code: 'UNCLOSED_SHIFT',
      severity: 'error',
      message: `${openShiftsCount} open timeclock shift${openShiftsCount > 1 ? 's' : ''} detected. Ensure all staff clock out before payroll finalization.`,
      action_label: 'Resolve Open Shifts',
      action_href: '/attendance#staff-timeclock',
    })
  }

  for (const item of items) {
    totalGrossPay += item.gross_pay || 0
    totalHours += item.total_hours || 0

    // 1. Missing ADP Associate OID
    if (!item.adp_associate_oid || item.adp_associate_oid.trim().length === 0) {
      missingAoidCount++
      alerts.push({
        code: 'MISSING_ADP_OID',
        severity: 'warning',
        staff_id: item.staff_id,
        staff_name: item.staff_name,
        message: `${item.staff_name} is missing ADP Associate OID (AOID). Required before direct ADP transmission.`,
        action_label: 'Set AOID',
      })
    }

    // 2. Negative hours check
    if (item.regular_hours < 0 || item.prep_hours < 0 || item.overtime_hours < 0 || item.total_hours < 0) {
      negativeHoursCount++
      alerts.push({
        code: 'NEGATIVE_HOURS',
        severity: 'error',
        staff_id: item.staff_id,
        staff_name: item.staff_name,
        message: `${item.staff_name} has invalid negative hours (${item.total_hours} hrs). Review time entries.`,
      })
    }

    // 3. Overtime detection
    if (item.overtime_hours > 0) {
      overtimeCount++
      alerts.push({
        code: 'UNAUTHORIZED_OVERTIME',
        severity: 'warning',
        staff_id: item.staff_id,
        staff_name: item.staff_name,
        message: `${item.staff_name} logged ${item.overtime_hours} hrs of overtime (>40 hrs/wk). Verify approval.`,
      })
    }
  }

  totalGrossPay = Math.round(totalGrossPay * 100) / 100
  totalHours = Math.round(totalHours * 100) / 100

  let status: 'clean' | 'has_warnings' | 'blocked' = 'clean'
  if (openShiftsCount > 0 || negativeHoursCount > 0) {
    status = 'blocked'
  } else if (missingAoidCount > 0 || overtimeCount > 0) {
    status = 'has_warnings'
  }

  return {
    alerts,
    status,
    missingAoidCount,
    openShiftsCount,
    overtimeCount,
    negativeHoursCount,
    totalGrossPay,
    totalHours,
  }
}

export function getCompensationTypeLabel(type?: CompensationType | string): string {
  switch (type) {
    case 'salary': return 'Flat Salary'
    case 'salary_overtime': return 'Flat Salary + Overtime'
    case 'hourly': return 'Hourly'
    case 'project': return 'Project / Studio'
    case 'per_session': return 'Per Session / Daily'
    default: return 'Hourly'
  }
}

export function getEffectiveCompensationType(profile: Partial<StaffCompensationProfile>): CompensationType {
  if (profile.compensation_type) return profile.compensation_type
  if (profile.pay_type === 'salary' || profile.pay_type === 'stipend') return 'salary'
  return 'hourly'
}

export function formatCompensationSummary(profile: Partial<StaffCompensationProfile>): string {
  const type = getEffectiveCompensationType(profile)
  const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })

  switch (type) {
    case 'salary': {
      const freq = profile.salary_frequency === 'biweekly' ? 'bi-weekly' : profile.salary_frequency === 'annual' ? '/yr' : '/mo'
      return profile.salary_amount ? `Flat Salary ($${fmt(profile.salary_amount)}${freq})` : ''
    }
    case 'salary_overtime': {
      return profile.salary_amount ? `Salary + OT ($${fmt(profile.salary_amount)} base)` : ''
    }
    case 'hourly': {
      return profile.hourly_rate ? `Hourly ($${profile.hourly_rate}/hr)` : ''
    }
    case 'project': {
      if (!profile.project_fee) return ''
      if (profile.project_description) return `Studio: ${profile.project_description} ($${fmt(profile.project_fee)})`
      return `Project / Studio ($${fmt(profile.project_fee)})`
    }
    case 'per_session': {
      return profile.per_session_rate ? `Per Session ($${profile.per_session_rate}/session)` : ''
    }
    default: return ''
  }
}

export function formatEmploymentClassification(
  classification?: EmploymentClassification | string | null,
  options?: { short?: boolean }
): string {
  const is1099 = classification === '1099_contractor'
  if (options?.short) {
    return is1099 ? '1099' : 'W-2'
  }
  return is1099 ? '1099 Contractor' : 'W-2 Employee'
}

export function formatPayoutMethod(accountOrMethod?: StaffPayoutAccount | PayoutMethod | string | null): string {
  if (!accountOrMethod) return 'Not Configured'
  const method = typeof accountOrMethod === 'string' ? accountOrMethod : accountOrMethod.payout_method
  const account = typeof accountOrMethod === 'object' ? accountOrMethod : null

  switch (method) {
    case 'direct_deposit_ach': {
      const bank = account?.bank_name ? ` · ${account.bank_name}` : ''
      const last4 = account?.account_last_4 ? ` (••••${account.account_last_4})` : ''
      return `Direct Deposit (ACH)${bank}${last4}`
    }
    case 'stripe_connect': {
      const acct = account?.stripe_connect_account_id ? ` (${account.stripe_connect_account_id})` : ''
      return `Stripe Connect${acct}`
    }
    case 'check': {
      return 'Paper Check'
    }
    default: {
      return 'Not Configured'
    }
  }
}

export function validatePayoutAccount(account?: Partial<StaffPayoutAccount> | null): { valid: boolean; errors: string[] } {
  if (!account || !account.payout_method) {
    return { valid: false, errors: ['Payout method is required'] }
  }
  const errors: string[] = []
  if (!['direct_deposit_ach', 'stripe_connect', 'check'].includes(account.payout_method)) {
    errors.push(`Invalid payout method: ${account.payout_method}`)
  }
  if (account.payout_method === 'direct_deposit_ach') {
    if (!account.bank_name || !account.bank_name.trim()) {
      errors.push('Bank name is required for Direct Deposit ACH')
    }
    if (!account.routing_last_4 || !/^\d{4}$/.test(account.routing_last_4)) {
      errors.push('Routing number last 4 must be exactly 4 digits')
    }
    if (!account.account_last_4 || !/^\d{4}$/.test(account.account_last_4)) {
      errors.push('Account number last 4 must be exactly 4 digits')
    }
  }
  if (account.payout_method === 'stripe_connect') {
    if (!account.stripe_connect_account_id || !account.stripe_connect_account_id.startsWith('acct_')) {
      errors.push('Stripe Connect account ID must start with "acct_"')
    }
  }
  return { valid: errors.length === 0, errors }
}

export function calculateMonthlyBenefitsStipend(benefits?: StaffBenefitsConfig | null): number {
  if (!benefits) return 0
  const health = typeof benefits.health_stipend === 'number' && !isNaN(benefits.health_stipend) ? benefits.health_stipend : 0
  const supply = typeof benefits.monthly_supply_allowance === 'number' && !isNaN(benefits.monthly_supply_allowance) ? benefits.monthly_supply_allowance : 0
  return Math.round((health + supply) * 100) / 100
}

export function calculateTotalGrossWithBenefits(
  grossPay: number,
  benefits?: StaffBenefitsConfig | null,
  cycleTypeOrMultiplier: PayCycleType | number = 'monthly'
): { baseGrossPay: number; stipendAmount: number; totalGrossWithBenefits: number } {
  const stipendMonthly = calculateMonthlyBenefitsStipend(benefits)
  let multiplier = 1
  if (typeof cycleTypeOrMultiplier === 'number') {
    multiplier = cycleTypeOrMultiplier
  } else if (cycleTypeOrMultiplier === 'weekly') {
    multiplier = 1 / 4.333
  } else if (cycleTypeOrMultiplier === 'biweekly') {
    multiplier = 0.5
  } else if (cycleTypeOrMultiplier === 'semimonthly') {
    multiplier = 0.5
  } else if (cycleTypeOrMultiplier === 'monthly') {
    multiplier = 1
  }
  const stipendAmount = Math.round(stipendMonthly * multiplier * 100) / 100
  const totalGrossWithBenefits = Math.round((grossPay + stipendAmount) * 100) / 100
  return {
    baseGrossPay: grossPay,
    stipendAmount,
    totalGrossWithBenefits,
  }
}

export function serializeStaffHrProfile(profile: Partial<StaffCompensationProfile>): Record<string, unknown> {
  return {
    staff_id: profile.staff_id,
    staff_name: profile.staff_name,
    email: profile.email,
    role: profile.role,
    compensation_type: profile.compensation_type || 'hourly',
    employment_classification: profile.employment_classification || 'w2',
    reporting_to_staff_id: profile.reporting_to_staff_id || null,
    supervisor_name: profile.supervisor_name || null,
    benefits: {
      health_stipend: profile.benefits?.health_stipend ?? 0,
      monthly_supply_allowance: profile.benefits?.monthly_supply_allowance ?? 0,
      pto_days_annual: profile.benefits?.pto_days_annual ?? 0,
      retirement_match_pct: profile.benefits?.retirement_match_pct ?? 0,
    },
    payout_account: profile.payout_account
      ? {
          payout_method: profile.payout_account.payout_method,
          bank_name: profile.payout_account.bank_name || null,
          routing_last_4: profile.payout_account.routing_last_4 || null,
          account_last_4: profile.payout_account.account_last_4 || null,
          stripe_connect_account_id: profile.payout_account.stripe_connect_account_id || null,
        }
      : null,
  }
}

export function deserializeStaffHrProfile(data: Record<string, unknown>): Partial<StaffCompensationProfile> {
  const rawBenefits = typeof data.benefits === 'object' && data.benefits !== null ? (data.benefits as Record<string, unknown>) : {}
  const rawPayout = typeof data.payout_account === 'object' && data.payout_account !== null ? (data.payout_account as Record<string, unknown>) : null

  return {
    staff_id: typeof data.staff_id === 'string' ? data.staff_id : undefined,
    staff_name: typeof data.staff_name === 'string' ? data.staff_name : undefined,
    email: typeof data.email === 'string' ? data.email : undefined,
    role: typeof data.role === 'string' ? data.role : undefined,
    compensation_type: typeof data.compensation_type === 'string' ? (data.compensation_type as CompensationType) : undefined,
    employment_classification: data.employment_classification === '1099_contractor' || data.employment_classification === 'w2' ? data.employment_classification : undefined,
    reporting_to_staff_id: typeof data.reporting_to_staff_id === 'string' ? data.reporting_to_staff_id : null,
    supervisor_name: typeof data.supervisor_name === 'string' ? data.supervisor_name : null,
    benefits: {
      health_stipend: typeof rawBenefits.health_stipend === 'number' ? rawBenefits.health_stipend : Number(rawBenefits.health_stipend) || 0,
      monthly_supply_allowance: typeof rawBenefits.monthly_supply_allowance === 'number' ? rawBenefits.monthly_supply_allowance : Number(rawBenefits.monthly_supply_allowance) || 0,
      pto_days_annual: typeof rawBenefits.pto_days_annual === 'number' ? rawBenefits.pto_days_annual : Number(rawBenefits.pto_days_annual) || 0,
      retirement_match_pct: typeof rawBenefits.retirement_match_pct === 'number' ? rawBenefits.retirement_match_pct : Number(rawBenefits.retirement_match_pct) || 0,
    },
    payout_account: rawPayout && typeof rawPayout.payout_method === 'string'
      ? {
          payout_method: rawPayout.payout_method as PayoutMethod,
          bank_name: typeof rawPayout.bank_name === 'string' ? rawPayout.bank_name : undefined,
          routing_last_4: typeof rawPayout.routing_last_4 === 'string' ? rawPayout.routing_last_4 : undefined,
          account_last_4: typeof rawPayout.account_last_4 === 'string' ? rawPayout.account_last_4 : undefined,
          stripe_connect_account_id: typeof rawPayout.stripe_connect_account_id === 'string' ? rawPayout.stripe_connect_account_id : undefined,
        }
      : undefined,
  }
}
