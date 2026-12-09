/**
 * Turnkey Payroll CSV Export (Gusto, ADP Run, Wave / Sage)
 * 
 * Generates RFC-4180 compliant CSV files for microschool payroll integrations.
 */

import type { StaffTimesheet, TimeEntry } from './timesheets'

/**
 * Escapes a cell value according to RFC-4180:
 * Encloses the field in double quotes and escapes internal double quotes as "".
 */
export function escapeCsv(val: unknown): string {
  if (val === null || val === undefined) return '""'
  const str = String(val).replace(/"/g, '""')
  return `"${str}"`
}

/**
 * Splits a full name into First Name and Last Name.
 */
function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const trimmed = (fullName || '').trim()
  if (!trimmed) return { firstName: '', lastName: '' }
  const parts = trimmed.split(/\s+/)
  if (parts.length === 1) return { firstName: parts[0], lastName: '' }
  const lastName = parts.pop() || ''
  const firstName = parts.join(' ')
  return { firstName, lastName }
}

/**
 * Formats a number to 2 decimal places.
 */
function formatHours(hrs: number | undefined | null): string {
  if (hrs === undefined || hrs === null || isNaN(hrs)) return '0.00'
  return hrs.toFixed(2)
}

/**
 * Formats a currency amount to 2 decimal places.
 */
function formatCurrency(amount: number | undefined | null): string {
  if (amount === undefined || amount === null || isNaN(amount)) return '0.00'
  return amount.toFixed(2)
}

/**
 * Gusto Payroll CSV Export
 * Columns: Employee ID, First Name, Last Name, Regular Hours, Overtime Hours, Additional Earnings, Memo
 */
export function exportGustoPayrollCsv(timesheets: StaffTimesheet[]): string {
  const headers = [
    'Employee ID',
    'First Name',
    'Last Name',
    'Regular Hours',
    'Overtime Hours',
    'Additional Earnings',
    'Memo',
  ]

  const rows = timesheets.map((ts) => {
    const { firstName, lastName } = splitFullName(ts.staffName)
    const memo = `Pay Period ${ts.payPeriodStart} - ${ts.payPeriodEnd}`

    return [
      escapeCsv(ts.staffId),
      escapeCsv(firstName),
      escapeCsv(lastName),
      escapeCsv(formatHours(ts.regularHours)),
      escapeCsv(formatHours(ts.overtimeHours || 0)),
      escapeCsv('0.00'),
      escapeCsv(memo),
    ].join(',')
  })

  return [headers.map(escapeCsv).join(','), ...rows].join('\r\n')
}

export interface AdpExportOptions {
  companyCode?: string
  batchId?: string
}

/**
 * ADP Run Payroll CSV Export
 * Columns: Company Code, Batch ID, File #, Employee Name, Earnings Code, Hours, Rate
 */
export function exportAdpPayrollCsv(
  timesheets: StaffTimesheet[],
  options?: AdpExportOptions
): string {
  const companyCode = options?.companyCode || 'DOODLEPAD'
  const batchId = options?.batchId || 'BATCH01'

  const headers = [
    'Company Code',
    'Batch ID',
    'File #',
    'Employee Name',
    'Earnings Code',
    'Hours',
    'Rate',
  ]

  const rows: string[] = []

  for (const ts of timesheets) {
    const hourlyRate = ts.hourlyRate || 35
    const overtimeRate = ts.overtimeRate || Math.round(hourlyRate * 1.5 * 100) / 100

    // Regular earnings line
    rows.push(
      [
        escapeCsv(companyCode),
        escapeCsv(batchId),
        escapeCsv(ts.staffId),
        escapeCsv(ts.staffName),
        escapeCsv('REG'),
        escapeCsv(formatHours(ts.regularHours)),
        escapeCsv(formatCurrency(hourlyRate)),
      ].join(',')
    )

    // Overtime line if overtime hours > 0
    if ((ts.overtimeHours || 0) > 0) {
      rows.push(
        [
          escapeCsv(companyCode),
          escapeCsv(batchId),
          escapeCsv(ts.staffId),
          escapeCsv(ts.staffName),
          escapeCsv('OVT'),
          escapeCsv(formatHours(ts.overtimeHours)),
          escapeCsv(formatCurrency(overtimeRate)),
        ].join(',')
      )
    }
  }

  return [headers.map(escapeCsv).join(','), ...rows].join('\r\n')
}

export interface WaveExportOptions {
  defaultRate?: number
}

function formatCategoryLabel(category?: string): string {
  switch (category) {
    case 'teaching':
      return 'Teaching Session'
    case 'prep':
      return 'Lesson Prep'
    case 'meeting':
      return 'Staff Meeting'
    case 'field_trip':
      return 'Field Trip'
    default:
      return category ? category.charAt(0).toUpperCase() + category.slice(1) : 'General Hours'
  }
}

/**
 * Wave / Sage Payroll CSV Export
 * Columns: Date, Staff Name, Category, Hours, Total Pay, Notes
 */
export function exportWavePayrollCsv(
  timesheetsOrEntries: Array<StaffTimesheet | TimeEntry>,
  options?: WaveExportOptions
): string {
  const headers = ['Date', 'Staff Name', 'Category', 'Hours', 'Total Pay', 'Notes']
  const defaultRate = options?.defaultRate || 35
  const rows: string[] = []

  for (const item of timesheetsOrEntries) {
    if (!item) continue

    // Case 1: Individual TimeEntry
    if ('category' in item && 'date' in item && typeof item.hours === 'number') {
      const entry = item as TimeEntry
      const rate = entry.hourlyRate || defaultRate
      const totalPay = rate * entry.hours

      rows.push(
        [
          escapeCsv(entry.date),
          escapeCsv(entry.staffName || entry.staffId),
          escapeCsv(formatCategoryLabel(entry.category)),
          escapeCsv(formatHours(entry.hours)),
          escapeCsv(formatCurrency(totalPay)),
          escapeCsv(entry.notes || ''),
        ].join(',')
      )
      continue
    }

    // Case 2: StaffTimesheet with individual entries
    const ts = item as StaffTimesheet
    if (Array.isArray(ts.entries) && ts.entries.length > 0) {
      for (const entry of ts.entries) {
        const rate = entry.hourlyRate || ts.hourlyRate || defaultRate
        const totalPay = rate * entry.hours
        rows.push(
          [
            escapeCsv(entry.date || ts.payPeriodEnd),
            escapeCsv(entry.staffName || ts.staffName),
            escapeCsv(formatCategoryLabel(entry.category)),
            escapeCsv(formatHours(entry.hours)),
            escapeCsv(formatCurrency(totalPay)),
            escapeCsv(entry.notes || `Pay Period ${ts.payPeriodStart} - ${ts.payPeriodEnd}`),
          ].join(',')
        )
      }
      continue
    }

    // Case 3: StaffTimesheet summary row
    rows.push(
      [
        escapeCsv(ts.payPeriodEnd),
        escapeCsv(ts.staffName),
        escapeCsv('Staff Regular & Prep'),
        escapeCsv(formatHours(ts.totalHours)),
        escapeCsv(formatCurrency(ts.grossPay)),
        escapeCsv(`Pay Period ${ts.payPeriodStart} - ${ts.payPeriodEnd}`),
      ].join(',')
    )
  }

  return [headers.map(escapeCsv).join(','), ...rows].join('\r\n')
}
