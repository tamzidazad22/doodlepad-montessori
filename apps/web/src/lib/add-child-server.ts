import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { admissionInvoiceRow, planAdmissions, type AdmissionStatus } from '@/lib/admission'
import type { ChildInput } from '@/lib/family-input'
import { toGrade } from '@/lib/grades-server'
import { emailInvoices } from '@/lib/invoice-mail-server'
import { schoolToday } from '@/lib/recurring-billing'
import { draftFirstInvoice } from '@/lib/recurring-billing-server'
import { DEFAULT_CURRENCY, DEFAULT_TIME_ZONE, isValidTimeZone } from '@/lib/school-settings'

export type AddedChild =
  | { ok: true; student: Record<string, unknown>; status: AdmissionStatus; invoiceId: string | null }
  | { ok: false; error: string; status: number }

/**
 * Adds a child to a family after enrollment, by whoever is allowed to (the school or the parent).
 * This is the one way a child is added outside the enrollment form, so the admission fee cannot be
 * skipped: when the school has grades the child needs one, and a grade with a fee leaves the child
 * pending payment with an admission invoice. A school without grades admits straight away.
 */
export async function addChildToFamily(
  admin: SupabaseClient,
  input: {
    schoolId: string
    family: { id: string; email: string; user_id?: string | null }
    child: ChildInput & Record<string, unknown>
    gradeId: string | null
    origin: string
  },
): Promise<AddedChild> {
  const { data: gradeRows, error: gradeError } = await admin
    .from('school_grades')
    .select('id,name,sort_order,admission_fee,archived')
    .eq('school_id', input.schoolId)
    .eq('archived', false)
  // A missing table means the admission update has not run: no grades, no fees.
  if (gradeError && !['42P01', 'PGRST205'].includes(gradeError.code ?? ''))
    return { ok: false, error: 'The grades could not be checked. Try again.', status: 503 }
  const gradeList = (gradeRows ?? []).map(toGrade)
  let effectiveGradeId = input.gradeId
  if (
    (!effectiveGradeId || !gradeList.some((g) => g.id === effectiveGradeId)) &&
    input.child.grade_level &&
    gradeList.length > 0
  ) {
    const normalized = input.child.grade_level.trim().toLowerCase()
    const match = gradeList.find(
      (g) =>
        g.id === input.child.grade_level ||
        g.name.trim().toLowerCase() === normalized ||
        g.name.trim().toLowerCase().replace(/[^a-z0-9]/g, '') ===
          normalized.replace(/[^a-z0-9]/g, ''),
    )
    if (match) effectiveGradeId = match.id
  }
  const planned = planAdmissions([0], [effectiveGradeId], gradeList)
  if (!planned.ok) return { ok: false, error: planned.error, status: 400 }
  const plan = planned.plans[0]

  const { data: student, error } = await admin
    .from('students')
    .insert({
      ...input.child,
      school_id: input.schoolId,
      family_id: input.family.id,
      status: 'active',
      ...(plan.gradeId
        ? {
            grade_id: plan.gradeId,
            grade_level: plan.gradeName,
            admission_status: plan.status,
            admitted_at: plan.status === 'admitted' ? new Date().toISOString() : null,
          }
        : {}),
    })
    .select('*')
    .single()
  if (error || !student) return { ok: false, error: 'The child could not be added.', status: 500 }

  let invoiceId: string | null = null
  if (plan.fee != null) {
    const { data: profile } = await admin
      .from('schools')
      .select('currency,time_zone')
      .eq('id', input.schoolId)
      .maybeSingle()
    const zone = isValidTimeZone(profile?.time_zone) ? profile.time_zone : DEFAULT_TIME_ZONE
    const { data: invoice, error: invoiceError } = await admin
      .from('invoices')
      .insert(
        admissionInvoiceRow({
          schoolId: input.schoolId,
          familyId: input.family.id,
          studentId: student.id as string,
          parentEmail: input.family.email,
          childName: `${input.child.first_name} ${input.child.last_name}`,
          fee: plan.fee,
          currency: String(profile?.currency || DEFAULT_CURRENCY),
          today: schoolToday(zone),
        }),
      )
      .select('id')
      .single()
    if (invoiceError || !invoice) {
      // Never leave a child waiting on a fee that was not invoiced.
      await admin.from('students').delete().eq('id', student.id)
      return { ok: false, error: 'The child could not be added. Nothing was changed. Try again.', status: 500 }
    }
    invoiceId = invoice.id as string
    if (input.family.user_id)
      await emailInvoices(admin, input.schoolId, [invoiceId], 'new', input.origin).catch(() => null)
  } else {
    // A family added before its children has no tuition draft yet; this makes the first one.
    await draftFirstInvoice(admin, input.schoolId, input.family.id).catch(() => 0)
  }
  if (plan.status !== 'pending_payment') {
    const { autoProvisionStudentAccount } = await import('@/lib/auth/student-login-server')
    await autoProvisionStudentAccount(admin, {
      studentId: student.id as string,
      schoolId: input.schoolId,
      firstName: String(input.child.first_name ?? ''),
      lastName: String(input.child.last_name ?? ''),
      createdBy: input.family.user_id ?? null,
    }).catch((err) => {
      console.error('[addChildToFamily] Student auto-provisioning error:', err)
      return null
    })
  }
  return { ok: true, student, status: plan.status, invoiceId }
}
