// Pure rules for the learner profile a teacher sees.

export type RecordRow = {
  attendance: 'unknown' | 'present' | 'absent' | 'late' | 'excused'
}

export type AttendanceSummary = {
  present: number
  late: number
  absent: number
  excused: number
  /** Sessions where attendance was actually marked. */
  marked: number
}

/** Counts marked attendance. "Not marked" sessions are left out so they do not look like absences. */
export function attendanceSummary(records: RecordRow[]): AttendanceSummary {
  const summary = { present: 0, late: 0, absent: 0, excused: 0, marked: 0 }
  for (const record of records) {
    if (record.attendance === 'unknown') continue
    summary[record.attendance] += 1
    summary.marked += 1
  }
  return summary
}

/** Whole years between a yyyy-mm-dd birth date and `today`, or null when there is no valid date. */
export function ageFromBirthDate(birthDate: string | null | undefined, today: string) {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null
  const [by, bm, bd] = birthDate.split('-').map(Number)
  const [ty, tm, td] = today.split('-').map(Number)
  if (by > ty) return null
  let age = ty - by
  if (tm < bm || (tm === bm && td < bd)) age -= 1
  return age >= 0 && age < 120 ? age : null
}

const LABELS: Record<string, string> = {
  not_observed: 'Not observed',
  emerging: 'Emerging',
  developing: 'Developing',
  secure: 'Secure',
  not_started: 'Not started',
  in_progress: 'In progress',
  completed: 'Completed',
  present: 'Present',
  late: 'Late',
  absent: 'Absent',
  excused: 'Excused',
  unknown: 'Not marked',
}
export const recordLabel = (value: string) => LABELS[value] ?? value

/** Tests if an artifact or resource is an image (by mime type or filename extension/keyword). */
export function isImageArtifact(nameOrTitle: string, mediaType?: string | null): boolean {
  if (mediaType && mediaType.toLowerCase().startsWith('image/')) return true
  const lower = (nameOrTitle || '').toLowerCase()
  return (
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp') ||
    lower.endsWith('.gif') ||
    lower.endsWith('.svg') ||
    lower.includes('screenshot') ||
    lower.includes('photo') ||
    lower.includes('drawing')
  )
}

