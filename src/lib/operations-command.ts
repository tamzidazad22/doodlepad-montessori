import type { StaffTimesheet } from './timesheets'

export interface AttendancePresenceStats {
  totalActive: number
  presentCount: number
  checkedInNow: number
  checkedOut: number
  presencePercentage: number
  presenceLabel: string
}

export interface AttendanceRecordInput {
  student_id?: string
  status?: string | null
  check_in_at?: string | null
  check_out_at?: string | null
}

/**
 * Calculates live door presence metrics for today:
 * - Checked in now: check_in_at IS NOT NULL && check_out_at IS NULL
 * - Checked out: check_out_at IS NOT NULL
 * - Total present: checked in, checked out, or status 'present' / 'late'
 * - Presence percentage: (presentCount / totalActive) * 100 rounded to integer, bounded [0, 100]
 */
export function calculateAttendancePresenceStats({
  totalActive,
  attendanceRows = [],
}: {
  totalActive: number
  attendanceRows: AttendanceRecordInput[]
}): AttendancePresenceStats {
  const safeTotal = Math.max(0, totalActive)

  let checkedInNow = 0
  let checkedOut = 0
  const presentStudentIds = new Set<string>()

  for (let i = 0; i < attendanceRows.length; i++) {
    const row = attendanceRows[i]
    const hasIn = Boolean(row.check_in_at)
    const hasOut = Boolean(row.check_out_at)
    const isPresentStatus = row.status === 'present' || row.status === 'late'
    const studentKey = row.student_id || `idx-${i}`

    if (hasIn && !hasOut) {
      checkedInNow++
    }
    if (hasOut) {
      checkedOut++
    }
    if (hasIn || hasOut || isPresentStatus) {
      presentStudentIds.add(studentKey)
    }
  }

  const presentCount = presentStudentIds.size
  const presencePercentage =
    safeTotal > 0 ? Math.min(100, Math.max(0, Math.round((presentCount / safeTotal) * 100))) : 0

  return {
    totalActive: safeTotal,
    presentCount,
    checkedInNow,
    checkedOut,
    presencePercentage,
    presenceLabel: `${presentCount} / ${safeTotal} students present today`,
  }
}

export interface SafetyGuardianComplianceInput {
  families: Array<{
    id?: string
    name?: string
    secondary_parent_name?: string | null
    secondary_guardian_name?: string | null
  }>
  studentsMissingEmergencyContactsCount: number
}

export interface SafetyGuardianComplianceResult {
  totalFamilies: number
  familiesWithSecondaryGuardian: number
  missingEmergencyContactsCount: number
  compliancePercentage: number
}

/**
 * Safety & guardian compliance calculations:
 * - Count of families with secondary guardian/parent on file
 * - Count of students missing emergency contacts
 */
export function calculateSafetyGuardianCompliance({
  families = [],
  studentsMissingEmergencyContactsCount = 0,
}: SafetyGuardianComplianceInput): SafetyGuardianComplianceResult {
  const totalFamilies = families.length
  let familiesWithSecondaryGuardian = 0

  for (const f of families) {
    const secondary = (f.secondary_parent_name || f.secondary_guardian_name || '').trim()
    if (secondary.length > 0) {
      familiesWithSecondaryGuardian++
    }
  }

  const compliancePercentage =
    totalFamilies > 0
      ? Math.min(100, Math.max(0, Math.round((familiesWithSecondaryGuardian / totalFamilies) * 100)))
      : 100

  return {
    totalFamilies,
    familiesWithSecondaryGuardian,
    missingEmergencyContactsCount: Math.max(0, studentsMissingEmergencyContactsCount),
    compliancePercentage,
  }
}

export interface PrePayrollAuditInput {
  timesheets: StaffTimesheet[]
  openShifts?:
    | Array<{ id: string; staff_member_id?: string; clock_in_at?: string; clock_out_at?: string | null }>
    | number
}

