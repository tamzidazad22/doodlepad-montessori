import OnboardingPrompt from '@/components/OnboardingPrompt'
import { isUuid } from '@/lib/curriculum'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { redirect } from 'next/navigation'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { loadSetup } from '@/lib/onboarding-server'
import { loadSchoolWeek } from '@/lib/school-week'
import { addDays, localDateTime } from '@/lib/week-calendar'
import { getRequestUser } from '@/lib/auth/request-user'
import { calculateAttendancePresenceStats } from '@/lib/operations-command'
import { formatTimeInSchoolZone, schoolToday } from '@/lib/attendance-timeclock'
import { detectArchetype } from '@/lib/modules'
import { getArchetypeTaxonomy, getArchetypeQuickActions } from '@/lib/archetype-taxonomy'

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; class?: string; teacher?: string }>
}) {
  const db = await createClient()
  const user = await getRequestUser()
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

  const { week: weekParam, class: classParam, teacher: teacherParam } = await searchParams
  const admin = createAdminClient()
  const classFilter = isUuid(classParam) ? classParam : ''
  const teacherFilter = !classFilter && isUuid(teacherParam) ? teacherParam : ''

  const archetype = detectArchetype(v)
  const isChildcare = archetype === 'childcare'
  const [school, schoolWeek, students, setup, invoices, curriculumPlans] = await Promise.all([
    db.from('schools').select('name,time_zone').eq('id', schoolId).single(),
    !isChildcare && v.scheduling ? loadSchoolWeek(admin, schoolId, weekParam, undefined, {
      classId: classFilter || undefined,
      teacherId: teacherFilter || undefined,
    }) : null,
    db
      .from('students')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', schoolId)
      .eq('status', 'active'),
    loadSetup(user.id).catch(() => null),
    db
      .from('invoices')
      .select('amount,currency,due_date')
      .eq('school_id', schoolId)
      .eq('status', 'sent')
      .limit(1000),
    Promise.resolve(
      admin
        .from('curriculum_plans')
        .select('id', { count: 'exact', head: true })
        .eq('school_id', schoolId),
    )
      .then((res) => res.count ?? 0)
      .catch(() => 0),
  ])

  const taxonomy = getArchetypeTaxonomy(archetype)
  const quickActions = getArchetypeQuickActions(archetype, v)

  const timeZone = schoolWeek?.timeZone || school.data?.time_zone || 'America/New_York'
  const today = schoolWeek?.today || schoolToday(timeZone)

  // Attendance figures and operational telemetry are always for today
  const [
    todaysSessions,
    legacyAttendance,
    openStaffEntries,
    allStaffMembers,
  ] = await Promise.all([
    !isChildcare && v.scheduling ? admin
      .from('learning_sessions')
      .select('id,starts_at')
      .eq('school_id', schoolId)
      .in('status', ['planned', 'completed'])
      .gte('starts_at', `${addDays(today, -1)}T00:00:00Z`)
      .lt('starts_at', `${addDays(today, 2)}T00:00:00Z`) : { data: [] },
    db
      .from('attendance')
      .select('student_id,status,check_in_at,check_out_at')
      .eq('school_id', schoolId)
      .eq('date', today),
    admin
      .from('staff_time_entries')
      .select('id,staff_member_id,clock_in_at,clock_out_at')
      .eq('school_id', schoolId)
      .is('clock_out_at', null),
    admin
      .from('staff_members')
      .select('id,name,email,role,status')
      .eq('school_id', schoolId),
  ])

  const todaysSessionIds = (todaysSessions.data ?? [])
    .filter((s) => localDateTime(s.starts_at as string, timeZone).date === today)
    .map((s) => s.id as string)

  const records = todaysSessionIds.length
    ? await admin
        .from('learning_records')
        .select('student_id,attendance,session_id')
        .eq('school_id', schoolId)
        .in('session_id', todaysSessionIds)
    : { data: [], error: null }

  const todaysRecords = (records.data ?? []).filter((r) => r.attendance !== 'unknown')
  const attendanceTaken = (legacyAttendance.data?.length ?? 0) > 0 || todaysRecords.length > 0
  const todayWeekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7 // Monday = 0
  const activeStudents = students.count ?? 0

  // Live door presence metrics
  const attendanceRowsForStats = (legacyAttendance.data ?? []).map((r) => ({
    student_id: r.student_id as string,
    status: r.status as string,
    check_in_at: r.check_in_at as string | null,
    check_out_at: r.check_out_at as string | null,
  }))
  const doorPresence = calculateAttendancePresenceStats({
    totalActive: activeStudents,
    attendanceRows: attendanceRowsForStats,
  })

  // Live on-duty staff metrics
  const staffMemberMap = new Map<string, { id: string; name: string; email: string }>()
  for (const s of allStaffMembers.data ?? []) {
    staffMemberMap.set(s.id as string, {
      id: s.id as string,
      name: (s.name as string) || (s.email as string),
      email: s.email as string,
    })
  }

  const activeStaffClockEntries = (openStaffEntries.data ?? []).map((entry) => {
    const memberId =
      (entry.staff_member_id as string) ||
      ((entry as Record<string, unknown>).school_member_id as string) ||
      ''
    const member = staffMemberMap.get(memberId)
    return {
      id: entry.id as string,
      staffMemberId: memberId,
      name: member?.name || 'Staff Guide',
      email: member?.email || '',
      clockInAt: entry.clock_in_at as string,
      clockInFormatted: formatTimeInSchoolZone(entry.clock_in_at as string, timeZone) || 'Shift started',
    }
  })

  const activeCaregiverIds = new Set((allStaffMembers.data ?? [])
    .filter((member) => member.role === 'teacher_guide' && member.status === 'active')
    .map((member) => member.id))
  const clockedInCaregivers = new Set(activeStaffClockEntries
    .map((entry) => entry.staffMemberId)
    .filter((memberId) => activeCaregiverIds.has(memberId))).size

  const unpaid = invoices.data ?? []
  const overdue = unpaid.filter((i: { due_date: string | null }) => i.due_date && i.due_date < today).length

  const attention = [
    {
      count: overdue,
      label: overdue === 1 ? 'Overdue invoice' : 'Overdue invoices',
      href: '/billing',
      visible: v.billing,
      failed: Boolean(invoices.error),
    },
    {
      count: isChildcare && !legacyAttendance.error && !openStaffEntries.error && !allStaffMembers.error &&
        doorPresence.checkedInNow > 0 && clockedInCaregivers === 0 ? 1 : 0,
      label: 'Children on site with no caregivers clocked in',
      href: '/attendance',
      visible: v.attendance,
      failed: false,
    },
    {
      count: todayWeekday < 5 && activeStudents > 0 && !attendanceTaken ? 1 : 0,
      label: 'Attendance not taken today',
      href: isChildcare ? '/attendance' : '/students',
      visible: v.attendance,
      failed: false,
    },
  ].filter((t) => t.visible)
  const pending = attention.filter((t) => !t.failed && t.count > 0)
  const failed = attention.some((t) => t.failed) || Boolean(students.error)

  // Calm header greeting & date
  const localMinutes = localDateTime(new Date().toISOString(), timeZone).minutes
  const currentHour = Math.floor(localMinutes / 60)
  const greeting =
    currentHour < 12 ? 'Good morning' : currentHour < 17 ? 'Good afternoon' : 'Good evening'
  const rawName =
    (typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()) ||
    (typeof user.user_metadata?.name === 'string' && user.user_metadata.name.trim()) ||
    (typeof user.user_metadata?.contactName === 'string' && user.user_metadata.contactName.trim()) ||
    user.email?.split('@')[0] ||
    ''
  const firstName = rawName.split(' ')[0] || school.data?.name || 'there'

  const formattedToday = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${today}T12:00:00Z`))

  // Today's Rhythm events
  const todayEvents = schoolWeek?.week.days.find((day) => day.date === today)?.events ?? []
  const overview = [
    v.attendance && {
      label: taxonomy.telemetry.card1.title,
      href: taxonomy.telemetry.card1.actionHref,
      value: legacyAttendance.error ? 'Unavailable' : doorPresence.checkedInNow,
    },
    {
      label: taxonomy.telemetry.card2.title,
      href: taxonomy.telemetry.card2.actionHref,
      value: openStaffEntries.error ? 'Unavailable' : new Set(activeStaffClockEntries.map((entry) => entry.staffMemberId).filter(Boolean)).size,
    },
    v.curriculum && {
      label: 'Curriculum plans',
      href: '/curriculum',
      value: curriculumPlans,
    },
    v.billing && {
      label: taxonomy.telemetry.card4.title,
      href: taxonomy.telemetry.card4.actionHref,
      value: invoices.error ? 'Unavailable' : `${unpaid.length} open invoices`,
    },
  ].filter((metric): metric is { label: string; href: string; value: string | number } => Boolean(metric))
  const links = quickActions.filter((action) =>
    !((v.scheduling && action.href === '/sessions') ||
      (isChildcare && action.href === '/classes/room-log') ||
      (!isChildcare && overview.some((metric) => metric.href === action.href)) ||
      pending.some((item) => item.href === action.href)),
  )

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      {/* 1. Calm Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-[var(--line)]">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold tracking-tight text-[var(--navy)] sm:text-3xl">
            {greeting}, {firstName}
          </h1>
          <p className="mt-0.5 text-sm text-[var(--slate)]">{formattedToday}</p>
        </div>

        {/* Quiet Status in Header */}
        <div id="attention" className="shrink-0">
          {pending.length === 0 ? (
            <div className="flex items-center gap-2 rounded-full border border-emerald-200/80 bg-emerald-50/70 px-3 py-1 text-xs font-medium text-emerald-800">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span>All systems clear</span>
            </div>
          ) : (
            <a
              href="#pending-attention"
              className="flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
              <span>
                {pending.length} {pending.length === 1 ? 'item requires attention' : 'items require attention'}
              </span>
            </a>
          )}
        </div>
      </header>

      <OnboardingPrompt operatorId={user.id} state={setup} />

      {/* Error alerts if any */}
      {schoolWeek?.failed && (
        <p role="alert" className="text-sm text-red-700">
          Some sessions could not be loaded. Refresh to try again.
        </p>
      )}
      {failed && (
        <p role="alert" className="text-sm text-red-700">
          Some figures could not be loaded. Refresh to try again.
        </p>
      )}

      {/* Needs Attention Panel (Only rendered when there are actionable pending items) */}
      {pending.length > 0 && (
        <section id="pending-attention" aria-label="Needs attention" className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-2 w-2 rounded-full bg-amber-500" />
              <h2 className="text-sm font-semibold text-[var(--navy)]">Needs Attention</h2>
            </div>
            <span className="text-xs text-[var(--slate)]">
              {pending.length} {pending.length === 1 ? 'item requires review' : 'items require review'}
            </span>
          </div>

          <ul className="divide-y divide-amber-100/70 rounded-xl border border-amber-200/80 bg-white overflow-hidden shadow-2xs">
            {pending.map((t) => (
              <li key={t.label}>
                <Link
                  href={t.href}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-amber-50/40"
                >
                  <span className="flex items-center gap-2.5">
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-amber-300 bg-amber-50 px-1.5 text-xs font-extrabold text-amber-800">
                      {t.count}
                    </span>
                    <span className="font-semibold text-[var(--navy)]">{t.label}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-[var(--slate-light)]" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 2. Today's Rhythm */}
      {v.scheduling && !isChildcare && (
        <section aria-labelledby="today-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 id="today-heading" className="text-base font-bold text-[var(--navy)]">Today</h2>
            <Link href="/sessions" className="text-xs font-semibold text-[var(--navy)] hover:underline inline-flex items-center gap-1">
              {taxonomy.scheduleLabel} →
            </Link>
          </div>
          {todayEvents.length > 0 ? (
            <ul className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)] bg-white shadow-2xs overflow-hidden">
              {todayEvents.map((event) => (
                <li key={event.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm transition-colors hover:bg-[var(--bg-soft)]">
                  <div>
                    <p className="font-semibold text-[var(--navy)]">{event.title}</p>
                    <p className="mt-0.5 text-xs text-[var(--slate)]">
                      {event.className}
                      {event.teachers.length > 0 && ` · ${event.teachers.join(', ')}`}
                    </p>
                  </div>
                  <span className="rounded-md border border-[var(--line)] bg-stone-50 px-2.5 py-1 text-xs text-[var(--slate)] tabular-nums">
                    {formatTimeInSchoolZone(event.startsAt, timeZone)} – {formatTimeInSchoolZone(event.endsAt, timeZone)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-white/70 px-4 py-3 text-sm">
              <span className="text-[var(--slate)]">
                No {taxonomy.groupLabel.toLowerCase()} sessions scheduled today.
              </span>
              <Link
                href="/sessions"
                className="text-xs font-semibold text-[var(--navy)] hover:underline inline-flex items-center gap-1 shrink-0"
              >
                Open {taxonomy.scheduleLabel.toLowerCase()}
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          )}
        </section>
      )}

      {/* 3. School Overview & Quick Actions */}
      {isChildcare ? (
        <section aria-label="Live care and staffing" className="rounded-xl border border-[var(--line)] bg-white overflow-hidden shadow-2xs">
          <div className="border-b border-[var(--line)] bg-stone-50/40 px-4 py-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
              Live Care &amp; Staffing
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)]">
            {v.attendance && (
              <Link
                href="/attendance"
                className="group flex flex-col justify-between p-4 transition-colors hover:bg-[var(--bg-soft)]"
              >
                <span className="text-xs text-[var(--slate)] group-hover:text-[var(--navy)]">
                  Children on site
                </span>
                <span className="mt-1 text-xl font-semibold tabular-nums text-[var(--navy)]">
                  {legacyAttendance.error ? 'Unavailable' : doorPresence.checkedInNow}
                </span>
              </Link>
            )}
            <Link
              href="/staff?tab=timesheets"
              className="group flex flex-col justify-between p-4 transition-colors hover:bg-[var(--bg-soft)]"
            >
              <span className="text-xs text-[var(--slate)] group-hover:text-[var(--navy)]">
                Caregivers clocked in
              </span>
              <span className="mt-1 text-xl font-semibold tabular-nums text-[var(--navy)]">
                {openStaffEntries.error || allStaffMembers.error ? 'Unavailable' : clockedInCaregivers}
              </span>
            </Link>
          </div>
          {(links.length > 0 || v.daily_care) && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] bg-stone-50/30 px-4 py-2.5 text-xs">
              {links.length > 0 && (
                <nav aria-label="Quick actions" className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-medium text-[var(--slate)]">Quick access:</span>
                  {links.map((action, idx) => (
                    <span key={action.href} className="inline-flex items-center gap-3">
                      {idx > 0 && <span className="text-[var(--slate-light)]">·</span>}
                      <Link
                        href={action.href}
                        className="font-medium text-[var(--navy)] hover:underline"
                      >
                        {action.label}
                      </Link>
                    </span>
                  ))}
                </nav>
              )}
              {v.daily_care && (
                <Link
                  href="/classes/room-log"
                  className="ml-auto inline-flex items-center gap-1 font-semibold text-[var(--navy)] hover:underline"
                >
                  Open Room Log →
                </Link>
              )}
            </div>
          )}
        </section>
      ) : (
        <section aria-label="School overview" className="rounded-xl border border-[var(--line)] bg-white overflow-hidden shadow-2xs">
          <div className="border-b border-[var(--line)] bg-stone-50/40 px-4 py-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
              School Overview
            </h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)]">
            {overview.map((metric) => (
              <Link
                key={metric.href}
                href={metric.href}
                className="group flex flex-col justify-between p-4 transition-colors hover:bg-[var(--bg-soft)]"
              >
                <span className="text-xs text-[var(--slate)] transition-colors group-hover:text-[var(--navy)]">
                  {metric.label}
                </span>
                <span className="mt-1 text-xl font-semibold tabular-nums text-[var(--navy)]">
                  {metric.value}
                </span>
              </Link>
            ))}
          </div>
          {links.length > 0 && (
            <nav
              aria-label="Quick actions"
              className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--line)] bg-stone-50/30 px-4 py-2.5 text-xs"
            >
              <span className="font-medium text-[var(--slate)]">Quick access:</span>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {links.map((action, idx) => (
                  <span key={action.href} className="inline-flex items-center gap-3">
                    {idx > 0 && <span className="text-[var(--slate-light)]">·</span>}
                    <Link
                      href={action.href}
                      className="font-medium text-[var(--navy)] hover:underline"
                    >
                      {action.label}
                    </Link>
                  </span>
                ))}
              </div>
            </nav>
          )}
        </section>
      )}
    </div>
  )
}
