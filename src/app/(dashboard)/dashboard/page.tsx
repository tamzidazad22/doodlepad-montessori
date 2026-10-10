import OnboardingPrompt from '@/components/OnboardingPrompt'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  GraduationCap,
  Receipt,
  School,
  Users,
} from 'lucide-react'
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
        <h1 className="text-2xl font-bold text-[var(--navy)]">Welcome to Doodlepad</h1>
        <OnboardingPrompt operatorId={user.id} />
      </div>
    )

  const [school, students, staff, classes, invoices, submissions, quizzes, sessions] =
    await Promise.all([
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
        .from('school_classes')
        .select('id', { count: 'exact', head: true })
        .eq('school_id', schoolId)
        .eq('archived', false),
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
      href: '/activities',
      visible: v.assignments,
    },
    {
      label: 'Assessment attempts to review',
      result: quizzes,
      href: '/activities',
      visible: v.quizzes,
    },
    { label: 'Unpaid invoices', result: invoices, href: '/parents?tab=bills', visible: v.billing },
  ].filter((t) => t.visible)

  const pending = tasks.filter((t) => !t.result.error && (t.result.count ?? 0) > 0)
  const failed = tasks.some((t) => t.result.error)

  return (
    <div className="mx-auto max-w-7xl space-y-8 p-6 lg:p-8">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--slate)]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-[var(--slate)]">
              <School className="h-3.5 w-3.5 text-[var(--slate)]" />
              {school.data?.name || 'Your school'}
            </span>
            <span>·</span>
            <span>Operator portal</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--navy)] sm:text-3xl">
            Overview
          </h1>
          <p className="mt-1 text-sm text-[var(--slate)]">
            Welcome back. Here is what is happening across your school today.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/getting-started"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-xs font-semibold text-[var(--navy)] shadow-xs transition-colors hover:bg-slate-50"
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            School setup
          </Link>
          <Link
            href="/settings"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--navy)] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[var(--navy)]/90"
          >
            Settings
          </Link>
        </div>
      </header>

      {/* Onboarding Banner (only if setup is incomplete) */}
      <OnboardingPrompt operatorId={user.id} />

      {/* Top 4 KPI Metric Cards */}
      <section aria-label="School statistics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/students"
          className="group relative rounded-xl border border-[var(--line)] bg-white p-5 shadow-xs transition-all hover:border-slate-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
              Students
            </span>
            <div className="rounded-lg bg-blue-50 p-2 text-blue-700 transition-colors group-hover:bg-blue-100">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-[var(--navy)]">
              {students.error ? '—' : students.count ?? 0}
            </div>
            <p className="mt-1 text-xs text-[var(--slate)]">
              {students.error
                ? 'Data unavailable'
                : students.count === 1
                  ? '1 active learner'
                  : `${students.count ?? 0} active learners`}
            </p>
          </div>
          <div className="mt-4 flex items-center gap-1 text-xs font-medium text-[var(--navy)] group-hover:text-blue-700">
            <span>View directory</span>
            <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>

        <Link
          href="/staff"
          className="group relative rounded-xl border border-[var(--line)] bg-white p-5 shadow-xs transition-all hover:border-slate-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
              Staff & Guides
            </span>
            <div className="rounded-lg bg-purple-50 p-2 text-purple-700 transition-colors group-hover:bg-purple-100">
              <GraduationCap className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-[var(--navy)]">
              {staff.error ? '—' : staff.count ?? 0}
            </div>
            <p className="mt-1 text-xs text-[var(--slate)]">
              {staff.error
                ? 'Data unavailable'
                : staff.count === 1
                  ? '1 educator on staff'
                  : `${staff.count ?? 0} educators on staff`}
            </p>
          </div>
          <div className="mt-4 flex items-center gap-1 text-xs font-medium text-[var(--navy)] group-hover:text-purple-700">
            <span>Manage team</span>
            <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>

        <Link
          href="/classes"
          className="group relative rounded-xl border border-[var(--line)] bg-white p-5 shadow-xs transition-all hover:border-slate-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
              Classes
            </span>
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-700 transition-colors group-hover:bg-emerald-100">
              <School className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-[var(--navy)]">
              {classes.error ? '—' : classes.count ?? 0}
            </div>
            <p className="mt-1 text-xs text-[var(--slate)]">
              {classes.error
                ? 'Data unavailable'
                : classes.count === 1
                  ? '1 active class cohort'
                  : `${classes.count ?? 0} active class cohorts`}
            </p>
          </div>
          <div className="mt-4 flex items-center gap-1 text-xs font-medium text-[var(--navy)] group-hover:text-emerald-700">
            <span>View classes</span>
            <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>

        <Link
          href="/parents?tab=bills"
          className="group relative rounded-xl border border-[var(--line)] bg-white p-5 shadow-xs transition-all hover:border-slate-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
              Invoices
            </span>
            <div className="rounded-lg bg-amber-50 p-2 text-amber-700 transition-colors group-hover:bg-amber-100">
              <Receipt className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-[var(--navy)]">
              {invoices.error ? '—' : invoices.count ?? 0}
            </div>
            <p className="mt-1 text-xs text-[var(--slate)]">
              {invoices.error
                ? 'Data unavailable'
                : (invoices.count ?? 0) > 0
                  ? 'Unpaid invoices sent'
                  : 'All invoices settled'}
            </p>
          </div>
          <div className="mt-4 flex items-center gap-1 text-xs font-medium text-[var(--navy)] group-hover:text-amber-700">
            <span>Family billing</span>
            <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>
      </section>

      {/* Main Grid: 2 Columns on desktop */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left Column (2 spans) */}
        <div className="space-y-6 lg:col-span-2">
          {/* Needs Attention Section (if pending items exist or errors) */}
          {failed && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              Some pending items could not be loaded. Please refresh the page to try again.
            </div>
          )}

          {pending.length > 0 ? (
            <section className="rounded-xl border border-amber-200/80 bg-amber-50/30 p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="rounded-lg bg-amber-100 p-2 text-amber-800">
                    <AlertCircle className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-[var(--navy)]">Needs attention</h2>
                    <p className="text-xs text-[var(--slate)]">
                      Items requiring operator review or family follow-up
                    </p>
                  </div>
                </div>
                <span className="rounded-full border border-amber-200 bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                  {pending.reduce((acc, t) => acc + (t.result.count ?? 0), 0)} pending
                </span>
              </div>
              <ul className="mt-4 divide-y divide-amber-200/50 rounded-lg border border-amber-200/60 bg-white shadow-xs">
                {pending.map((t) => (
                  <li key={t.href}>
                    <Link
                      href={t.href}
                      className="flex items-center justify-between gap-4 p-4 text-sm transition-colors hover:bg-slate-50"
                    >
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-md bg-amber-100 px-2 text-xs font-bold text-amber-900">
                          {t.result.count}
                        </span>
                        <span className="font-medium text-[var(--navy)]">{t.label}</span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--navy)] hover:text-amber-800">
                        Review <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* Upcoming Learning Sessions Section */}
          {v.scheduling && (
            <section className="rounded-xl border border-[var(--line)] bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between border-b border-[var(--line)] pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="rounded-lg bg-slate-100 p-2 text-[var(--navy)]">
                    <Calendar className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-[var(--navy)]">Upcoming learning sessions</h2>
                    <p className="text-xs text-[var(--slate)]">Scheduled class sessions and activities</p>
                  </div>
                </div>
                <Link
                  href="/sessions"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--navy)] transition-colors hover:text-slate-600"
                >
                  <span>View schedule</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>

              {sessions.error ? (
                <p role="alert" className="mt-4 text-sm text-red-700">
                  Sessions could not be loaded. Refresh to try again.
                </p>
              ) : sessions.data?.length ? (
                <ul className="mt-4 divide-y divide-[var(--line)]">
                  {sessions.data.map((s) => (
                    <li key={s.id}>
                      <Link
                        href="/sessions"
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg px-2 py-3.5 text-sm transition-colors hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[var(--navy)]">
                            {s.activity_snapshot.title}
                          </p>
                          <p className="text-xs text-[var(--slate)]">
                            {new Intl.DateTimeFormat('en-CA', {
                              timeZone: s.timezone,
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            }).format(new Date(s.starts_at))}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--slate)]">
                          <span>View</span>
                          <ArrowRight className="h-3 w-3" />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--line)] bg-slate-50/60 p-8 text-center">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-[var(--slate)]">
                    <Calendar className="h-5 w-5" />
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-[var(--navy)]">
                    No learning sessions scheduled
                  </h3>
                  <p className="mt-1 max-w-sm text-xs text-[var(--slate)]">
                    Schedule interactive learning sessions with your classes and teaching guides.
                  </p>
                  <Link
                    href="/sessions"
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--navy)] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[var(--navy)]/90"
                  >
                    Schedule a session
                  </Link>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right Column (1 span): Quick Actions & Overview */}
        <div className="space-y-6">
          <section className="rounded-xl border border-[var(--line)] bg-white p-6 shadow-xs">
            <h2 className="font-semibold text-[var(--navy)]">Quick navigation</h2>
            <p className="mt-0.5 text-xs text-[var(--slate)]">Key operator workspaces</p>

            <div className="mt-4 space-y-2">
              <Link
                href="/classes"
                className="group flex items-start gap-3 rounded-lg border border-slate-100 p-3 transition-colors hover:border-slate-200 hover:bg-slate-50"
              >
                <div className="mt-0.5 rounded-md bg-slate-100 p-2 text-[var(--navy)] group-hover:bg-white group-hover:shadow-xs">
                  <School className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[var(--navy)]">Classes & Rosters</p>
                  <p className="text-xs text-[var(--slate)]">Rosters, age cohorts & assignments</p>
                </div>
                <ArrowRight className="mt-1 h-3.5 w-3.5 text-slate-400 transition-all group-hover:translate-x-0.5 group-hover:text-[var(--navy)]" />
              </Link>

              <Link
                href="/curriculum"
                className="group flex items-start gap-3 rounded-lg border border-slate-100 p-3 transition-colors hover:border-slate-200 hover:bg-slate-50"
              >
                <div className="mt-0.5 rounded-md bg-slate-100 p-2 text-[var(--navy)] group-hover:bg-white group-hover:shadow-xs">
                  <BookOpen className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[var(--navy)]">Curriculum</p>
                  <p className="text-xs text-[var(--slate)]">Subjects and learning blocks by class</p>
                </div>
                <ArrowRight className="mt-1 h-3.5 w-3.5 text-slate-400 transition-all group-hover:translate-x-0.5 group-hover:text-[var(--navy)]" />
              </Link>

              <Link
                href="/activities"
                className="group flex items-start gap-3 rounded-lg border border-slate-100 p-3 transition-colors hover:border-slate-200 hover:bg-slate-50"
              >
                <div className="mt-0.5 rounded-md bg-slate-100 p-2 text-[var(--navy)] group-hover:bg-white group-hover:shadow-xs">
                  <Clock className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[var(--navy)]">Learning Activities</p>
                  <p className="text-xs text-[var(--slate)]">Unit activities and study materials</p>
                </div>
                <ArrowRight className="mt-1 h-3.5 w-3.5 text-slate-400 transition-all group-hover:translate-x-0.5 group-hover:text-[var(--navy)]" />
              </Link>

              <Link
                href="/parents"
                className="group flex items-start gap-3 rounded-lg border border-slate-100 p-3 transition-colors hover:border-slate-200 hover:bg-slate-50"
              >
                <div className="mt-0.5 rounded-md bg-slate-100 p-2 text-[var(--navy)] group-hover:bg-white group-hover:shadow-xs">
                  <Receipt className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[var(--navy)]">Families & Billing</p>
                  <p className="text-xs text-[var(--slate)]">Invoices, family directory & forms</p>
                </div>
                <ArrowRight className="mt-1 h-3.5 w-3.5 text-slate-400 transition-all group-hover:translate-x-0.5 group-hover:text-[var(--navy)]" />
              </Link>
            </div>
          </section>

          {/* All Caught Up Status Card (if no pending items and no errors) */}
          {!failed && pending.length === 0 && (
            <section className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-5 shadow-xs">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 rounded-full bg-emerald-100 p-1.5 text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-emerald-950">You're all caught up</h3>
                  <p className="mt-1 text-xs text-emerald-800/80 leading-relaxed">
                    No pending submissions, unreviewed quizzes, or overdue items requiring operator attention.
                  </p>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
