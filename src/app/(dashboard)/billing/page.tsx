import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { loadFamilyViews } from '@/lib/families-server'
import { DEFAULT_CURRENCY, isSupportedCurrency } from '@/lib/school-settings'
import OperatorBilling, { type OperatorInvoice } from './OperatorBilling'

/** The school's billing: every invoice by status, totals, and payments. Operators only. */
export default async function BillingPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (role !== 'operator') redirect(getRoleHomePath(role))

  const { schoolId, moduleVisibility } = await getPrimarySchoolContextForUser(user, role)
  if (!moduleVisibility.billing) redirect('/dashboard')

  let invoices: OperatorInvoice[] = []
  let defaultCurrency = DEFAULT_CURRENCY
  let families: Awaited<ReturnType<typeof loadFamilyViews>> = []
  if (schoolId) {
    const admin = createAdminClient()
    const [invoiceRes, allFamilies, settings] = await Promise.all([
      admin
        .from('invoices')
        .select('*, students(first_name,last_name,grade_level)')
        .eq('school_id', schoolId)
        .order('due_date', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: false })
        .limit(500),
      loadFamilyViews(admin, { schoolId }),
      admin.from('schools').select('currency').eq('id', schoolId).maybeSingle(),
    ])
    if (isSupportedCurrency(settings.data?.currency)) defaultCurrency = settings.data.currency
    invoices = invoiceRes.error ? [] : ((invoiceRes.data || []) as OperatorInvoice[])
    // Invoices are addressed to a family, so the form needs the active ones.
    families = allFamilies.filter((family) => family.active)
  }

  return (
    <OperatorBilling
      initialInvoices={invoices}
      families={families}
      defaultCurrency={defaultCurrency}
    />
  )
}
