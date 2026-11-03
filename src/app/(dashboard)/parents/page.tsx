import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import ParentsClient from './ParentsClient'
import ParentHome from './ParentHome'

/** Parents see their family home; the school sees its announcements. */
export default async function ParentsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const { tab } = await searchParams
  // Billing moved to its own page; keep old links working.
  if (tab === 'bills') redirect('/billing')
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'operator' && role !== 'parent') redirect(getRoleHomePath(role))
  if (role === 'parent') return <ParentHome />
  if (!user) redirect('/login')

  const { schoolId } = await getPrimarySchoolContextForUser(user, role)
  let announcements: unknown[] = []
  let classes: { id: string; name: string }[] = []

  if (schoolId) {
    const { data } = await createAdminClient()
      .from('announcements')
      .select('*')
      .eq('school_id', schoolId)
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(30)
    announcements = data || []
    const { data: classRows } = await createAdminClient()
      .from('school_classes')
      .select('id,name')
      .eq('school_id', schoolId)
      .eq('archived', false)
      .order('name')
    classes = (classRows || []) as { id: string; name: string }[]
  }

  return <ParentsClient initialAnnouncements={announcements as never} classes={classes} />
}
