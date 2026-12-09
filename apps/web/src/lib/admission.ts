// Admission: who owes a fee, and what the admission invoice looks like. Pure logic shared by the
// enrollment approval, the payment settlers and tests.
import { admissionFeeFor, type SchoolGrade } from './grades'

/** Days a family has to pay an admission fee before the invoice counts as overdue. */
export const ADMISSION_DUE_DAYS = 14

export type AdmissionStatus = 'pending_payment' | 'admitted'

export type ChildPlan = {
  /** Position of the child in the application. */
  index: number
  gradeId: string | null
  gradeName: string | null
  fee: number | null
  status: AdmissionStatus
}

/**
 * Decides, for each child about to be added, their grade and whether they owe a fee. A school
 * that has set up grades must place every child in one; a school without grades has no fees, so
 * its children are admitted straight away.
 */
export function planAdmissions(
  indices: number[],
  gradeIds: unknown,
  grades: Pick<SchoolGrade, 'id' | 'name' | 'admission_fee'>[],
): { ok: true; plans: ChildPlan[] } | { ok: false; error: string } {
  const chosen = Array.isArray(gradeIds) ? gradeIds : []
  const plans: ChildPlan[] = []
  for (const index of indices) {
    if (grades.length === 0) {
      plans.push({ index, gradeId: null, gradeName: null, fee: null, status: 'admitted' })
      continue
    }
    const rawChoice = chosen[index]
    const choiceStr = typeof rawChoice === 'string' ? rawChoice.trim() : ''
    const grade = grades.find(
      (g) =>
        g.id === rawChoice ||
        (choiceStr && g.name.toLowerCase().trim() === choiceStr.toLowerCase()),
    )
    if (!grade) return { ok: false, error: 'Choose a grade for each child.' }
    const fee = admissionFeeFor(grade)
    plans.push({
      index,
      gradeId: grade.id,
      gradeName: grade.name,
      fee,
      status: fee == null ? 'admitted' : 'pending_payment',
    })
  }
  return { ok: true, plans }
}

/** A calendar date (YYYY-MM-DD) some days later, with no time zone surprises. */
export function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/**
 * The invoice for one child's admission fee. `amount` is what the family pays; `list_amount` is
 * the fee before any discount, so a discount can later lower `amount` and fill `discount_amount`.
 */
export function admissionInvoiceRow(input: {
  schoolId: string
  familyId: string
  studentId: string
  parentEmail: string
  childName: string
  fee: number
  currency: string
  today: string
  now?: Date
}) {
  return {
    school_id: input.schoolId,
    family_id: input.familyId,
    student_id: input.studentId,
    parent_email: input.parentEmail.trim().toLowerCase(),
    kind: 'admission' as const,
    title: `Admission fee: ${input.childName}`,
    description: 'One-time fee to complete admission. Your child joins once it is paid.',
    amount: input.fee,
    list_amount: input.fee,
    discount_amount: 0,
    currency: input.currency.toUpperCase(),
    due_date: addDays(input.today, ADMISSION_DUE_DAYS),
    status: 'sent' as const,
    sent_at: (input.now ?? new Date()).toISOString(),
  }
}

/** Whether an invoice's payment should admit a child. */
export const isAdmissionInvoice = (invoice: { kind?: unknown; student_id?: unknown }) =>
  invoice.kind === 'admission' && typeof invoice.student_id === 'string' && invoice.student_id.length > 0
