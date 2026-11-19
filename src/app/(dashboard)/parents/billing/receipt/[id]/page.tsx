import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { isMissingColumn } from '@/lib/admission-access'
import { getParentBase } from '@/lib/parent-portal-server'
import { literalEmail } from '@/lib/payments'
import { getSchoolProfile } from '@/lib/school-profile'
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

  const columns = 'id, school_id, title, description, amount, currency, status, paid_at, students(first_name,last_name)'
  const invoiceQuery = (select: string) => base.admin
    .from('invoices')
    .select(select)
    .eq('id', id)
    .eq('status', 'paid')
    .ilike('parent_email', literalEmail(email))
    .maybeSingle()
    .overrideTypes<ReceiptInvoice & { school_id: string | null }, { merge: false }>()
  let result = await invoiceQuery(`${columns}, payment_method`)
  if (isMissingColumn(result.error)) result = await invoiceQuery(columns)
  const invoice = result.data
  if (!invoice) notFound()

  const school = await getSchoolProfile(base.admin, invoice.school_id ?? '')

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-8 sm:px-6">
      <div className="rounded-[13px] border border-[var(--line)] bg-white p-6 shadow-sm">
        <ReceiptSummary invoice={invoice} school={school} />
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
