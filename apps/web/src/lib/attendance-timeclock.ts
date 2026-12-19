/**
 * Pure domain rules, timezone rendering, validators, and CSV exports for
 * timestamped student attendance and staff time clock.
 */

export type CheckDirection = 'in' | 'out'

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused'

export const ROLL_CALL_STATUSES = ['present', 'tardy', 'absent', 'excused'] as const
export type RollCallStatus = (typeof ROLL_CALL_STATUSES)[number]

export function getRollCallStatus(row?: { status?: AttendanceStatus | null }): RollCallStatus | 'unrecorded' {
  if (!row || !row.status) return 'unrecorded'
  return row.status === 'late' ? 'tardy' : row.status
}

export type StudentAttendanceRow = {
  id?: string
  student_id: string
  school_id: string
  date: string
  status: AttendanceStatus | null
  notes?: string | null
  check_in_at?: string | null
  check_out_at?: string | null
  check_in_by?: string | null
  check_out_by?: string | null
  created_at?: string
  students?: {
    first_name: string
    last_name: string
    grade_level?: string | null
  }
}

export type StaffTimeEntryRow = {
  id?: string
  school_id: string
  staff_member_id: string
  clock_in_at: string
  clock_out_at?: string | null
  note?: string | null
  category?: string | null
  edited_by?: string | null
  edited_at?: string | null
  created_at?: string
  staff_members?: {
    id: string
    name: string | null
    email: string
    role?: string
  }
}

/** RFC-4180 compliant CSV string escaping */
export function escapeCsv(val: unknown): string {
  if (val === null || val === undefined) return ''
  const str = String(val)
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Today's date in the school's time zone, as yyyy-mm-dd.
 * Uses en-CA ISO order so sorting matches calendar chronology.
 */
export function schoolToday(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

/**
 * Format timestamp in school time zone, e.g. "8:45 AM"
 */
export function formatTimeInSchoolZone(iso: string | null | undefined, timeZone = 'America/New_York'): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date)
}

/**
 * Format timestamp with date in school time zone, e.g. "Nov 14, 2026, 8:45 AM"
 */
export function formatDateTimeInSchoolZone(iso: string | null | undefined, timeZone = 'America/New_York'): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date)
}

/**
 * Validate check direction is strictly 'in' or 'out'
 */
export function validateCheckDirection(direction: unknown): CheckDirection {
  if (direction === 'in' || direction === 'out') {
    return direction
  }
  throw new Error("Invalid check direction. Expected 'in' or 'out'.")
}

export type BuildStudentCheckParams = {
  existingRow?: Partial<StudentAttendanceRow> | null
  direction: unknown
  nowIso?: string
  actorId: string
  schoolId: string
  studentId: string
  date: string
}

export type StudentAttendanceMutation = {
  student_id: string
  school_id: string
  date: string
  status: AttendanceStatus
  check_in_at: string | null
  check_in_by: string | null
  check_out_at: string | null
  check_out_by: string | null
  notes: string | null
}

/**
 * Pure builder for student arrival or departure mutation.
 * - 'in': records check_in_at and check_in_by; promotes absent or unspecified status to 'present'.
 * - 'out': records check_out_at and check_out_by; validates out is not before in.
 */
export function buildStudentCheckMutation({
  existingRow,
  direction,
  nowIso = new Date().toISOString(),
  actorId,
  schoolId,
  studentId,
  date,
}: BuildStudentCheckParams): StudentAttendanceMutation {
  const dir = validateCheckDirection(direction)
  const existingIn = existingRow?.check_in_at || null
  const existingOut = existingRow?.check_out_at || null
  const currentStatus = existingRow?.status

  if (dir === 'in') {
    // If previously absent or not present, promote to present
    const status: AttendanceStatus =
      currentStatus === 'late' || currentStatus === 'excused' ? currentStatus : 'present'

    return {
      student_id: studentId,
      school_id: schoolId,
      date,
      status,
      check_in_at: nowIso,
      check_in_by: actorId,
      check_out_at: existingOut,
      check_out_by: existingRow?.check_out_by || null,
      notes: existingRow?.notes || null,
    }
  }

  // dir === 'out'
  if (existingIn && new Date(nowIso).getTime() < new Date(existingIn).getTime()) {
    throw new Error('Check-out time cannot be earlier than check-in time.')
  }

  const status: AttendanceStatus =
    currentStatus && currentStatus !== 'absent' ? currentStatus : 'present'

  return {
    student_id: studentId,
    school_id: schoolId,
    date,
    status,
    check_in_at: existingIn,
    check_in_by: existingRow?.check_in_by || null,
    check_out_at: nowIso,
    check_out_by: actorId,
    notes: existingRow?.notes || null,
  }
}