export interface PrePayrollAuditResult {
  overtimeStaffCount: number
  openShiftsCount: number
  hasOpenShifts: boolean
  status: 'clear' | 'review_required'
  badgeLabel: 'Audit Clear' | 'Review Required'
  badgeVariant: 'green' | 'amber'
  warningMessage: string | null
}

/**
 * Pre-payroll audit rules:
 * - Number of staff members with overtime (>40 hrs across period)
 * - Detects open shifts (unclosed time entries)
 * - Returns "Audit Clear" (green) when all shifts are closed and overtime is 0,
 *   or "Review Required" (amber) when open shifts or overtime are detected.
 * - Generates warning banner when open shifts are detected.
 */
export function calculatePrePayrollAudit({
  timesheets = [],
  openShifts = 0,
}: PrePayrollAuditInput): PrePayrollAuditResult {
  const openShiftsCount =
    typeof openShifts === 'number'
      ? Math.max(0, openShifts)
      : Array.isArray(openShifts)
        ? openShifts.filter((s) => !s.clock_out_at).length
        : 0

  const hasOpenShifts = openShiftsCount > 0

  let overtimeStaffCount = 0
  for (const ts of timesheets) {
    const hasOtHours = typeof ts.overtimeHours === 'number' && ts.overtimeHours > 0
    const exceedsForty = typeof ts.totalHours === 'number' && ts.totalHours > 40
    if (hasOtHours || exceedsForty) {
      overtimeStaffCount++
    }
  }

  const reviewRequired = hasOpenShifts || overtimeStaffCount > 0
  const status: 'clear' | 'review_required' = reviewRequired ? 'review_required' : 'clear'

  return {
    overtimeStaffCount,
    openShiftsCount,
    hasOpenShifts,
    status,
    badgeLabel: status === 'clear' ? 'Audit Clear' : 'Review Required',
    badgeVariant: status === 'clear' ? 'green' : 'amber',
    warningMessage: hasOpenShifts
      ? 'Attention: Open shifts detected. Verify all staff have clocked out before finalizing payroll.'
      : null,
  }
}

export interface SecondaryGuardianProfileInput {
  secondary_parent_name?: string | null
  secondary_guardian_name?: string | null
  secondary_parent_email?: string | null
  secondary_guardian_email?: string | null
  secondary_parent_phone?: string | null
  secondary_guardian_phone?: string | null
}

export interface SecondaryGuardianPickupStatus {
  hasSecondary: boolean
  name: string | null
  email: string | null
  phone: string | null
  isAuthorized: boolean
  badge: 'Authorized for Pickup' | null
  badgeLabel: 'Authorized for Pickup' | null
  note: string | null
  fallbackNote: string | null
}

/**
 * Household 360 & Authorized Pickup details for secondary guardian:
 * - Dedicated badge: "Authorized for Pickup" with contact phone and email
 * - If no secondary guardian: actionable note "No secondary pickup guardian on file. Add secondary contact."
 */
export function formatSecondaryGuardianPickup(
  guardian: SecondaryGuardianProfileInput | null | undefined,
): SecondaryGuardianPickupStatus {
  const name = (guardian?.secondary_parent_name || guardian?.secondary_guardian_name || '').trim() || null
  const email = (guardian?.secondary_parent_email || guardian?.secondary_guardian_email || '').trim() || null
  const phone = (guardian?.secondary_parent_phone || guardian?.secondary_guardian_phone || '').trim() || null

  const hasSecondary = Boolean(name)

  if (hasSecondary) {
    return {
      hasSecondary: true,
      name,
      email,
      phone,
      isAuthorized: true,
      badge: 'Authorized for Pickup',
      badgeLabel: 'Authorized for Pickup',
      note: null,
      fallbackNote: null,
    }
  }

  return {
    hasSecondary: false,
    name: null,
    email: null,
    phone: null,
    isAuthorized: false,
    badge: null,
    badgeLabel: null,
    note: 'No secondary pickup guardian on file. Add secondary contact.',
    fallbackNote: 'No secondary pickup guardian on file. Add secondary contact.',
  }
}
