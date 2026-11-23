import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { isMissingColumn } from '@/lib/admission-access'
import { getParentBase } from '@/lib/parent-portal-server'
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
  const base = await getParentBase()
  const { email, email_confirmed_at: emailConfirmedAt } = base.user
  if (!email || !emailConfirmedAt) notFound()
  if (!base.moduleVisibility.billing && base.awaiting.length === 0) redirect('/parents')

  const { data: payment } = await base.admin
    .from('invoice_offline_payments')
    .select('id,invoice_id,amount,method,paid_at,check_number')
    .eq('id', id)
    .maybeSingle()

  const columns = 'id, school_id, title, description, amount, currency, status, paid_at, students(first_name,last_name)'
  const invoiceQuery = (select: string) => {
    const query = base.admin.from('invoices').select(select)
      .eq('id', payment?.invoice_id ?? id)
      .ilike('parent_email', literalEmail(email))
    if (!payment) query.eq('status', 'paid')
    return query.maybeSingle().overrideTypes<ReceiptInvoice & {
      school_id: string | null
      offline_paid_amount?: number
    }, { merge: false }>()
  }
  let result = await invoiceQuery(`${columns}, payment_method, period_start, period_end, offline_paid_amount, credit_applied_amount`)
  if (isMissingColumn(result.error)) result = await invoiceQuery(`${columns}, payment_method, period_start, period_end`)
  if (isMissingColumn(result.error)) result = await invoiceQuery(`${columns}, payment_method`)
  if (isMissingColumn(result.error)) result = await invoiceQuery(columns)
  const invoice = result.data
  if (!invoice) notFound()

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
        amount: invoice.payment_method === 'stripe' ? invoiceBalanceDue(invoice) : invoice.amount,
        line_items: parseInvoiceLineItems(invoice),
      }

  const school = await getSchoolProfile(base.admin, invoice.school_id ?? '')

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-8 sm:px-6">
      <div className="rounded-[13px] border border-[var(--line)] bg-white p-6 shadow-sm">
        <ReceiptSummary invoice={receipt} school={school} />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <Link href="/parents/billing" className="text-sm font-semibold text-[var(--navy)] underline">
          Back to billing
        </Link>
        <PrintReceiptButton />
      </div>
    </div>
  )
}
