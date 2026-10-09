import OnboardingPrompt from '@/components/OnboardingPrompt'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { redirect } from 'next/navigation'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
export default async function DashboardPage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (role !== 'operator') redirect(getRoleHomePath(role))
  const { schoolId, moduleVisibility: v } = await getPrimarySchoolContextForUser(user, role)
  if (!schoolId)
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-8">
        <h1 className="text-2xl font-semibold">Welcome to Doodlepad</h1>
        <OnboardingPrompt operatorId={user.id} />
      </div>
    )
  const [school, students, staff, invoices, submissions, quizzes, sessions] = await Promise.all([
    db.from('schools').select('name').eq('id', schoolId).single(),
    db
      .from('students')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', schoolId)
      .eq('status', 'active'),
    db
      .from('staff_members')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', schoolId)
      .neq('status', 'inactive'),
    db
      .from('invoices')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', schoolId)
      .eq('status', 'sent'),
    db
      .from('assignment_submissions')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', schoolId)
      .eq('status', 'submitted'),
    db
      .from('quiz_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', schoolId)
      .eq('status', 'submitted'),
    createAdminClient()
      .from('learning_sessions')
      .select('id,activity_snapshot,starts_at,timezone')
      .eq('school_id', schoolId)
      .eq('status', 'planned')
      .gte('ends_at', new Date().toISOString())
      .order('starts_at')
      .limit(5),
  ])
  const tasks = [
    {
      label: 'Assignment submissions to review',
      result: submissions,
      href: '/assignments',
      visible: v.assignments,
    },
    {
      label: 'Assessment attempts to review',
      result: quizzes,
      href: '/quizzes',
      visible: v.quizzes,
    },
    { label: 'Unpaid invoices', result: invoices, href: '/parents?tab=bills', visible: v.billing },
  ].filter((t) => t.visible)
  const pending = tasks.filter((t) => !t.result.error && (t.result.count ?? 0) > 0),
    failed = tasks.some((t) => t.result.error)
  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6 md:p-10">
      <header>
        <p className="mb-2 text-sm text-slate-500">{school.data?.name || 'Your school'}</p>
        <h1 className="text-3xl font-semibold">Overview</h1>
        <div className="mt-4 flex gap-6 text-sm text-slate-500">
          <Link href="/students">
            {students.error ? 'Students unavailable' : `${students.count ?? 0} active students`}
          </Link>
          <Link href="/staff">
            {staff.error ? 'Staff unavailable' : `${staff.count ?? 0} staff & guides`}
          </Link>
        </div>
      </header>
      <OnboardingPrompt operatorId={user.id} />
      <section className="rounded-[13px] border border-[var(--line)] bg-white p-6">
        <h2 className="font-semibold">Needs attention</h2>
        {failed && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            Some pending work could not be loaded. Refresh to try again.
          </p>
        )}
        {pending.length ? (
          <ul className="mt-3 divide-y divide-slate-100">
            {pending.map((t) => (
              <li key={t.href}>
                <Link href={t.href} className="flex items-center gap-3 py-4 text-sm">
                  <span className="rounded bg-slate-100 px-2 py-1 font-semibold">
                    {t.result.count}
                  </span>
                  <span className="flex-1">{t.label}</span>
                  <ArrowRight className="h-4 w-4 text-slate-400" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          !failed && <p className="mt-3 text-sm text-slate-500">You’re all caught up.</p>
        )}
      </section>
      {v.scheduling && (
        <section>
          <div className="flex justify-between">
            <h2 className="font-semibold">Upcoming learning sessions</h2>
            <Link href="/sessions" className="text-sm text-slate-500">
              View schedule →
            </Link>
          </div>
          {sessions.error ? (
            <p role="alert" className="mt-4 text-sm text-red-700">
              Sessions could not be loaded. Refresh to try again.
            </p>
          ) : sessions.data?.length ? (
            <ul className="mt-3 divide-y divide-[var(--line)]">
              {sessions.data.map((s) => (
                <li key={s.id}>
                  <Link
                    href="/sessions"
                    className="flex flex-wrap justify-between gap-3 py-4 text-sm"
                  >
                    <span className="font-medium">{s.activity_snapshot.title}</span>
                    <span className="text-slate-500">
                      {new Intl.DateTimeFormat('en-CA', {
                        timeZone: s.timezone,
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(new Date(s.starts_at))}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-slate-500">
              No learning sessions scheduled.{' '}
              <Link className="underline" href="/sessions">
                Schedule an activity
              </Link>
              .
            </p>
          )}
        </section>
      )}
      <footer className="flex flex-wrap gap-6 border-t border-[var(--line)] pt-5 text-sm">
        <Link href="/classes">Manage classes →</Link>
        <Link href="/activities">Plan unit activities →</Link>
        <Link href="/learning-progress">View learning progress →</Link>
      </footer>
    </div>
  )
}
