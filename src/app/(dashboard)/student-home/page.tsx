import StudentSessions from '@/components/StudentSessions'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { loadStudentWorkspace } from '@/lib/student-workspace-server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentProfile } from '@/lib/student-portal'
export default async function StudentHomePage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) redirect('/login')
  if (getUserRole(user) !== 'student') redirect(getRoleHomePath(getUserRole(user)))
  const student = await getStudentProfile(user.id)
  let sessions = null
  let loadFailed = false
  if (student) {
    try {
      sessions = await loadStudentWorkspace(createAdminClient(), student)
    } catch {
      loadFailed = true
    }
  }
  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold">
          {student ? `Hello, ${student.first_name}` : 'Today'}
        </h1>
        <p className="mt-2 text-sm text-slate-500">Choose what to work on next.</p>
      </header>
      {loadFailed && (
        <p role="alert" className="text-sm text-red-700">
          Your sessions could not be loaded. Refresh to try again.
        </p>
      )}
      {sessions && <StudentSessions compact initial={sessions} />}
      {!student ? (
        <p className="text-sm text-slate-500">
          Ask your school to connect this login to your student record.
        </p>
      ) : (
        <>
          <Link
            href="/student-learning"
            className="flex justify-between rounded-[13px] border border-[var(--line)] bg-white p-5"
          >
            <div>
              <h2 className="font-semibold">My learning</h2>
              <p className="mt-1 text-sm text-slate-500">
                Open your subjects, goals and materials.
              </p>
            </div>
            <span aria-hidden="true">→</span>
          </Link>
          <Link href="/student-work" className="inline-block text-sm text-slate-500 hover:text-slate-900">
            All my work →
          </Link>
        </>
      )}
    </div>
  )
}
