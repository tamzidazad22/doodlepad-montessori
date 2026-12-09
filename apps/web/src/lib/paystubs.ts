/**
 * Doodlepad Microschools - Staff Itemized Pay Stubs Engine
 *
 * Domain logic for generating itemized employee pay stubs from timesheet aggregates
 * and compensation profiles. Handles earning category breakdowns (REG, OVT, PREP, MEET),
 * standard statutory tax withholdings (Social Security 6.2%, Medicare 1.45%, Federal/State ~10-12%),
 * and professional earnings statement formatting.
 */

import type { PayrollItem } from './payroll'

export type PayStubEarningCode = 'REG' | 'OVT' | 'PREP' | 'MEET' | 'STIPEND'

export interface PayStubEarningItem {
  code: PayStubEarningCode | string
  description: string
  hours: number
  rate: number
  amount: number
}

export interface PayStubDeductionItem {
  code: 'FICA_SS' | 'FICA_MED' | 'FED_TAX' | 'STATE_TAX' | string
  description: string
  rate: number
  amount: number
}

export interface PayStubWithholdingRates {
  /** Social Security (FICA) tax rate, standard 6.2% (0.062) */
  socialSecurityRate: number
  /** Medicare (FICA) tax rate, standard 1.45% (0.0145) */
  medicareRate: number
  /** Estimated Federal Income Tax rate, standard ~10.0% (0.10) */
  federalTaxRate: number
  /** Estimated State Income Tax rate, standard ~1.5% (0.015) */
  stateTaxRate: number
}

export const DEFAULT_WITHHOLDING_RATES: PayStubWithholdingRates = {
  socialSecurityRate: 0.062, // 6.2% Social Security
  medicareRate: 0.0145, // 1.45% Medicare
  federalTaxRate: 0.10, // 10.0% Estimated Federal Income Tax
  stateTaxRate: 0.015, // 1.5% Estimated State Income Tax
}

export interface PayStubEmployeeInfo {
  id: string
  employeeId?: string | null
  name: string
  role?: string | null
  email?: string | null
  adpAssociateOid?: string | null
}

export interface PayStubPeriodInfo {
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  paymentDate?: string // YYYY-MM-DD
  cycleType?: string
}

export interface PayStubSchoolInfo {
  name?: string
  address?: string
  verificationLine?: string
}

export interface PayStub {
  id: string
  statementNumber: string
  schoolName: string
  schoolAddress: string
  employeeId: string
  employeeName: string
  employeeRole: string
  employeeEmail?: string
  adpAssociateOid?: string | null
  payPeriodStart: string
  payPeriodEnd: string
  paymentDate: string
  payFrequency: string
  earnings: PayStubEarningItem[]
  deductions: PayStubDeductionItem[]
  totalHours: number
  grossPay: number
  totalDeductions: number
  netPay: number
  verificationStatement: string
  generatedAt: string
}

/**
 * Helper to safely round numeric values to 2 decimal places.
 */
export function roundToCents(amount: number): number {
  if (isNaN(amount) || !isFinite(amount)) return 0
  return Math.round((amount + Number.EPSILON) * 100) / 100
}

/**
 * Format currency as standard USD string ($1,234.56).
 */
