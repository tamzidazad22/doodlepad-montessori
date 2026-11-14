// Pure domain logic for parent advance absence reporting.
// Kept dependency-free so it can be loaded directly in unit tests and reused
// on both the server (API routes) and the client (parent + teacher screens).

export type AdvanceAbsenceType = 'absence' | 'late_arrival' | 'early_pickup'

export type AdvanceAbsenceReason =
  | 'illness'
  | 'medical_appointment'
  | 'family_travel'
  | 'bereavement'
  | 'religious'
  | 'other'

export type AdvanceAbsenceStatus = 'acknowledged' | 'cancelled'

export interface AdvanceAbsence {
  id: string
  school_id: string
  student_id: string
  /** Inclusive first day the notice covers (YYYY-MM-DD). */
  start_date: string
  /** Inclusive last day the notice covers (YYYY-MM-DD). */
  end_date: string
  type: AdvanceAbsenceType
  reason: AdvanceAbsenceReason
  note: string
  status: AdvanceAbsenceStatus
  submitted_by_parent_name: string
  created_at?: string
}

/** Human labels + the default excused status a school would record for each reason. */
export const ABSENCE_REASONS: Record<
  AdvanceAbsenceReason,
  { label: string; badgeLabel: string; excused: boolean }
> = {
  illness: { label: 'Illness', badgeLabel: 'Out Sick', excused: true },
  medical_appointment: {
    label: 'Doctor Appointment',
    badgeLabel: 'Doctor Appt',
    excused: true,
  },
  family_travel: { label: 'Family Travel', badgeLabel: 'Travel', excused: false },
  bereavement: { label: 'Bereavement', badgeLabel: 'Bereavement', excused: true },
  religious: { label: 'Religious Observance', badgeLabel: 'Religious', excused: true },
  other: { label: 'Other', badgeLabel: 'Absence', excused: false },
}

/** Human labels for each kind of notice a family can file. */
export const ABSENCE_TYPES: Record<AdvanceAbsenceType, { label: string; shortLabel: string }> = {
  absence: { label: 'Full Day Absence', shortLabel: 'Absent' },
  late_arrival: { label: 'Late Arrival', shortLabel: 'Late' },
  early_pickup: { label: 'Early Pickup', shortLabel: 'Early Pickup' },
}

export const ABSENCE_TYPE_VALUES: AdvanceAbsenceType[] = [
  'absence',
  'late_arrival',
  'early_pickup',
]
export const ABSENCE_REASON_VALUES: AdvanceAbsenceReason[] = [
  'illness',
  'medical_appointment',
  'family_travel',
  'bereavement',
  'religious',
  'other',
]

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function toDateKey(value: string | null | undefined): string {
  if (!value) return ''
  return String(value).slice(0, 10)
}

/**
 * Whether a single calendar day (YYYY-MM-DD) falls inside the inclusive range a notice covers.
 * Cancelled notices never cover a day. Works for single-day and multi-day notices.
 */
export function isDateCoveredByAbsence(absence: AdvanceAbsence, dateStr: string): boolean {
  if (!absence || absence.status === 'cancelled') return false
  const day = toDateKey(dateStr)
  if (!DATE_PATTERN.test(day)) return false
  const start = toDateKey(absence.start_date)
  if (!start) return false
  // Fall back to a single-day notice when end_date is missing or malformed.
  let end = toDateKey(absence.end_date)
  if (!end || end < start) end = start
  return day >= start && day <= end
}

/**
 * The active notice for a specific child on a specific day, if any. When several notices overlap
 * the same day, a full-day absence wins over a late arrival or early pickup so staff see the
 * most significant status first.
 */
export function getStudentAdvanceNoticeForDate(
  notices: AdvanceAbsence[],
  studentId: string,
  dateStr: string,
): AdvanceAbsence | undefined {
  if (!Array.isArray(notices) || !studentId) return undefined
  const matches = notices.filter(
    (n) => n.student_id === studentId && isDateCoveredByAbsence(n, dateStr),
  )
  if (!matches.length) return undefined
  const priority: Record<AdvanceAbsenceType, number> = {
    absence: 0,
    early_pickup: 1,
    late_arrival: 2,
  }
  matches.sort((a, b) => (priority[a.type] ?? 9) - (priority[b.type] ?? 9))
  return matches[0]
}

/**
 * A compact badge descriptor for roll-call screens. Full-day absences are coloured by reason
 * (amber for illness, blue for medical), while late arrivals and early pickups are always blue.
 */
