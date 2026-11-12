import { redirect } from 'next/navigation'
import { PortalPage } from '@/components/portal/PortalPage'
import { getParentBase, loadInvoices } from '@/lib/parent-portal-server'
import { isStripeConfigured } from '@/lib/stripe'
import ParentBilling, { type ParentInvoice } from './ParentBilling'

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

  return (
    <PortalPage title="Billing" subtitle="Your open invoices and payment history.">
      <ParentBilling
        initialInvoices={invoices}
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