export function formatCurrency(amount: number): string {
  const rounded = roundToCents(amount)
  return `$${rounded.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

/**
 * Format hours as 1 or 2 decimal place string (e.g. "40.0 hrs").
 */
export function formatHours(hours: number): string {
  const rounded = roundToCents(hours)
  return `${rounded.toFixed(1)} hrs`
}

/**
 * Calculate standard itemized payroll tax withholdings:
 * - Social Security (6.2%)
 * - Medicare (1.45%)
 * - Estimated Federal Income Tax (10.0%)
 * - Estimated State Income Tax (1.5%)
 */
export function calculateWithholdings(
  grossPay: number,
  customRates?: Partial<PayStubWithholdingRates>
): {
  deductions: PayStubDeductionItem[]
  totalDeductions: number
  netPay: number
} {
  const safeGross = Math.max(0, roundToCents(grossPay))
  const rates: PayStubWithholdingRates = {
    ...DEFAULT_WITHHOLDING_RATES,
    ...customRates,
  }

  const ssAmount = roundToCents(safeGross * rates.socialSecurityRate)
  const medAmount = roundToCents(safeGross * rates.medicareRate)
  const fedAmount = roundToCents(safeGross * rates.federalTaxRate)
  const stateAmount = roundToCents(safeGross * rates.stateTaxRate)

  const deductions: PayStubDeductionItem[] = [
    {
      code: 'FICA_SS',
      description: `Social Security (FICA ${(rates.socialSecurityRate * 100).toFixed(1)}%)`,
      rate: rates.socialSecurityRate,
      amount: ssAmount,
    },
    {
      code: 'FICA_MED',
      description: `Medicare (FICA ${(rates.medicareRate * 100).toFixed(2)}%)`,
      rate: rates.medicareRate,
      amount: medAmount,
    },
    {
      code: 'FED_TAX',
      description: `Federal Income Tax (Est. ${(rates.federalTaxRate * 100).toFixed(1)}%)`,
      rate: rates.federalTaxRate,
      amount: fedAmount,
    },
    {
      code: 'STATE_TAX',
      description: `State Income Tax (Est. ${(rates.stateTaxRate * 100).toFixed(1)}%)`,
      rate: rates.stateTaxRate,
      amount: stateAmount,
    },
  ]

  const totalDeductions = roundToCents(ssAmount + medAmount + fedAmount + stateAmount)
  const netPay = roundToCents(Math.max(0, safeGross - totalDeductions))

  return {
    deductions,
    totalDeductions,
    netPay,
  }
}

/**
 * Compute itemized earning line items by category:
 * - REG: Regular instructional hours at base hourly rate
 * - OVT: Overtime hours at 1.5x overtime multiplier
 * - PREP: Lesson preparation and curriculum hours at prep rate
 * - MEET: Staff meeting and professional development hours at meeting rate
 * - STIPEND: Optional flat stipend amount
 */
export function computeEarningBreakdown(params: {
  regularHours: number
  overtimeHours: number
  prepHours: number
  meetingHours?: number
  hourlyRate: number
  prepRate?: number
  meetingRate?: number
  overtimeRate?: number
  stipendPay?: number
}): {
  earnings: PayStubEarningItem[]
  totalHours: number
  grossPay: number
} {
  const regularHours = Math.max(0, params.regularHours || 0)
  const overtimeHours = Math.max(0, params.overtimeHours || 0)
  const prepHours = Math.max(0, params.prepHours || 0)
  const meetingHours = Math.max(0, params.meetingHours || 0)

  const hourlyRate = Math.max(0, params.hourlyRate || 0)
  const prepRate = params.prepRate !== undefined ? Math.max(0, params.prepRate) : hourlyRate
  const meetingRate = params.meetingRate !== undefined ? Math.max(0, params.meetingRate) : hourlyRate
  const overtimeRate =
    params.overtimeRate !== undefined
      ? Math.max(0, params.overtimeRate)
      : roundToCents(hourlyRate * 1.5)

  const stipendPay = Math.max(0, params.stipendPay || 0)

  const earnings: PayStubEarningItem[] = []

  // Always list regular hours even if 0, so pay stub is not empty
  const regularAmount = roundToCents(regularHours * hourlyRate)
  earnings.push({
    code: 'REG',
    description: 'Regular Instructional Hours (REG)',
    hours: roundToCents(regularHours),
    rate: roundToCents(hourlyRate),
    amount: regularAmount,
  })

  // Overtime hours
  if (overtimeHours > 0) {
    const overtimeAmount = roundToCents(overtimeHours * overtimeRate)
    earnings.push({
      code: 'OVT',
      description: 'Overtime Hours (OVT - 1.5x)',
      hours: roundToCents(overtimeHours),
      rate: roundToCents(overtimeRate),
      amount: overtimeAmount,
    })
  }

  // Lesson prep & planning hours
  if (prepHours > 0) {
    const prepAmount = roundToCents(prepHours * prepRate)
    earnings.push({
      code: 'PREP',
      description: 'Prep & Planning Hours (PREP)',
      hours: roundToCents(prepHours),
      rate: roundToCents(prepRate),
      amount: prepAmount,
    })
  }

  // Staff meeting & PD hours
  if (meetingHours > 0) {
    const meetingAmount = roundToCents(meetingHours * meetingRate)
    earnings.push({
      code: 'MEET',
      description: 'Staff Meeting & PD Hours (MEET)',
      hours: roundToCents(meetingHours),
      rate: roundToCents(meetingRate),
      amount: meetingAmount,
    })
  }

  // Optional stipend
  if (stipendPay > 0) {
    earnings.push({
      code: 'STIPEND',
      description: 'Educational Stipend / Role Allowance',
      hours: 0,
      rate: roundToCents(stipendPay),
      amount: roundToCents(stipendPay),
    })
  }

  const totalHours = roundToCents(regularHours + overtimeHours + prepHours + meetingHours)
  const grossPay = roundToCents(earnings.reduce((sum, item) => sum + item.amount, 0))

  return {
    earnings,
    totalHours,
    grossPay,
  }
}

/**
 * Generate a complete itemized employee pay stub from raw parameters.
 */
export function generatePayStub(params: {
  employee: PayStubEmployeeInfo
  period: PayStubPeriodInfo
  hours: {
    regularHours: number
    overtimeHours: number
    prepHours: number
    meetingHours?: number
  }
  rates: {
    hourlyRate: number
    prepRate?: number
    meetingRate?: number
    overtimeRate?: number
    stipendAmount?: number
  }
  school?: PayStubSchoolInfo
  withholdingRates?: Partial<PayStubWithholdingRates>
}): PayStub {
  const { employee, period, hours, rates, school = {}, withholdingRates } = params

  const { earnings, totalHours, grossPay } = computeEarningBreakdown({
    regularHours: hours.regularHours,
    overtimeHours: hours.overtimeHours,
    prepHours: hours.prepHours,
    meetingHours: hours.meetingHours,
    hourlyRate: rates.hourlyRate,
    prepRate: rates.prepRate,
    meetingRate: rates.meetingRate,
    overtimeRate: rates.overtimeRate,
    stipendPay: rates.stipendAmount,
  })

  const { deductions, totalDeductions, netPay } = calculateWithholdings(grossPay, withholdingRates)

  // Default payment date to 5 days after pay period end if not provided
  const paymentDate = period.paymentDate || deriveDefaultPaymentDate(period.endDate)

  const statementNumber = `PS-${period.startDate.replace(/-/g, '')}-${(employee.employeeId || employee.id).slice(-6).toUpperCase()}`

  const schoolName = school.name || 'Doodlepad Microschool'
  const schoolAddress = school.address || '100 Learning Way, Suite 200 • Austin, TX 78701'
  const verificationStatement =
    school.verificationLine ||
    'Employer Verification: Authorized by Doodlepad Microschool Administration. Funds remitted via Direct Deposit.'

  return {
    id: `stub-${employee.id}-${period.startDate}-${period.endDate}`,
    statementNumber,
    schoolName,
    schoolAddress,
    employeeId: employee.employeeId || employee.id,
    employeeName: employee.name,
    employeeRole: employee.role || 'Teacher Guide',
    employeeEmail: employee.email || undefined,
    adpAssociateOid: employee.adpAssociateOid || null,
    payPeriodStart: period.startDate,
    payPeriodEnd: period.endDate,
    paymentDate,
    payFrequency: period.cycleType ? period.cycleType.charAt(0).toUpperCase() + period.cycleType.slice(1) : 'Bi-Weekly',
    earnings,
    deductions,
    totalHours,
    grossPay,
    totalDeductions,
    netPay,
    verificationStatement,
    generatedAt: new Date().toISOString(),
  }
}

/**
 * Generate a complete itemized PayStub directly from an existing PayrollItem and pay period dates.
 */
export function generatePayStubFromPayrollItem(
  item: PayrollItem,
  options: {
    payPeriodStart: string
    payPeriodEnd: string
    paymentDate?: string
    cycleType?: string
    schoolName?: string
    schoolAddress?: string
    withholdingRates?: Partial<PayStubWithholdingRates>
    verificationLine?: string
  }
): PayStub {
  return generatePayStub({
    employee: {
      id: item.staff_id,
      employeeId: item.employee_id || item.staff_id,
      name: item.staff_name,
      role: item.role,
      email: item.email,
      adpAssociateOid: item.adp_associate_oid,
    },
    period: {
      startDate: options.payPeriodStart,
      endDate: options.payPeriodEnd,
      paymentDate: options.paymentDate,
      cycleType: options.cycleType,
    },
    hours: {
      regularHours: item.regular_hours,
      overtimeHours: item.overtime_hours,
      prepHours: item.prep_hours,
      meetingHours: item.meeting_hours,
    },
    rates: {
      hourlyRate: item.hourly_rate,
      prepRate: item.prep_rate,
      meetingRate: item.meeting_rate,
      overtimeRate: item.overtime_rate,
      stipendAmount: item.stipend_pay,
    },
    school: {
      name: options.schoolName,
      address: options.schoolAddress,
      verificationLine: options.verificationLine,
    },
    withholdingRates: options.withholdingRates,
  })
}

/**
 * Derive payment date: e.g. Friday following or 5 calendar days after period end.
 */
function deriveDefaultPaymentDate(endDateStr: string): string {
  try {
    const parts = endDateStr.split('-')
    if (parts.length === 3) {
      const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10))
      // Add 5 days
      d.setDate(d.getDate() + 5)
      const y = d.getFullYear()
      const m = String(d.getMonth() + 1).padStart(2, '0')
      const day = String(d.getDate()).padStart(2, '0')
      return `${y}-${m}-${day}`
    }
  } catch {
    // fallback
  }
  return endDateStr
}
