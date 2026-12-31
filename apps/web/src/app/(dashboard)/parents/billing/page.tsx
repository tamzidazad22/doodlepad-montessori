import { redirect } from 'next/navigation'
import { PortalPage } from '@/components/portal/PortalPage'
import { getParentBase, loadInvoices } from '@/lib/parent-portal-server'
import { getSchoolProfile } from '@/lib/school-profile'
import { isStripeConfigured } from '@/lib/stripe'
import ParentBilling, { type ParentInvoice, type OfflineReceipt } from './ParentBilling'

export default async function ParentBillingPage({
  searchParams,
}: {
  searchParams: Promise<{ payment?: string }>
}) {
  const { payment } = await searchParams
  const base = await getParentBase()
  // A family that still owes an admission fee can always reach billing, whatever the school hides.
  if (!base.moduleVisibility.billing && base.awaiting.length === 0) redirect('/parents')
  const invoices = (await loadInvoices(base)) as unknown as ParentInvoice[]

  const primarySchoolId = base.schoolIds[0] ?? null

  const offlineInvoiceIds = invoices
    .filter((invoice) => Number(invoice.offline_paid_amount) > 0)
    .map((invoice) => invoice.id)
  const { data: dbOfflineReceipts } = offlineInvoiceIds.length
    ? await base.admin
        .from('invoice_offline_payments')
        .select('id,invoice_id,amount,method,paid_at')
        .in('invoice_id', offlineInvoiceIds)
        .order('paid_at', { ascending: false })
        .overrideTypes<OfflineReceipt[], { merge: false }>()
    : { data: [] }

  const combinedOfflineReceipts = dbOfflineReceipts ?? []

  const schoolIds = [
    ...new Set([
      ...invoices
        .map((invoice) => invoice.school_id)
        .filter((schoolId): schoolId is string => Boolean(schoolId)),
      ...(primarySchoolId ? [primarySchoolId] : []),
    ]),
  ]
  const invoiceSchools = Object.fromEntries(
    await Promise.all(
      schoolIds.map(async (schoolId) => {
        const school =
          schoolId === base.schoolIds[0]
            ? base.school
            : await getSchoolProfile(base.admin, schoolId)
        return [schoolId, { name: school.name, logoUrl: school.logoUrl }] as const
      }),
    ),
  )

  return (
    <PortalPage title="Billing" subtitle="Your open invoices and payment history.">
      <ParentBilling
        initialInvoices={invoices}
        offlineReceipts={combinedOfflineReceipts}
        invoiceSchools={invoiceSchools}
        onlinePaymentsConfigured={isStripeConfigured()}
        paymentInstructions={base.paymentInstructions}
        contact={{ email: base.school.contactEmail, phone: base.school.phone }}
        notice={
          payment === 'returned'
            ? 'Confirming your payment with Stripe…'
            : payment === 'cancelled'
              ? 'Checkout cancelled. Your invoice remains open.'
              : null
        }
      />
    </PortalPage>
  )
}
