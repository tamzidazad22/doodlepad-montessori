import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { isMissingColumn } from '@/lib/admission-access'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getSchoolIdsForUser } from '@/lib/school-context'
import { normalizeModuleVisibility } from '@/lib/modules'
import { invoiceBalanceDue, literalEmail } from '@/lib/payments'
import { getSchoolProfile } from '@/lib/school-profile'
import { parseInvoiceLineItems } from '@/lib/billing'
import { ReceiptSummary, type ReceiptInvoice } from '../../ReceiptSummary'
import { PrintReceiptButton } from './PrintReceiptButton'

export const metadata = {
  title: 'Payment receipt',
  robots: { index: false, follow: false },
}

export default async function ParentReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const role = getUserRole(user)
  const admin = createAdminClient()

  const { data: payment } = await admin
    .from('invoice_offline_payments')
    .select('id,invoice_id,amount,method,paid_at,check_number')
    .eq('id', id)
    .maybeSingle()

  const columns = 'id, school_id, title, description, amount, currency, status, paid_at, parent_email, payment_method, receipt_url, period_start, period_end, offline_paid_amount, credit_applied_amount, students(first_name,last_name)'
  const baseColumns = 'id, school_id, title, description, amount, currency, status, paid_at, parent_email, students(first_name,last_name)'
  const invoiceQuery = (select: string) =>
    admin.from('invoices').select(select)
      .eq('id', payment?.invoice_id ?? id)
      .maybeSingle()
      .overrideTypes<ReceiptInvoice & {
        school_id: string | null
        status: string | null
        parent_email: string | null
        offline_paid_amount?: number
        receipt_url?: string | null
      }, { merge: false }>()

  let result = await invoiceQuery(columns)
  if (isMissingColumn(result.error)) result = await invoiceQuery(`${baseColumns}, payment_method, receipt_url, period_start, period_end`)
  if (isMissingColumn(result.error)) result = await invoiceQuery(`${baseColumns}, payment_method, receipt_url`)
  if (isMissingColumn(result.error)) result = await invoiceQuery(`${baseColumns}, payment_method`)
  if (isMissingColumn(result.error)) result = await invoiceQuery(baseColumns)
  const invoice = result.data
  if (!invoice) notFound()

  // A receipt is proof of money received. An offline payment row is its own receipt (it may cover
  // only part of the invoice); otherwise the invoice itself must be fully paid. Draft, sent and
  // void invoices never render as a receipt.
  if (!payment && invoice.status !== 'paid') notFound()

  const isPlatformAdmin = role === 'super_admin' || role === 'admin'

  // Email matching only proves identity once the address is confirmed: anyone can sign up with an
  // address they do not own. Matches by user id need no such check.
  const confirmedEmail = user.email_confirmed_at ? (user.email ?? '').trim().toLowerCase() : ''

  // Authorization
  if (isPlatformAdmin) {
    // platform admins: always allowed
  } else if (role === 'parent') {
    const parentEmail = (invoice.parent_email ?? '').trim().toLowerCase()
    if (!confirmedEmail || confirmedEmail !== parentEmail) {
      notFound()
    }
  } else if (role === 'operator' || role === 'teacher_guide') {
    // School operator, co-operator, staff member, or teacher guide for this school
    const schoolId = invoice.school_id
    if (!schoolId) notFound()

    const userEmail = confirmedEmail

    // 1. Direct school operator/owner
    const { data: schoolMatch } = await admin
      .from('schools')
      .select('id')
      .eq('id', schoolId)
      .eq('operator_id', user.id)
      .maybeSingle()

    let authorized = Boolean(schoolMatch)

    // 2. school_operators membership by user_id
    if (!authorized) {
      const { data: opUserMatch } = await admin
        .from('school_operators')
        .select('id')
        .eq('school_id', schoolId)
        .eq('user_id', user.id)
        .maybeSingle()
      if (opUserMatch) authorized = true
    }

    // 3. school_operators membership by email
    if (!authorized && userEmail) {
      const { data: opEmailMatch } = await admin
        .from('school_operators')
        .select('id')
        .eq('school_id', schoolId)
        .ilike('email', literalEmail(userEmail))
        .maybeSingle()
      if (opEmailMatch) authorized = true
    }

    // 4. staff_members membership by user_id
    if (!authorized) {
      const { data: staffUserMatch } = await admin
        .from('staff_members')
        .select('id')
        .eq('school_id', schoolId)
        .eq('user_id', user.id)
        .maybeSingle()
      if (staffUserMatch) authorized = true
    }

    // 5. staff_members membership by email
    if (!authorized && userEmail) {
      const { data: staffEmailMatch } = await admin
        .from('staff_members')
        .select('id')
        .eq('school_id', schoolId)
        .ilike('email', literalEmail(userEmail))
        .maybeSingle()
      if (staffEmailMatch) authorized = true
    }

    // 6. Active school context or memberships via getSchoolIdsForUser
    if (!authorized) {
      try {
        // getSchoolIdsForUser also matches staff by email, so hide an unconfirmed address from it.
        const schoolIds = await getSchoolIdsForUser(
          user.email_confirmed_at ? user : { ...user, email: undefined },
          role,
        )
        if (schoolIds.includes(schoolId)) {
          authorized = true
        }
      } catch {
        // ignore fallback errors
      }
    }

    if (!authorized) notFound()
  } else {
    notFound()
  }

  // Receipts belong to the billing module: a school that has it switched off shows none.
  if (!isPlatformAdmin) {
    const { data: invoiceSchool } = invoice.school_id
      ? await admin.from('schools').select('module_visibility').eq('id', invoice.school_id).maybeSingle()
      : { data: null }
    if (!invoiceSchool || !normalizeModuleVisibility(invoiceSchool.module_visibility).billing) notFound()
  }

  const receipt: ReceiptInvoice = payment
    ? {
        ...invoice,
        id: payment.id,
        amount: Number(payment.amount),
        payment_method: `offline_${payment.method}`,
        paid_at: payment.paid_at,
        check_number: payment.check_number,
        credit_applied_amount: undefined,
        line_items: parseInvoiceLineItems(invoice),
      }
    : {
        ...invoice,
        // Stripe collects only what offline payments left outstanding; those payments have their own
        // receipts. Any other paid invoice was settled in full.
        amount: invoice.payment_method === 'stripe' ? invoiceBalanceDue(invoice) : Number(invoice.amount || 0),
        receipt_url: invoice.receipt_url,
        line_items: parseInvoiceLineItems(invoice),
      }

  const school = await getSchoolProfile(admin, invoice.school_id ?? '')
  const backHref = role === 'parent' ? '/parents/billing' : '/billing'

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-8 sm:px-6">
      <div className="rounded-[13px] border border-[var(--line)] bg-white p-6 shadow-sm">
        <ReceiptSummary invoice={receipt} school={school} />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <Link href={backHref} className="text-sm font-semibold text-[var(--navy)] underline">
          Back to billing
        </Link>
        <div className="flex items-center gap-3">
          {receipt.receipt_url && /^https?:\/\//i.test(receipt.receipt_url) && (
            <a
              href={receipt.receipt_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-semibold text-[var(--navy)] underline"
            >
              Stripe receipt
            </a>
          )}
          <PrintReceiptButton />
        </div>
      </div>
    </div>
  )
}