/**
 * Computes duration between clock_in and clock_out in minutes.
 * Returns null if clock_out is not set (shift still open).
 */
export function computeShiftDurationMinutes(
  clockInIso: string | null | undefined,
  clockOutIso: string | null | undefined,
): number | null {
  if (!clockInIso || !clockOutIso) return null
  const inMs = new Date(clockInIso).getTime()
  const outMs = new Date(clockOutIso).getTime()
  if (isNaN(inMs) || isNaN(outMs) || outMs < inMs) return null
  return Math.round((outMs - inMs) / (1000 * 60))
}

/**
 * Format duration into human readable string: e.g. "7h 45m", "45m", or "Active"
 */
export function formatShiftDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return 'Active'
  const hours = Math.floor(minutes / 60)
  const remainingMins = minutes % 60
  if (hours === 0) return `${remainingMins}m`
  if (remainingMins === 0) return `${hours}h`
  return `${hours}h ${remainingMins}m`
}

export type TimeEntryCorrectionInput = {
  clockInAt: string
  clockOutAt?: string | null
  note?: string | null
}

/**
 * Validates operator manual correction of a staff time clock entry.
 */
export function validateTimeEntryCorrection({
  clockInAt,
  clockOutAt,
  note,
}: TimeEntryCorrectionInput) {
  if (!clockInAt || typeof clockInAt !== 'string') {
    throw new Error('Clock-in time is required.')
  }
  const inDate = new Date(clockInAt)
  if (isNaN(inDate.getTime())) {
    throw new Error('Invalid clock-in timestamp.')
  }

  let validClockOut: string | null = null
  if (clockOutAt) {
    const outDate = new Date(clockOutAt)
    if (isNaN(outDate.getTime())) {
      throw new Error('Invalid clock-out timestamp.')
    }
    if (outDate.getTime() < inDate.getTime()) {
      throw new Error('Clock-out time cannot be earlier than clock-in time.')
    }
    validClockOut = outDate.toISOString()
  }

  const trimmedNote =
    typeof note === 'string' && note.trim().length > 0 ? note.trim().slice(0, 1000) : null

  return {
    clock_in_at: inDate.toISOString(),
    clock_out_at: validClockOut,
    note: trimmedNote,
  }
}

export type StudentCsvExportRow = {
  date: string
  student_name: string
  grade_level?: string | null
  grade_or_class?: string | null
  status: string
  check_in_at?: string | null
  check_out_at?: string | null
  notes?: string | null
}

/**
 * Export student attendance as RFC-4180 CSV
 */
export function exportStudentAttendanceCsv(rows: StudentCsvExportRow[], timeZone = 'America/New_York'): string {
  const headers = ['Date', 'Student Name', 'Grade/Class', 'Status', 'Check In', 'Check Out', 'Notes']
  const lines = [
    headers.map(escapeCsv).join(','),
    ...rows.map((row) =>
      [
        escapeCsv(row.date),
        escapeCsv(row.student_name),
        escapeCsv(row.grade_or_class || row.grade_level || ''),
        escapeCsv(row.status),
        escapeCsv(formatTimeInSchoolZone(row.check_in_at, timeZone)),
        escapeCsv(formatTimeInSchoolZone(row.check_out_at, timeZone)),
        escapeCsv(row.notes || ''),
      ].join(','),
    ),
  ]
  return lines.join('\r\n')
}

export type StaffCsvExportRow = {
  date: string
  staff_name: string
  role?: string | null
  clock_in_at: string
  clock_out_at?: string | null
  duration_minutes?: number | null
  note?: string | null
  edited?: boolean | string | null
}

/**
 * Export staff time clock entries as RFC-4180 CSV
 */
