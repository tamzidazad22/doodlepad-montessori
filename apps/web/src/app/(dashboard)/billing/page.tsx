import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { loadFamilyViews } from '@/lib/families-server'
import { DEFAULT_CURRENCY, DEFAULT_TIME_ZONE, isSupportedCurrency, isValidTimeZone } from '@/lib/school-settings'
import { resolveBillingScreenCapabilities } from '@/lib/screen-capabilities'
import OperatorBilling, { type OperatorInvoice } from './OperatorBilling'
import { getRequestUser } from '@/lib/auth/request-user'
import { operatorOfflinePayment, operatorOfflinePaymentSelect, type OperatorOfflinePayment } from '@/lib/offline-payments'
import { STARTER_TUITION_PLANS, type TuitionPlan } from '@/lib/tuition-plans'

/** The school's billing: every invoice by status, totals, and payments. Operators only. */
export default async function BillingPage(props: {
  searchParams?: Promise<{ tab?: string }> | { tab?: string }
} = {}) {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (!isOperatorRole(role)) redirect(getRoleHomePath(role))

  const { schoolId, moduleVisibility } = await getPrimarySchoolContextForUser(user, role)
  if (!moduleVisibility.billing) redirect('/dashboard')
  const capabilities = resolveBillingScreenCapabilities(moduleVisibility)
  const requestedTab = (props.searchParams ? await props.searchParams : {}).tab

  let invoices: OperatorInvoice[] = []
  let offlinePayments: OperatorOfflinePayment[] = []
  let defaultCurrency = DEFAULT_CURRENCY
  let schoolTimeZone = DEFAULT_TIME_ZONE
  let families: Awaited<ReturnType<typeof loadFamilyViews>> = []
  let initialPlans: TuitionPlan[] = STARTER_TUITION_PLANS
  let schoolProfile: { name: string; logoUrl: string | null } = { name: 'School', logoUrl: null }

  if (schoolId) {
    const admin = createAdminClient()
    const [invoiceRes, allFamilies, settings, plansRes] = await Promise.all([
      admin
        .from('invoices')
        .select('*, students(first_name,last_name,grade_level)')
        .eq('school_id', schoolId)
        .order('due_date', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: false })
        .limit(500),
      loadFamilyViews(admin, { schoolId }),
      admin.from('schools').select('name,logo_url,currency,time_zone').eq('id', schoolId).maybeSingle(),
      admin
        .from('tuition_plans')
        .select('*')
        .eq('school_id', schoolId)
        .order('schedule_days', { ascending: false }),
    ])

    if (isValidTimeZone(settings.data?.time_zone)) schoolTimeZone = settings.data.time_zone
    if (isSupportedCurrency(settings.data?.currency)) defaultCurrency = settings.data.currency
    schoolProfile = { name: settings.data?.name || 'School', logoUrl: settings.data?.logo_url || null }
    invoices = invoiceRes.error ? [] : ((invoiceRes.data || []) as OperatorInvoice[])
    const offlineInvoiceIds = invoices.filter((invoice) => Number(invoice.offline_paid_amount) > 0)
      .map((invoice) => invoice.id)
    if (offlineInvoiceIds.length) {
      const { data } = await admin.from('invoice_offline_payments')
        .select(operatorOfflinePaymentSelect)
        .in('invoice_id', offlineInvoiceIds)
        .order('paid_at', { ascending: false })
      offlinePayments = (data ?? []).map(operatorOfflinePayment)
    }
    // Invoices are addressed to a family, so the form needs the active ones.
    families = allFamilies.filter((family) => family.active)

    if (!plansRes.error && plansRes.data && plansRes.data.length > 0) {
      initialPlans = plansRes.data.map((p) => ({
        id: p.id,
        school_id: p.school_id,
        name: p.name,
        description: p.description,
        amount: Number(p.amount),
        currency: p.currency || 'USD',
        billing_frequency: p.billing_frequency || 'monthly',
        schedule_days: Number(p.schedule_days ?? 5),
        is_active: p.is_active ?? true,
        created_at: p.created_at,
        updated_at: p.updated_at,
      }))
    }
  }

  return (
    <OperatorBilling
      initialInvoices={invoices}
      initialOfflinePayments={offlinePayments}
      families={families}
      defaultCurrency={defaultCurrency}
      schoolTimeZone={schoolTimeZone}
      initialPlans={initialPlans}
      capabilities={capabilities}
      initialTab={requestedTab}
      schoolProfile={schoolProfile}
    />
  )
}
