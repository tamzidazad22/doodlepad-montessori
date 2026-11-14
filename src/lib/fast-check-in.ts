/**
 * Domain logic and pure helpers for Morning Fast Check-In & Batch Attendance.
 *
 * Designed for high-velocity morning drop-off rush (7:30 AM - 8:30 AM),
 * cutting down on clicks while maintaining safety compliance (allergies and authorized pickups).
 */

export interface FastCheckInStudent {
  id: string
  first_name: string
  last_name: string
  grade_level?: string | null
  status?: string | null
  primary_guardian_name?: string | null
  primary_guardian_phone?: string | null
  secondary_guardian_name?: string | null
  secondary_guardian_phone?: string | null
  pickup_guardian?: string | null
  pickup_people?: Array<{ name: string; relationship?: string; phone?: string }>
  emergency_contacts?: Array<{ name: string; relationship?: string; phone: string }>
  allergies?: string | null
  medical_notes?: string | null
  medicalNotes?: string | null
  special_considerations?: string | null
  carries_epipen?: boolean | null
  carriesEpipen?: boolean | null
  epipen_location?: string | null
  epipenLocation?: string | null
  notes?: string | null
}

export type FastCheckInFilterType = 'pending' | 'all'

export interface GuardianPickupInfo {
  primaryGuardian: string | null
  primaryGuardianPhone: string | null
  authorizedPickupNames: string[]
  displaySummary: string
  hasAuthorizedAdults: boolean
}

export interface FastCheckInStats {
  checkedIn: number
  total: number
  pending: number
  counterText: string
}

type AttendanceMapLike =
  | Map<string, { check_in_at?: string | null; check_out_at?: string | null }>
  | Record<string, { check_in_at?: string | null; check_out_at?: string | null } | undefined>

/**
 * Determines whether a student has already been checked in today.
 */
export function isStudentCheckedIn(
  studentId: string,
  attendanceMap: AttendanceMapLike | null | undefined,
): boolean {
  if (!attendanceMap || !studentId) return false
  const row = attendanceMap instanceof Map ? attendanceMap.get(studentId) : attendanceMap[studentId]
  return Boolean(row?.check_in_at)
}

/**
 * Filters a student list down to only those not yet checked in.
 */
export function filterPendingStudents<T extends { id: string }>(
  students: T[],
  attendanceMap: AttendanceMapLike | null | undefined,
): T[] {
  if (!Array.isArray(students)) return []
  return students.filter((s) => !isStudentCheckedIn(s.id, attendanceMap))
}

/**
 * Searches and filters students for the fast check-in modal.
 * Searches first name, last name, full name, or grade level.
 */
export function filterFastCheckInStudents<T extends FastCheckInStudent>(
  students: T[],
  options: {
    query?: string
    filter?: FastCheckInFilterType
    attendanceMap: AttendanceMapLike | null | undefined
  },
): T[] {
  const { query = '', filter = 'pending', attendanceMap } = options
  const q = query.trim().toLowerCase()

  if (!Array.isArray(students)) return []

  return students.filter((s) => {
    // 1. Pending Check-In filter check
    if (filter === 'pending') {
      if (isStudentCheckedIn(s.id, attendanceMap)) {
        return false
      }
    }

    // 2. Search query check
    if (!q) return true

    const firstName = (s.first_name || '').toLowerCase()
    const lastName = (s.last_name || '').toLowerCase()
    const fullName = `${firstName} ${lastName}`.trim()
    const reversedFullName = `${lastName}, ${firstName}`.trim()
    const gradeLevel = (s.grade_level || '').toLowerCase().trim()
    const gradeLabel = gradeLevel ? `grade ${gradeLevel}` : ''

    return (
      firstName.includes(q) ||
      lastName.includes(q) ||
      fullName.includes(q) ||
      reversedFullName.includes(q) ||
      (gradeLevel.length > 0 && gradeLevel === q) ||
      (gradeLabel.length > 0 && gradeLabel.includes(q))
    )
  })
}

/**
 * Calculates the number of pending students eligible for batch check-in.
 */
export function calculateBatchCheckInCount<T extends { id: string }>(
  students: T[],
  attendanceMap: AttendanceMapLike | null | undefined,
): number {
  return filterPendingStudents(students, attendanceMap).length
}

/**
 * Extracts and formats guardian & authorized pickup verification details
 * so the teacher/operator can immediately verify the adult standing at the door.
 */
export function formatGuardianAndPickupInfo(
  student: FastCheckInStudent | null | undefined,
): GuardianPickupInfo {
  if (!student) {
    return {
      primaryGuardian: null,
      primaryGuardianPhone: null,
      authorizedPickupNames: [],
      displaySummary: 'No guardian or pickup on file',
      hasAuthorizedAdults: false,
    }
  }

  const primary = (student.primary_guardian_name || '').trim() || null
  const phone = (student.primary_guardian_phone || '').trim() || null

  const pickupSet = new Set<string>()

  // 1. Collect from pickup_people array
  if (Array.isArray(student.pickup_people)) {
    for (const p of student.pickup_people) {
      if (p && typeof p.name === 'string') {
        const trimmed = p.name.trim()
        if (trimmed && trimmed.toLowerCase() !== primary?.toLowerCase()) {
          pickupSet.add(trimmed)
        }
      }
    }
  }

  // 2. Collect from pickup_guardian string if different from primary
  if (student.pickup_guardian && typeof student.pickup_guardian === 'string') {
    const trimmed = student.pickup_guardian.trim()
    if (trimmed && trimmed.toLowerCase() !== primary?.toLowerCase()) {
      pickupSet.add(trimmed)
    }
  }

  // 3. Collect from secondary_guardian_name if different from primary
  if (student.secondary_guardian_name && typeof student.secondary_guardian_name === 'string') {
    const trimmed = student.secondary_guardian_name.trim()
    if (trimmed && trimmed.toLowerCase() !== primary?.toLowerCase()) {
      pickupSet.add(trimmed)
    }
  }

  const authorizedPickupNames = Array.from(pickupSet)
  const hasAuthorizedAdults = Boolean(primary || authorizedPickupNames.length > 0)

  let displaySummary = ''
  if (primary && authorizedPickupNames.length > 0) {
    displaySummary = `Guardian: ${primary} • Pickup: ${authorizedPickupNames.join(', ')}`
  } else if (primary) {
    displaySummary = `Guardian: ${primary}`
  } else if (authorizedPickupNames.length > 0) {
    displaySummary = `Pickup: ${authorizedPickupNames.join(', ')}`
  } else {
    displaySummary = 'No guardian or pickup on file'
  }

  return {
    primaryGuardian: primary,
    primaryGuardianPhone: phone,
    authorizedPickupNames,
    displaySummary,
    hasAuthorizedAdults,
  }
}

/**
 * Returns formatted live counter metrics: "N of Total students checked in today".
 */
export function getFastCheckInStats(totalStudents: number, checkedInCount: number): FastCheckInStats {
  const total = Math.max(0, totalStudents)
  const checkedIn = Math.min(total, Math.max(0, checkedInCount))
  const pending = Math.max(0, total - checkedIn)

  return {
    checkedIn,
    total,
    pending,
    counterText: `${checkedIn} of ${total} students checked in today`,
  }
}

/**
 * Extracts learner initials for quick door-side visual avatar identification.
 */
export function getStudentInitials(firstName?: string | null, lastName?: string | null): string {
  const f = (firstName || '').trim().charAt(0).toUpperCase()
  const l = (lastName || '').trim().charAt(0).toUpperCase()
  return `${f}${l}` || '?'
}
