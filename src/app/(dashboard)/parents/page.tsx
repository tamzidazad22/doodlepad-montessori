import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { loadFamilyViews } from '@/lib/families-server'
import type { FamilyView } from '@/lib/families'
import ParentsClient from './ParentsClient'
import ParentHome from './ParentHome'

type InvoiceRecord = {
  id: string
  student_id: string | null
  parent_email: string
  title: string
  description: string | null
  amount: number
  currency: string | null
  due_date: string | null
  status: 'draft' | 'sent' | 'paid' | 'void'
  paid_at: string | null
  created_at: string
  students?: { first_name: string; last_name: string; grade_level: string | null } | null
}

/** Parents see their family home; the school sees announcements and billing. */
export default async function ParentsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const { tab } = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'operator' && role !== 'parent') redirect(getRoleHomePath(role))
  if (role === 'parent') return <ParentHome />
  if (!user) redirect('/login')

  const { schoolId, moduleVisibility } = await getPrimarySchoolContextForUser(user, role)
  let announcements: unknown[] = []
  let invoices: InvoiceRecord[] = []
  let families: FamilyView[] = []

  if (schoolId) {
    const admin = createAdminClient()
    const [annRes, operatorFamilies, invoiceRes] = await Promise.all([
      admin
        .from('announcements')
        .select('*')
        .eq('school_id', schoolId)
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(30),
      loadFamilyViews(admin, { schoolId }),
      admin
        .from('invoices')
        .select('*, students(first_name,last_name,grade_level)')
        .eq('school_id', schoolId)
        .order('due_date', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: false })
        .limit(500),
    ])
    announcements = annRes.data || []
    // Invoices are addressed to a family, so the billing form needs the active ones.
    families = operatorFamilies.filter((family) => family.active)
    invoices = invoiceRes.error ? [] : ((invoiceRes.data || []) as InvoiceRecord[])
  }

  return (
    <ParentsClient
      key={tab || 'announcements'}
      initialActiveTab={tab === 'bills' && moduleVisibility.billing ? 'bills' : 'announcements'}
      initialAnnouncements={announcements as never}
      initialFamilies={families}
      initialInvoices={invoices}
    />
  )
}
