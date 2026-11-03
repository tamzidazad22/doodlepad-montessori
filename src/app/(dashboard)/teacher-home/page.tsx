import LearningWorkspace from '@/components/LearningWorkspace'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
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
  const { moduleVisibility } = await getPrimarySchoolContextForUser(user, 'teacher_guide')
  const admin = createAdminClient()
  const [assignments, quizzes] = await Promise.all([
    admin
      .from('assignment_submissions')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', workspace.schoolId)
      .in('student_id', workspace.studentIds)
      .eq('status', 'submitted'),
    admin
      .from('quiz_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', workspace.schoolId)
      .in('student_id', workspace.studentIds)
      .eq('status', 'submitted'),
  ])
  const tasks = [
    {
      label: 'Assignments to review',
      href: '/assignments',
      result: assignments,
      visible: moduleVisibility.assignments,
    },
    {
      label: 'Assessment attempts to review',
      href: '/quizzes',
      result: quizzes,
      visible: moduleVisibility.quizzes,
    },
  ].filter((t) => t.visible)
  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold">Today</h1>
        <p className="mt-2 text-sm text-slate-500">
          Your classes and learner work awaiting review.
        </p>
      </header>
      <LearningWorkspace mode="today" />
      <section className="rounded-[13px] border border-[var(--line)] bg-white p-5">
        <h2 className="font-semibold">Ready to review</h2>
        {tasks.some((t) => t.result.error) ? (
          <p role="alert" className="mt-3 text-sm text-red-700">
            Some review counts could not be loaded. Refresh to try again.
          </p>
        ) : !tasks.some((t) => (t.result.count || 0) > 0) ? (
          <p className="mt-3 text-sm text-slate-500">No learner work awaiting review.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {tasks
              .filter((t) => (t.result.count || 0) > 0)
              .map((t) => (
                <li key={t.href}>
                  <Link className="flex justify-between py-3 text-sm" href={t.href}>
                    <span>{t.label}</span>
                    <span>{t.result.count} →</span>
                  </Link>
                </li>
              ))}
          </ul>
        )}
      </section>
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
