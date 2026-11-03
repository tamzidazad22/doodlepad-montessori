import LearningWorkspace from '@/components/LearningWorkspace'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getTeacherWorkspace } from '@/lib/portal-server'
export default async function TeacherHomePage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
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
      <div className="mx-auto max-w-xl space-y-3 p-8">
        <h1 className="text-2xl font-bold text-[var(--navy)]">Waiting for your school</h1>
        <p className="text-sm leading-6 text-[var(--slate)]">
          This account is not connected to a school yet. Ask your school operator for a fresh
          invitation link and open it while signed in with this email.
        </p>
      </div>
    )
  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold">Today</h1>
        <p className="mt-2 text-sm text-slate-500">
          Your classes and today’s sessions.
        </p>
      </header>
      <LearningWorkspace mode="today" />
      <section>
        <div className="flex justify-between">
          <h2 className="font-semibold">My classes</h2>
          <Link href="/teacher-classes" className="text-sm text-slate-500">
            View plans →
          </Link>
        </div>
        {workspace.classes.length ? (
          <ul className="mt-3 divide-y divide-[var(--line)]">
            {workspace.classes.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/teacher-classes#class-${c.id}`}
                  className="flex justify-between gap-4 py-4 text-sm"
                >
                  <span>{c.name}</span>
                  <span className="text-slate-500">
                    {c.student_ids.length} learners · {c.assignments.length} subjects
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-500">
            No classes assigned yet. Ask your operator to add you as a teacher.
          </p>
        )}
      </section>
    </div>
  )
}