export function formatAbsenceNoticeBadge(notice: AdvanceAbsence): {
  label: string
  tone: 'amber' | 'blue' | 'gray'
} {
  if (notice.type === 'late_arrival') return { label: 'Late Arrival', tone: 'blue' }
  if (notice.type === 'early_pickup') return { label: 'Early Pickup', tone: 'blue' }

  const reason = ABSENCE_REASONS[notice.reason] ?? ABSENCE_REASONS.other
  let tone: 'amber' | 'blue' | 'gray' = 'gray'
  if (notice.reason === 'illness') tone = 'amber'
  else if (notice.reason === 'medical_appointment') tone = 'blue'
  return { label: reason.badgeLabel, tone }
}

export type AbsenceValidationResult =
  | { valid: true; value: Omit<AdvanceAbsence, 'id'> & { id?: string }; errors?: undefined }
  | { valid: false; errors: string[]; value?: undefined }

/** Validates and normalises a raw absence payload before it is written. */
export function validateAbsencePayload(raw: unknown): AbsenceValidationResult {
  const errors: string[] = []
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Payload must be a valid JSON object.'] }
  }
  const data = raw as Record<string, any>

  const studentId = typeof data.student_id === 'string' ? data.student_id.trim() : ''
  if (!studentId) errors.push('student_id is required.')

  const startDate = toDateKey(data.start_date)
  if (!DATE_PATTERN.test(startDate)) {
    errors.push('start_date must be a valid YYYY-MM-DD date.')
  }

  let endDate = toDateKey(data.end_date) || startDate
  if (!DATE_PATTERN.test(endDate)) {
    errors.push('end_date must be a valid YYYY-MM-DD date.')
  } else if (DATE_PATTERN.test(startDate) && endDate < startDate) {
    errors.push('end_date cannot be before start_date.')
  }

  const type = (data.type || 'absence') as AdvanceAbsenceType
  if (!ABSENCE_TYPE_VALUES.includes(type)) {
    errors.push(`type must be one of: ${ABSENCE_TYPE_VALUES.join(', ')}.`)
  }

  const reason = (data.reason || 'other') as AdvanceAbsenceReason
  if (!ABSENCE_REASON_VALUES.includes(reason)) {
    errors.push(`reason must be one of: ${ABSENCE_REASON_VALUES.join(', ')}.`)
  }

  if (errors.length > 0) return { valid: false, errors }

  const value: Omit<AdvanceAbsence, 'id'> & { id?: string } = {
    school_id: typeof data.school_id === 'string' ? data.school_id.trim() : '',
    student_id: studentId,
    start_date: startDate,
    end_date: endDate,
    type,
    reason,
    note: typeof data.note === 'string' ? data.note.trim().slice(0, 2000) : '',
    status: data.status === 'cancelled' ? 'cancelled' : 'acknowledged',
    submitted_by_parent_name:
      typeof data.submitted_by_parent_name === 'string'
        ? data.submitted_by_parent_name.trim().slice(0, 200)
        : '',
  }
  if (typeof data.id === 'string' && data.id.trim()) value.id = data.id.trim()
  return { valid: true, value }
}

// ---------------------------------------------------------------------------
// In-memory fallback store — used when the advance_absences table has not been
// migrated yet so server code degrades gracefully instead of crashing.
// ---------------------------------------------------------------------------
const inMemoryAbsences: AdvanceAbsence[] = []

export interface InMemoryAbsenceFilter {
  schoolId?: string | null
  studentId?: string | null
  studentIds?: string[] | null
  date?: string | null
  includeCancelled?: boolean
}

export function getInMemoryAbsences(filter: InMemoryAbsenceFilter = {}): AdvanceAbsence[] {
  return inMemoryAbsences.filter((a) => {
    if (filter.schoolId && a.school_id && a.school_id !== filter.schoolId) return false
    if (filter.studentId && a.student_id !== filter.studentId) return false
    if (filter.studentIds && !filter.studentIds.includes(a.student_id)) return false
    if (!filter.includeCancelled && a.status === 'cancelled') return false
    if (filter.date && !isDateCoveredByAbsence(a, filter.date)) return false
    return true
  })
}

export function saveInMemoryAbsence(absence: AdvanceAbsence): AdvanceAbsence {
  const idx = inMemoryAbsences.findIndex((a) => a.id === absence.id)
  if (idx === -1) inMemoryAbsences.unshift(absence)
  else inMemoryAbsences[idx] = absence
  return absence
}

export function deleteInMemoryAbsence(id: string): boolean {
  const idx = inMemoryAbsences.findIndex((a) => a.id === id)
  if (idx === -1) return false
  inMemoryAbsences.splice(idx, 1)
  return true
}

/** Test-only helper to reset the in-memory store between cases. */
export function __clearInMemoryAbsences(): void {
  inMemoryAbsences.length = 0
}
