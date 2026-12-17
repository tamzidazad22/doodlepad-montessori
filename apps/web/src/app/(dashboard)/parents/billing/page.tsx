import { redirect } from 'next/navigation'
import { PortalPage } from '@/components/portal/PortalPage'
import { getParentBase, loadInvoices } from '@/lib/parent-portal-server'
import { getSchoolProfile } from '@/lib/school-profile'
import { isStripeConfigured } from '@/lib/stripe'
import { getProgramsForSchool, isMultiProgramEnabled } from '@/lib/programs-server'
import {
  createParentInvoicesFromCampusFinance,
  getGivingGardensSeedRecords,
} from '@/lib/program-finance'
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
  let invoices = (await loadInvoices(base)) as unknown as ParentInvoice[]

  const primarySchoolId = base.schoolIds[0] || 'd8457f50-a9c3-5e6c-ac1d-dbb0ae68b838'
  const isMultiProg =
    isMultiProgramEnabled(base.moduleVisibility as Record<string, unknown>) ||
    base.schoolIds.includes('d8457f50-a9c3-5e6c-ac1d-dbb0ae68b838') ||
    base.schoolName.toLowerCase().includes('giving garden')

  let campusReceipts: OfflineReceipt[] = []

  if (isMultiProg) {
    try {
      const programs = await getProgramsForSchool(primarySchoolId)
      const campusRecords = getGivingGardensSeedRecords(programs)
      const campusInvoices = createParentInvoicesFromCampusFinance(
        campusRecords,
        programs,
        primarySchoolId,
        {
          parentEmail: base.user.email,
          children: base.children.map((c) => ({
            first_name: c.first_name,
            last_name: c.last_name,
          })),
        },
      ) as unknown as ParentInvoice[]

      const existingIds = new Set(invoices.map((inv) => inv.id))
      const newInvoices = campusInvoices.filter((inv) => !existingIds.has(inv.id))

      if (invoices.length === 0) {
        invoices = campusInvoices
      } else if (newInvoices.length > 0) {
        invoices = [...invoices, ...newInvoices]
      }

      campusReceipts = campusInvoices
        .filter((inv) => Number(inv.offline_paid_amount) > 0)
        .map((inv) => ({
          id: `${inv.id}-seat-deposit-rcpt`,
          invoice_id: inv.id,
          amount: Number(inv.offline_paid_amount),
          method: 'stripe',
          paid_at: '2026-12-01T12:00:00Z',
        }))
    } catch (err) {
      console.warn('[ParentBillingPage] error loading campus finance records:', err)
    }
  }

  const offlineInvoiceIds = invoices
    .filter((invoice) => Number(invoice.offline_paid_amount) > 0 && !invoice.id.startsWith('campus-inv-'))
    .map((invoice) => invoice.id)
  const { data: dbOfflineReceipts } = offlineInvoiceIds.length
    ? await base.admin
        .from('invoice_offline_payments')
        .select('id,invoice_id,amount,method,paid_at')
        .in('invoice_id', offlineInvoiceIds)
        .order('paid_at', { ascending: false })
        .overrideTypes<OfflineReceipt[], { merge: false }>()
    : { data: [] }

  const combinedOfflineReceipts = [...(dbOfflineReceipts ?? []), ...campusReceipts]

  const schoolIds = [
    ...new Set([
      ...invoices
        .map((invoice) => invoice.school_id)
        .filter((schoolId): schoolId is string => Boolean(schoolId)),
      primarySchoolId,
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
