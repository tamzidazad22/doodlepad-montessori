import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentProfile, loadStudentAnnouncements } from '@/lib/student-portal'

export default async function StudentMessagesPage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) redirect('/login')
  if (getUserRole(user) !== 'student') redirect(getRoleHomePath(getUserRole(user)))

  const student = await getStudentProfile(user.id)
  const announcements = student
    ? await loadStudentAnnouncements(createAdminClient(), student.school_id)
    : []

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold">Messages</h1>
        <p className="mt-2 text-sm text-slate-500">News from your school.</p>
      </header>
      {!student ? (
        <p className="text-sm text-slate-500">
          Ask your school to connect this login to your student record.
        </p>
      ) : announcements.length === 0 ? (
        <p className="rounded-[13px] border border-dashed border-[var(--line)] bg-white px-6 py-10 text-center text-sm text-slate-500">
          No messages yet. News from your school will appear here.
        </p>
      ) : (
        <div className="divide-y divide-[var(--line)] overflow-hidden rounded-[13px] border border-[var(--line)] bg-white">
          {announcements.map((a) => (
            <article key={a.id} className={`px-5 py-4 ${a.is_pinned ? 'bg-amber-50' : ''}`}>
              <h2 className="text-sm font-bold">
                {a.title}
                {a.is_pinned && (
                  <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                    Important
                  </span>
                )}
              </h2>
              <p className="mt-1 whitespace-pre-line text-sm leading-6 text-slate-600">{a.body}</p>
              <p className="mt-1.5 text-xs text-slate-500">
                {new Date(a.created_at).toLocaleDateString('en-GB', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
