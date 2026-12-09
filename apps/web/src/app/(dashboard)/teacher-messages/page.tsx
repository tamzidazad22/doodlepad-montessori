import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { teacherFilter } from '@/lib/announcements'
import ParentsClient from '../parents/ParentsClient'
import ChatWorkspace from '@/components/messaging/ChatWorkspace'
import { getRequestUser } from '@/lib/auth/request-user'

/** What the school has announced, and a way to message the families of the classes a teacher teaches. */
export default async function TeacherMessagesPage() {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  if (getUserRole(user) !== 'teacher_guide') redirect(getRoleHomePath(getUserRole(user)))

  let workspace
  try {
    workspace = await getTeacherWorkspace(user)
  } catch {
    return (
      <p role="alert" className="p-8 text-red-700">
        Your classes could not be loaded. Refresh to try again.
      </p>
    )
  }
  if (!workspace.schoolId)
    return (
      <p className="p-8 text-sm text-[var(--slate)]">
        This account is not connected to a school yet. Ask your school operator for a fresh
        invitation link.
      </p>
    )

  const { data } = await createAdminClient()
    .from('announcements')
    .select('*')
    .eq('school_id', workspace.schoolId)
    .or(teacherFilter(workspace.classes.map((c) => c.id)))
    .order('is_pinned', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(30)

  return (
    <ChatWorkspace
      role="teacher_guide"
      title="Messages"
      subtitle="Message the families and students of your classes, and post school announcements."
      announcementsSlot={
        <ParentsClient
          scope="class"
          initialAnnouncements={(data || []) as never}
          classes={workspace.classes.map((c) => ({ id: c.id, name: c.name }))}
        />
      }
    />
  )
}
