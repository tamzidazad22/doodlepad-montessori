import StudentSessions from '@/components/StudentSessions'
import WeeklyThemeBanner from '@/components/WeeklyThemeBanner'
import { loadCurrentTheme } from '@/lib/weekly-theme-server'
import { weeklyThemesEnabled, type WeeklyTheme } from '@/lib/weekly-theme'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { GraduationCap } from 'lucide-react'
import { createAdminClient } from '@/lib/supabase/admin'
import { loadStudentWorkspace } from '@/lib/student-workspace-server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentProfile } from '@/lib/student-portal'
import { getRequestUser } from '@/lib/auth/request-user'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { determineNextUpActivity } from '@/lib/student-wayfinding'

export default async function StudentHomePage() {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  if (getUserRole(user) !== 'student') redirect(getRoleHomePath(getUserRole(user)))
  const [student, { moduleVisibility }] = await Promise.all([
    getStudentProfile(user.id),
    getPrimarySchoolContextForUser(user, 'student'),
  ])
  let sessions = null
  let loadFailed = false
  if (student) {
    try {
      sessions = await loadStudentWorkspace(createAdminClient(), student)
    } catch {
      loadFailed = true
    }
  }

  // This week's theme: the school-wide one, or one for a class this student is in. Never another class's.
  // Any failure (including the table not existing yet) just means no banner.
  let weeklyTheme: WeeklyTheme | null = null
  if (student && weeklyThemesEnabled(moduleVisibility)) {
    try {
      const { data: ownClasses } = await createAdminClient()
        .from('school_classes')
        .select('id')
        .eq('school_id', student.school_id)
        .eq('archived', false)
        .contains('student_ids', [student.id])
      weeklyTheme = await loadCurrentTheme(student.school_id, { classIds: (ownClasses ?? []).map((c) => c.id as string) })
    } catch {
      weeklyTheme = null
    }
  }

  const showSessions =
    moduleVisibility.scheduling !== false &&
    moduleVisibility['scheduling.daily_sessions'] !== false &&
    moduleVisibility['scheduling.timetables_routines'] !== false
  const showSubjects =
    moduleVisibility.curriculum !== false &&
    moduleVisibility['curriculum.activity_library'] !== false
  const showPortfolio =
    moduleVisibility.portfolios !== false &&
    moduleVisibility['portfolios.living_portfolios'] !== false &&
    moduleVisibility['portfolios.milestones_evidence'] !== false

  const nextUp = sessions && showSessions ? determineNextUpActivity(sessions) : null

  return (
    <div className="mx-auto min-w-0 max-w-4xl space-y-6 overflow-x-hidden p-4 sm:space-y-8 sm:p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold text-[var(--navy)]">
          {student ? `Hello, ${student.first_name}` : 'Today'}
        </h1>
        <p className="mt-2 text-sm text-slate-500">Choose what to work on next.</p>
      </header>

      {weeklyTheme && <WeeklyThemeBanner theme={weeklyTheme} />}

      {loadFailed && (
        <p role="alert" className="text-sm text-red-700">
          Your sessions could not be loaded. Refresh to try again.
        </p>
      )}

      {/* Next Up Priority Hero Card */}
      {nextUp && (
        <section
          aria-labelledby="next-up-heading"
          className="relative min-w-0 overflow-hidden rounded-[13px] border border-[var(--line)] bg-white p-4 shadow-sm sm:p-6"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 max-w-xl space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-[var(--role-student-text)] border border-violet-100">
                  {nextUp.status === 'needs_revision'
                    ? 'Revision requested'
                    : nextUp.isOverdue
                    ? 'Past due'
                    : 'Next up'}
                </span>
                {nextUp.subject && (
                  <span className="text-xs font-medium text-slate-500">
                    {nextUp.subject}
                  </span>
                )}
              </div>
              <h2 id="next-up-heading" className="break-words text-lg font-bold text-[var(--navy)] sm:text-xl">
                {nextUp.title}
              </h2>
              {nextUp.instructions && (
                <p className="line-clamp-2 text-sm text-slate-600">
                  {nextUp.instructions}
                </p>
              )}
              {nextUp.revisionNote && (
                <p className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-xs font-medium text-amber-900">
                  Guide note: {nextUp.revisionNote}
                </p>
              )}
            </div>
            <div className="w-full shrink-0 sm:w-auto">
              <Link
                href={nextUp.ctaHref}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[var(--navy)] px-5 py-2.5 text-sm font-semibold text-white shadow transition-colors hover:bg-[var(--navy-hover)] focus:outline-none focus:ring-2 focus:ring-[var(--navy)] focus:ring-offset-2 sm:w-auto"
              >
                {nextUp.ctaLabel}
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Progressive Hierarchy: 1. Today's Focus */}
      {showSessions && (
        <section className="space-y-4" aria-labelledby="todays-focus-heading">
          <div className="flex flex-col gap-2 border-b border-[var(--line)] pb-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Today&apos;s Focus
              </span>
              <h2 id="todays-focus-heading" className="text-lg font-semibold text-[var(--navy)]">
                Today&apos;s sessions &amp; work
              </h2>
            </div>
            <Link
              href="/student-work"
              className="inline-flex min-h-11 items-center self-start text-sm font-medium text-slate-500 underline hover:text-slate-900 sm:self-auto"
            >
              All my work →
            </Link>
          </div>
          {sessions && <StudentSessions compact initial={sessions} />}
        </section>
      )}

      {/* Progressive Hierarchy: 2. Subjects and 3. Portfolio */}
      {!student ? (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-[13px] border border-amber-200 bg-amber-50/70 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
            <GraduationCap className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-1">
            <h2 className="text-sm font-semibold text-amber-900">
              Student record not connected
            </h2>
            <p className="text-xs text-amber-800/90 sm:text-sm">
              Ask your school to connect this login to your student record. Once linked, your subjects, goals, and portfolio will appear here.
            </p>
          </div>
        </div>
      ) : !showSessions && !showSubjects && !showPortfolio ? (
        <section className="rounded-[13px] border border-[var(--line)] bg-white p-6 shadow-sm">
          <p className="text-sm font-medium text-slate-700">
            Welcome to your campus portal. Your nature sessions, observations, and family updates are shared directly with your parents.
          </p>
        </section>
      ) : (showSubjects || showPortfolio) && (
        <section className="space-y-4" aria-labelledby="learning-areas-heading">
          <div className="border-b border-[var(--line)] pb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Learning Path
            </span>
            <h2 id="learning-areas-heading" className="text-lg font-semibold text-[var(--navy)]">
              Subjects &amp; Portfolio
            </h2>
          </div>
          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Subjects Card */}
            {showSubjects && (
              <Link
                href="/student-learning"
                className="group min-w-0 flex min-h-11 flex-col justify-between rounded-[13px] border border-[var(--line)] bg-white p-5 transition-all hover:border-slate-300 hover:shadow-sm"
              >
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Subjects
                  </span>
                  <h3 className="mt-1 font-semibold text-[var(--navy)] group-hover:text-slate-900">
                    My subjects &amp; goals
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Open your learning areas, active goals and materials.
                  </p>
                </div>
                <div className="mt-4 flex items-center text-xs font-medium text-slate-600 group-hover:text-[var(--navy)]">
                  <span>View subjects</span>
                  <span aria-hidden="true" className="ml-1 transition-transform group-hover:translate-x-0.5">
                    →
                  </span>
                </div>
              </Link>
            )}

            {showPortfolio && (
              <Link
                href="/student-work"
                className="group min-w-0 flex min-h-11 flex-col justify-between rounded-[13px] border border-[var(--line)] bg-white p-5 transition-all hover:border-slate-300 hover:shadow-sm"
              >
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Portfolio
                  </span>
                  <h3 className="mt-1 font-semibold text-[var(--navy)] group-hover:text-slate-900">
                    Showcase portfolio
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Celebrate your completed work, teacher feedback, and reflections.
                  </p>
                </div>
                <div className="mt-4 flex items-center text-xs font-medium text-slate-600 group-hover:text-[var(--navy)]">
                  <span>View portfolio</span>
                  <span aria-hidden="true" className="ml-1 transition-transform group-hover:translate-x-0.5">
                    →
                  </span>
                </div>
              </Link>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
