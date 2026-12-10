import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isAdmissionInvoice } from '@/lib/admission'
import { admissionConfirmedEmail } from '@/lib/email-templates'
import { sendEmail } from '@/lib/email'
import { closeCheckout } from '@/lib/close-checkout'
import { draftFirstInvoice } from '@/lib/recurring-billing-server'
import { getSchoolProfile } from '@/lib/school-profile'
import { siteOrigin } from '@/lib/site-origin'

/** Where email links point when no request is at hand (a Stripe webhook): the configured site. */
const fallbackOrigin = () =>
  siteOrigin(
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : 'http://localhost:3000',
  )

type Result = { ok: true; changed: boolean } | { ok: false; error: string; status: number }

/**
 * Admits a child who is waiting on their fee. Safe to call twice: only a child still pending is
 * changed, so a retried webhook or a double click does nothing the second time. Admitting starts
 * the family's tuition (if the school bills it) and tells the parent.
 */
export async function admitStudent(
  admin: SupabaseClient,
  input: { schoolId: string; studentId: string; note?: string | null; origin?: string },
): Promise<Result> {
  const now = new Date().toISOString()
  const { data, error } = await admin
    .from('students')
    .update({
      admission_status: 'admitted',
      admitted_at: now,
      admission_note: input.note ?? null,
    })
    .eq('id', input.studentId)
    .eq('school_id', input.schoolId)
    .eq('admission_status', 'pending_payment')
    .select('id,first_name,preferred_name,family_id')
    .maybeSingle()
  if (error) return { ok: false, error: 'The child could not be admitted. Try again.', status: 500 }
  if (!data) return { ok: true, changed: false }

  // Everything after the admission itself is best effort: the child is in, whatever happens here.
  const familyId = data.family_id as string | null

  // Auto-provision student login if not already done.
  try {
    const { autoProvisionStudentAccount } = await import('@/lib/auth/student-login-server')
    const { data: existing } = await admin
      .from('student_accounts')
      .select('student_id')
      .eq('student_id', input.studentId)
      .maybeSingle()
    if (!existing) {
      const { data: studentRow } = await admin
        .from('students')
        .select('first_name,last_name')
        .eq('id', input.studentId)
        .maybeSingle()
      if (studentRow) {
        await autoProvisionStudentAccount(admin, {
          studentId: input.studentId,
          schoolId: input.schoolId,
          firstName: String(studentRow.first_name ?? ''),
          lastName: String(studentRow.last_name ?? ''),
          createdBy: null,
        })
      }
    }
  } catch (err) {
    console.error('[admitStudent] Student auto-provisioning error:', err)
  }

  if (familyId) {
    await draftFirstInvoice(admin, input.schoolId, familyId).catch(() => 0)
    try {
      const [{ data: family }, school] = await Promise.all([
        admin.from('families').select('name,email,user_id').eq('id', familyId).maybeSingle(),
        getSchoolProfile(admin, input.schoolId),
      ])
      if (family?.email) {
        await sendEmail({
          to: String(family.email).toLowerCase(),
          replyTo: school.contactEmail,
          ...admissionConfirmedEmail({
            schoolName: school.name,
            logoUrl: school.logoUrl,
            parentName: String(family.name),
            childName: String(data.preferred_name || data.first_name),
            url: `${input.origin ?? fallbackOrigin()}/login`,
          }),
        })
      }
    } catch {
      /* the email is a courtesy */
    }
  }
  return { ok: true, changed: true }
}

/**
 * Called whenever an invoice becomes paid, whether by Stripe or recorded by hand. If it was an
 * admission invoice the child is admitted. Throws when the child could not be admitted so the
 * Stripe webhook is retried.
 */
export async function admitForPaidInvoice(
  admin: SupabaseClient,
  invoice: { kind?: unknown; student_id?: unknown; school_id: string },
  origin?: string,
) {
  if (!isAdmissionInvoice(invoice)) return
  const result = await admitStudent(admin, {
    schoolId: invoice.school_id,
    studentId: invoice.student_id as string,
    origin,
  })
  if (!result.ok) throw new Error(result.error)
}

/**
 * The operator admits a child without payment (a scholarship, a sibling, a fee paid some other
 * way). Any open admission invoice is voided first so the family is not asked to pay it. If the
 * family has already started or finished paying online, nothing is changed and the operator is told.
 */
export async function admitWithoutPayment(
  admin: SupabaseClient,
  input: { schoolId: string; studentId: string; note: string | null; origin?: string },
): Promise<Result> {
  const { data: student } = await admin
    .from('students')
    .select('id,admission_status')
    .eq('id', input.studentId)
    .eq('school_id', input.schoolId)
    .maybeSingle()
  if (!student) return { ok: false, error: 'Student not found.', status: 404 }
  if (student.admission_status === 'admitted')
    return { ok: false, error: 'This child is already admitted.', status: 409 }

  const { data: open } = await admin
    .from('invoices')
    .select('id,status,stripe_checkout_session_id')
    .eq('school_id', input.schoolId)
    .eq('student_id', input.studentId)
    .eq('kind', 'admission')
    .in('status', ['draft', 'sent'])
  for (const invoice of open ?? []) {
    if (invoice.stripe_checkout_session_id) {
      const closed = await closeCheckout(
        admin,
        { id: invoice.id as string, stripe_checkout_session_id: invoice.stripe_checkout_session_id as string },
        input.schoolId,
        'cancel',
      )
      if (!closed.ok) return { ok: false, error: closed.error, status: closed.status }
    }
    const { error } = await admin
      .from('invoices')
      .update({ status: 'void', updated_at: new Date().toISOString() })
      .eq('id', invoice.id)
      .eq('school_id', input.schoolId)
      .in('status', ['draft', 'sent'])
    if (error) return { ok: false, error: 'The admission invoice could not be cancelled. Try again.', status: 500 }
  }
  return admitStudent(admin, { ...input })
}
