/**
 * Domain helpers and pure computations for advanced operator / school admin functionalities:
 * - Emergency Headcount & Evacuation Roll Call
 * - Stale Shift Detection & 1-Tap Close
 * - Fast Roster Batch Check-In
 */

export interface StudentInput {
  id: string
  first_name?: string | null
  last_name?: string | null
  name?: string | null
  grade_level?: string | null
  grade?: string | null
  className?: string | null
  class_name?: string | null
  primary_guardian_name?: string | null
  primary_guardian_phone?: string | null
  parent_name?: string | null
  parent_phone?: string | null
  secondary_guardian_name?: string | null
  secondary_guardian_phone?: string | null
  pickup_guardian?: string | null
  pickup_people?: Array<{ name: string; relationship?: string; phone?: string }> | null
  emergency_contacts?: Array<{ name: string; relationship?: string; phone?: string }> | null
  emergencyContacts?: Array<{ name: string; relationship?: string; phone?: string }> | null
  [key: string]: unknown
}

export interface AttendanceInput {
  student_id: string
  check_in_at?: string | null
  check_out_at?: string | null
  status?: string | null
  [key: string]: unknown
}

export interface StaffTimeEntryInput {
  id?: string
  staff_member_id?: string
  staffMemberId?: string
  school_member_id?: string
  clock_in_at: string
  clock_out_at?: string | null
  [key: string]: unknown
}

export interface StaffMemberInput {
  id: string
  name?: string | null
  email?: string | null
  role?: string | null
  [key: string]: unknown
}

export interface EmergencyHeadcountStudent {
  id: string
  student_id: string
  name: string
  first_name: string
  last_name: string
  grade_level: string
  className: string
  primaryGuardianName: string
  primaryGuardianPhone: string
  primary_guardian_name?: string
  primary_guardian_phone?: string
  pickupGuardian: string
  pickupGuardianPhone: string
  pickup_guardian?: string
  checkInAt: string
  check_in_at?: string
  emergencyContacts: Array<{ name: string; relationship?: string; phone?: string }>
  [key: string]: unknown
}

export interface EmergencyHeadcountStaff {
  id: string
  staffMemberId: string
  name: string
  email: string
  role: string
  clockInAt: string
  clock_in_at?: string
  [key: string]: unknown
}

export interface EmergencyHeadcountResult {
  totalCount: number
  studentsOnSite: EmergencyHeadcountStudent[]
  staffOnSite: EmergencyHeadcountStaff[]
  timestamp: string
}

/**
 * Calculates real-time on-site emergency headcount for evacuation roll calls:
 * - studentsOnSite: active students with check_in_at IS NOT NULL && check_out_at IS NULL
 * - staffOnSite: staff members with clock_in_at IS NOT NULL && clock_out_at IS NULL
 * - totalCount: sum of students and staff on campus
 */
