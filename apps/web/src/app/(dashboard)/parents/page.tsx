import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import ParentsClient from './ParentsClient'
import ParentHome from './ParentHome'
import { getRequestUser } from '@/lib/auth/request-user'
import ChatWorkspace from '@/components/messaging/ChatWorkspace'
import { getProgramsForSchool } from '@/lib/programs-server'

/** Parents see their family home; the school sees its announcements & direct messages. */
export default async function ParentsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const { tab } = await searchParams
  // Billing moved to its own page; keep old links working.
  if (tab === 'bills') redirect('/billing')
  const user = await getRequestUser()
  const role = getUserRole(user)

  if (!isOperatorRole(role) && role !== 'parent') redirect(getRoleHomePath(role))
  if (role === 'parent') return <ParentHome />
  if (!user) redirect('/login')

  const { schoolId } = await getPrimarySchoolContextForUser(user, role)
  let announcements: unknown[] = []
  let classes: { id: string; name: string; program_id?: string | null }[] = []
  let programs: { id: string; name: string }[] = []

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
      .select('id,name,program_id')
      .eq('school_id', schoolId)
      .eq('archived', false)
      .order('name')
    classes = (classRows || []) as { id: string; name: string; program_id?: string | null }[]
    programs = await getProgramsForSchool(schoolId)
  }

  // The sidebar has separate Messages and Announcements links; ?tab=announcements picks the second view.
  const view = tab === 'announcements' ? 'announcements' : 'messages'
  return (
    <ChatWorkspace
      role="operator"
      view={view}
      announcementsHref="/parents?tab=announcements"
      title={view === 'announcements' ? 'Announcements' : 'Messages'}
      subtitle={
        view === 'announcements'
          ? 'Broadcast school-wide announcements to families and staff.'
          : 'Send direct messages to families and staff as the Office.'
      }
      announcementsSlot={<ParentsClient initialAnnouncements={announcements as never} classes={classes} programs={programs} />}
    />
  )
}
