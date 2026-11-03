import { childFieldError } from '@/lib/families'

const DATE = /^\d{4}-\d{2}-\d{2}$/

export type ChildInput = {
  first_name: string
  last_name: string
  grade_level: string | null
  date_of_birth: string | null
}

/** Cleans one child's fields. Returns an error message when the input cannot be saved. */
export function parseChild(raw: unknown): { child: ChildInput } | { error: string } {
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const error = childFieldError(body)
  if (error) return { error }
  const grade = typeof body.grade_level === 'string' ? body.grade_level.trim() : ''
  const dob = typeof body.date_of_birth === 'string' ? body.date_of_birth.trim() : ''
  if (grade.length > 30) return { error: 'The grade is too long.' }
  if (dob && (!DATE.test(dob) || Number.isNaN(Date.parse(dob))))
    return { error: 'Enter the date of birth as a valid date.' }
  return {
    child: {
      first_name: String(body.first_name).trim(),
      last_name: String(body.last_name).trim(),
      grade_level: grade || null,
      date_of_birth: dob || null,
    },
  }
}

export const MAX_CHILDREN_PER_FAMILY = 12