export function calculateEmergencyHeadcount(
  students: StudentInput[] = [],
  attendance: AttendanceInput[] = [],
  staffTimeEntries: StaffTimeEntryInput[] = [],
  staffMembers: StaffMemberInput[] = [],
  now = new Date(),
): EmergencyHeadcountResult {
  const studentMap = new Map<string, StudentInput>()
  for (const s of students) {
    if (s && s.id) {
      studentMap.set(s.id, s)
    }
  }

  const staffMap = new Map<string, StaffMemberInput>()
  for (const st of staffMembers) {
    if (st && st.id) {
      staffMap.set(st.id, st)
    }
  }

  // Filter attendance for students currently on site (checked in, not checked out)
  const studentsOnSite: EmergencyHeadcountStudent[] = []
  for (const att of attendance) {
    if (att && att.check_in_at && !att.check_out_at) {
      const student = studentMap.get(att.student_id)
      const firstName = student?.first_name || ''
      const lastName = student?.last_name || ''
      const computedName = `${firstName} ${lastName}`.trim() || student?.name || 'Student'
      const grade = student?.grade_level || student?.grade || ''
      const className = student?.className || student?.class_name || ''

      const primaryName = student?.primary_guardian_name || student?.parent_name || ''
      const primaryPhone = student?.primary_guardian_phone || student?.parent_phone || ''

      const pickupName =
        student?.secondary_guardian_name ||
        student?.pickup_guardian ||
        student?.pickup_people?.[0]?.name ||
        ''
      const pickupPhone =
        student?.secondary_guardian_phone ||
        student?.pickup_people?.[0]?.phone ||
        ''

      const contacts =
        student?.emergency_contacts ||
        student?.emergencyContacts ||
        []

      studentsOnSite.push({
        ...(student || {}),
        id: att.student_id,
        student_id: att.student_id,
        name: computedName,
        first_name: firstName,
        last_name: lastName,
        grade_level: grade,
        className,
        primaryGuardianName: primaryName,
        primaryGuardianPhone: primaryPhone,
        primary_guardian_name: primaryName,
        primary_guardian_phone: primaryPhone,
        pickupGuardian: pickupName,
        pickupGuardianPhone: pickupPhone,
        pickup_guardian: pickupName,
        checkInAt: att.check_in_at,
        check_in_at: att.check_in_at,
        emergencyContacts: contacts,
      })
    }
  }

  // Filter staff time entries for staff currently on duty (clocked in, not clocked out)
  const staffOnSite: EmergencyHeadcountStaff[] = []
  for (const entry of staffTimeEntries) {
    if (entry && entry.clock_in_at && !entry.clock_out_at) {
      const memberId =
        entry.staff_member_id ||
        entry.staffMemberId ||
        entry.school_member_id ||
        entry.id ||
        ''
      const member = staffMap.get(memberId)

      staffOnSite.push({
        ...(member || {}),
        id: entry.id || memberId,
        staffMemberId: memberId,
        name: member?.name || member?.email || 'Staff Guide',
        email: member?.email || '',
        role: member?.role || 'Staff',
        clockInAt: entry.clock_in_at,
        clock_in_at: entry.clock_in_at,
      })
    }
  }

  return {
    totalCount: studentsOnSite.length + staffOnSite.length,
    studentsOnSite,
    staffOnSite,
    timestamp: now instanceof Date ? now.toISOString() : new Date(now).toISOString(),
  }
}

/**
 * Checks whether an open shift is stale (open for >= thresholdHours, default 10 hours).
 */
export function isStaleShift(
  clockInIso: string | null | undefined,
  thresholdHours = 10,
  now: Date | string = new Date(),
): boolean {
  if (!clockInIso || typeof clockInIso !== 'string') return false
  const inMs = new Date(clockInIso).getTime()
  if (isNaN(inMs)) return false

  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime()
  if (isNaN(nowMs)) return false

  const elapsedMs = nowMs - inMs
  const thresholdMs = thresholdHours * 60 * 60 * 1000
  return elapsedMs >= thresholdMs
}

export interface BulkStudentCheckInMutation {
  student_id: string
  school_id: string
  date: string
  status: 'present'
  check_in_at: string
  check_in_by: string
  check_out_at: null
  check_out_by: null
  notes: null
}

/**
 * Builds an array of attendance mutation records for fast batch check-in,
 * stamping status='present', check_in_at=nowIso, check_in_by=actorId.
 */
export function buildBulkStudentCheckInMutation(
  studentIds: string[] = [],
  schoolId: string,
  actorId: string,
  nowIso = new Date().toISOString(),
  date?: string,
): BulkStudentCheckInMutation[] {
  const targetDate = date || nowIso.split('T')[0]
  return studentIds.map((studentId) => ({
    student_id: studentId,
    school_id: schoolId,
    date: targetDate,
    status: 'present' as const,
    check_in_at: nowIso,
    check_in_by: actorId,
    check_out_at: null,
    check_out_by: null,
    notes: null,
  }))
}

/**
 * Suggests an automatic shift end timestamp for stale shift closure.
 * Defaults to 5:00 PM on the shift's date, or (clockIn + 8 hours), whichever makes more sense.
 */
export function suggestShiftEndTime(
  clockInIso: string,
  targetHour = 17, // 5:00 PM
): string {
  const inDate = new Date(clockInIso)
  if (isNaN(inDate.getTime())) return new Date().toISOString()

  const suggested = new Date(inDate)
  suggested.setHours(targetHour, 0, 0, 0)

  // If clock-in was after targetHour, suggest 8 hours after clock-in
  if (suggested.getTime() <= inDate.getTime()) {
    return new Date(inDate.getTime() + 8 * 60 * 60 * 1000).toISOString()
  }

  return suggested.toISOString()
}
