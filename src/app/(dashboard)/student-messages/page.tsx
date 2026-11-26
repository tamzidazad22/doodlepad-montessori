import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentProfile, loadStudentAnnouncements } from '@/lib/student-portal'
import { getRequestUser } from '@/lib/auth/request-user'
import ChatWorkspace from '@/components/messaging/ChatWorkspace'
import { RichContentRenderer } from '@/components/ui/RichContentRenderer'

export default async function StudentMessagesPage() {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  if (getUserRole(user) !== 'student') redirect(getRoleHomePath(getUserRole(user)))

  const student = await getStudentProfile(user.id)
  const announcements = student
    ? await loadStudentAnnouncements(createAdminClient(), student.school_id)
    : []

  const announcementsSlot = !student ? (
    <p className="text-sm text-[var(--slate)]">
      Ask your school to connect this login to your student record.
    </p>
  ) : announcements.length === 0 ? (
    <p className="rounded-[13px] border border-dashed border-[var(--line)] bg-white px-6 py-10 text-center text-sm text-[var(--slate)]">
      No announcements yet. News from your school will appear here.
    </p>
  ) : (
    <div className="divide-y divide-[var(--line)] overflow-hidden rounded-[13px] border border-[var(--line)] bg-white">
      {announcements.map((a) => (
        <article key={a.id} className={`px-5 py-4 ${a.is_pinned ? 'bg-amber-50' : ''}`}>
          <h2 className="text-sm font-bold text-[var(--navy)]">
            {a.title}
            {a.is_pinned && (
              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                Important
              </span>
            )}
          </h2>
          <RichContentRenderer content={a.body} />
          <p className="mt-1.5 text-xs text-[var(--slate-light)]">
            {new Date(a.created_at).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </p>
        </article>
      ))}
    </div>
  )

  return (
    <ChatWorkspace
      role="student"
      title="Messages"
      subtitle="Message your guide and keep up with news from your school."
      announcementsSlot={announcementsSlot}
    />
  )
}