export function exportStaffTimeEntriesCsv(rows: StaffCsvExportRow[], timeZone = 'America/New_York'): string {
  const headers = ['Date', 'Staff Name', 'Role', 'Clock In', 'Clock Out', 'Duration (Hours)', 'Note', 'Edited']
  const lines = [
    headers.map(escapeCsv).join(','),
    ...rows.map((row) => {
      const durationMins =
        row.duration_minutes !== undefined
          ? row.duration_minutes
          : computeShiftDurationMinutes(row.clock_in_at, row.clock_out_at)
      const hoursStr =
        durationMins !== null && durationMins !== undefined ? (durationMins / 60).toFixed(2) : 'Active'
      const editedStr = row.edited ? 'Yes' : 'No'
      return [
        escapeCsv(row.date),
        escapeCsv(row.staff_name),
        escapeCsv(row.role || 'Staff'),
        escapeCsv(formatTimeInSchoolZone(row.clock_in_at, timeZone)),
        escapeCsv(formatTimeInSchoolZone(row.clock_out_at, timeZone)),
        escapeCsv(hoursStr),
        escapeCsv(row.note || ''),
        escapeCsv(editedStr),
      ].join(',')
    }),
  ]
  return lines.join('\r\n')
}

const CATEGORY_BADGE_COLORS: Record<string, string> = {
  admin: 'bg-blue-100 text-blue-800',
  farm: 'bg-lime-100 text-lime-800',
  media: 'bg-purple-100 text-purple-800',
  substitute: 'bg-orange-100 text-orange-800',
  professional_development: 'bg-indigo-100 text-indigo-800',
  teaching: 'bg-emerald-100 text-emerald-800',
  prep: 'bg-slate-100 text-slate-700',
  meeting: 'bg-amber-100 text-amber-800',
  field_trip: 'bg-teal-100 text-teal-800',
}

export function formatEntryCategory(note: string | null | undefined): string | null {
  if (!note) return null
  const match = note.match(/^\[Category:(\w+)\]/)
  return match ? match[1] : null
}

export function parseEntryCategory(entry: StaffTimeEntryRow): string | null {
  if (entry.category) return entry.category
  return formatEntryCategory(entry.note)
}

export function getCategoryBadgeColor(category: string | null | undefined): string {
  if (!category) return 'bg-slate-100 text-slate-700'
  return CATEGORY_BADGE_COLORS[category] ?? 'bg-slate-100 text-slate-700'
}

export function getCategoryLabel(category: string | null | undefined): string {
  if (!category) return 'Standard'
  const labels: Record<string, string> = {
    admin: 'Admin',
    farm: 'Farm',
    media: 'Media',
    substitute: 'Substitutes',
    professional_development: 'Professional Development',
    teaching: 'Teaching',
    prep: 'Prep',
    meeting: 'Meeting',
    field_trip: 'Field Trip',
  }
  return labels[category] ?? category
}

const TIME_ZONE_SHORT_NAMES: Record<string, string> = {
  'Eastern Standard Time': 'Eastern Time',
  'Eastern Daylight Time': 'Eastern Time',
  'Central Standard Time': 'Central Time',
  'Central Daylight Time': 'Central Time',
  'Mountain Standard Time': 'Mountain Time',
  'Mountain Daylight Time': 'Mountain Time',
  'Pacific Standard Time': 'Pacific Time',
  'Pacific Daylight Time': 'Pacific Time',
  'Alaska Standard Time': 'Alaska Time',
  'Alaska Daylight Time': 'Alaska Time',
  'Hawaii-Aleutian Standard Time': 'Hawaii Time',
  'Hawaii-Aleutian Daylight Time': 'Hawaii Time',
  'Atlantic Standard Time': 'Atlantic Time',
  'Atlantic Daylight Time': 'Atlantic Time',
}

/** Friendly name for a school time zone, e.g. "America/Toronto" becomes "Eastern Time". Never returns a raw IANA id. */
export function formatTimeZoneLabel(timeZone: string | null | undefined, now = new Date()): string {
  if (!timeZone) return 'school time'
  try {
    const name = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'long' })
      .formatToParts(now)
      .find((p) => p.type === 'timeZoneName')?.value
    if (name) return TIME_ZONE_SHORT_NAMES[name] ?? name
  } catch {
    // fall through to the generic label
  }
  return 'school time'
}
