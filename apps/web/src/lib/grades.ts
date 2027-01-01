// Grades and admission fees. Pure logic shared by the settings screen, the API and tests.

export const GRADE_NAME_MAX = 60
export const GRADE_FEE_MAX = 1_000_000

/** Suggested age ranges that a school can add from settings. */
export const STANDARD_GRADES = [
  'Nido (0-18m)',
  'Toddler (18m-3y)',
  'Primary (3-6y)',
  'Lower Elementary (6-9y)',
  'Upper Elementary (9-12y)',
  'Adolescent (12-15y)',
]

export type SchoolGrade = {
  id: string
  name: string
  sort_order: number
  /** One-time fee per child, or null when the grade has no admission fee. */
  admission_fee: number | null
  archived: boolean
}

/** Grades compare without regard to case or surrounding spaces: "Grade 3 " is "grade 3". */
export const gradeKey = (name: string) => name.trim().toLowerCase()

/** The school's grade that a typed name refers to, or null when there is none. */
export function matchGrade<T extends { name: string; archived?: boolean }>(
  grades: T[],
  name: string | null | undefined,
): T | null {
  const key = gradeKey(name ?? '')
  if (!key) return null
  return grades.find((g) => !g.archived && gradeKey(g.name) === key) ?? null
}

export const sortGrades = <T extends { sort_order: number; name: string }>(grades: T[]) =>
  [...grades].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))

/** The fee a child entering this grade owes, or null when admission is free. */
export function admissionFeeFor(grade: Pick<SchoolGrade, 'admission_fee'> | null | undefined) {
  const fee = grade?.admission_fee == null ? null : Number(grade.admission_fee)
  return fee != null && Number.isFinite(fee) && fee > 0 ? fee : null
}

/** Reads a money amount typed as "450" or "450.50". Empty means no fee. */
export function parseFee(value: unknown): { ok: true; fee: number | null } | { ok: false } {
  const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : ''
  if (!text) return { ok: true, fee: null }
  const fee = Number(text)
  if (!/^\d+(\.\d{1,2})?$/.test(text) || !(fee > 0) || fee >= GRADE_FEE_MAX) return { ok: false }
  return { ok: true, fee }
}

export type GradeInput = { name?: string; admission_fee?: number | null; archived?: boolean }

/**
 * Checks a grade sent from the settings screen. With `partial`, only the fields that are present
 * are returned, so an edit can change a fee without resending the name.
 */
export function parseGradeInput(
  raw: unknown,
  { partial = false }: { partial?: boolean } = {},
): { ok: true; value: GradeInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Send the age range details.' }
  const input = raw as Record<string, unknown>
  const value: GradeInput = {}
  if (!partial || 'name' in input) {
    const name = typeof input.name === 'string' ? input.name.trim().replace(/\s+/g, ' ') : ''
    if (!name) return { ok: false, error: 'Enter a name for the age range.' }
    if (name.length > GRADE_NAME_MAX)
      return { ok: false, error: `Use ${GRADE_NAME_MAX} characters or fewer for the age range name.` }
    value.name = name
  }
  if (!partial || 'admission_fee' in input) {
    const fee = parseFee(input.admission_fee)
    if (!fee.ok)
      return {
        ok: false,
        error: 'Enter the admission fee as an amount like 500 or 500.50, or leave it empty for no fee.',
      }
    value.admission_fee = fee.fee
  }
  if ('archived' in input) {
    if (typeof input.archived !== 'boolean') return { ok: false, error: 'Send archived as true or false.' }
    value.archived = input.archived
  }
  return { ok: true, value }
}

/** Standard grades the school does not have yet, so adding them twice never duplicates. */
export function missingStandardGrades(existing: { name: string }[]) {
  const have = new Set(existing.map((g) => gradeKey(g.name)))
  return STANDARD_GRADES.filter((name) => !have.has(gradeKey(name)))
}

/** A grade as a family or operator picks it when adding a child. */
export type GradeChoice = { id: string; name: string; admission_fee: number | null }

export function formatMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount)
  } catch {
    return `${amount.toFixed(2)} ${currency}`
  }
}

/** "Grade 3 · $450.00 admission fee", or "Grade 3 · no admission fee". */
export function gradeChoiceLabel(grade: GradeChoice, currency: string) {
  const fee = admissionFeeFor(grade)
  return `${grade.name} · ${fee == null ? 'no admission fee' : `${formatMoney(fee, currency)} admission fee`}`
}

/**
 * Reader-friendly grade label: "5th" or "5" becomes "5th grade", "K" becomes "Kindergarten",
 * "Pre-K" becomes "Pre-K". Names that already say "grade" or are not a plain grade are left as typed.
 */
export function formatGradeLabel(grade: string | number | null | undefined): string {
  const raw = String(grade ?? '').trim()
  if (!raw) return ''
  const key = raw.toLowerCase().replace(/\s+/g, '')
  if (key === 'k' || key === 'kindergarten') return 'Kindergarten'
  if (key === 'pre-k' || key === 'prek' || key === 'pk') return 'Pre-K'
  if (/grade|^(jk|sk)$/i.test(raw)) return raw
  const match = key.match(/^(\d{1,2})(st|nd|rd|th)?$/)
  if (!match) return raw
  const n = Number(match[1])
  const mod100 = n % 100
  const suffix = mod100 >= 11 && mod100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
  return `${n}${suffix} grade`
}
