import OnboardingPrompt from '@/components/OnboardingPrompt'
import { isUuid } from '@/lib/curriculum'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { ArrowRight, ShieldCheck } from 'lucide-react'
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

  const formattedToday = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${today}T12:00:00Z`))

  // Today's Rhythm events
  const todayEvents = ((schoolWeek?.week.days as Array<{ date: string; events: any[] }>)?.find((d) => d.date === today)?.events ?? []) as any[]

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      {/* 1. Calm Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="truncate text-2xl font-bold tracking-tight text-[var(--navy)] sm:text-3xl">
              {greeting}, {school.data?.name || 'Oak Grove'}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-white px-2.5 py-0.5 text-xs font-bold text-[var(--navy)] shadow-2xs">
              <span aria-hidden="true">{taxonomy.modelEmoji}</span>
              <span>{taxonomy.modelLabel}</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <Link
                href="/settings"
                className="text-[11px] font-semibold text-[var(--slate)] hover:text-[var(--navy)] hover:underline"
              >
                Configure model
              </Link>
            </span>
          </div>
          <p className="mt-1 text-sm text-[var(--slate)]">{formattedToday}</p>
        </div>
      </header>

      <OnboardingPrompt operatorId={user.id} state={setup} />

      {isChildcare ? (
        <section aria-label="Live care and staffing" className="flex flex-wrap items-center justify-between gap-4 rounded-[13px] border border-[var(--line)] bg-white p-4">
          <dl className="flex flex-wrap gap-x-6 gap-y-2">
            {v.attendance && (
              <div>
                <dt className="text-sm text-[var(--slate)]">Children on site</dt>
                <dd className="font-semibold tabular-nums text-[var(--navy)]">{legacyAttendance.error ? 'Unavailable' : doorPresence.checkedInNow}</dd>
              </div>
            )}
            <div>
              <dt className="text-sm text-[var(--slate)]">Caregivers clocked in</dt>
              <dd className="font-semibold tabular-nums text-[var(--navy)]">
                {openStaffEntries.error || allStaffMembers.error ? 'Unavailable' : clockedInCaregivers}
              </dd>
            </div>
          </dl>
          {v.daily_care && (
            <Link href="/classes/room-log" className="rounded-[9px] bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--navy-hover)]">
              Open Room Log
            </Link>
          )}
        </section>
      ) : (
      <>
      {/* 2. Morning Operations Command Center (4 Telemetry Cards) */}
      <section aria-label="Morning Operations Command Center" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Attendance / Presence */}
        <div className="flex flex-col justify-between rounded-[12px] border border-[var(--line)] bg-white p-5 transition-all hover:border-[var(--navy)] hover:shadow-md">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                {taxonomy.telemetry.card1.title}
              </span>
              <span className="inline-flex items-center min-h-[20px] rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                {doorPresence.presencePercentage}% {archetype === 'elementary' ? 'present' : 'presence'}
              </span>
            </div>
            <div className="mt-3 text-3xl font-extrabold tracking-tight text-[var(--navy)]">
              {doorPresence.checkedInNow} / {doorPresence.totalActive}
            </div>
            <p className="mt-1 text-xs text-[var(--slate)]">
              {archetype === 'microschool'
                ? `Learners checked in today (${doorPresence.presencePercentage}%)`
                : archetype === 'elementary'
                    ? `Students present for period attendance (${doorPresence.presencePercentage}%)`
                    : `Students checked in today (${doorPresence.presencePercentage}%)`}
            </p>
          </div>
          <div className="mt-4 border-t border-slate-100 pt-3">
            <Link
              href={taxonomy.telemetry.card1.actionHref}
              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--navy)] hover:text-emerald-700 hover:underline"
            >
              {taxonomy.telemetry.card1.actionLabel}
            </Link>
          </div>
        </div>

        {/* Card 2: Staff / Guides / Caregivers / Faculty on Duty */}
        <div className="flex flex-col justify-between rounded-[12px] border border-[var(--line)] bg-white p-5 transition-all hover:border-[var(--navy)] hover:shadow-md">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                {taxonomy.telemetry.card2.title}
              </span>
              <span className="inline-flex items-center min-h-[20px] rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                {archetype === 'elementary' ? 'Clocked In' : 'Active'}
              </span>
            </div>
            <div className="mt-3 text-3xl font-extrabold tracking-tight text-[var(--navy)]">
              {activeStaffClockEntries.length}
            </div>
            <p className="mt-1 text-xs text-[var(--slate)]">
              {archetype === 'microschool'
                ? activeStaffClockEntries.length === 1 ? '1 guide active on clock' : `${activeStaffClockEntries.length} guides active on clock`
                : archetype === 'elementary'
                    ? activeStaffClockEntries.length === 1 ? '1 teacher clocked in' : `${activeStaffClockEntries.length} teachers clocked in`
                    : activeStaffClockEntries.length === 1 ? '1 staff active' : `${activeStaffClockEntries.length} staff active`}
            </p>
          </div>
          <div className="mt-4 border-t border-slate-100 pt-3">
            <Link
              href={taxonomy.telemetry.card2.actionHref}
              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--navy)] hover:text-emerald-700 hover:underline"
            >
              {taxonomy.telemetry.card2.actionLabel}
            </Link>
          </div>
        </div>

        {/* Card 3: Pedagogy / Daily Care / Portfolios / Gradebook */}
        <div className="flex flex-col justify-between rounded-[12px] border border-[var(--line)] bg-white p-5 transition-all hover:border-[var(--navy)] hover:shadow-md">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                {taxonomy.telemetry.card3.title}
              </span>
              <span className="inline-flex items-center min-h-[20px] rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                {archetype === 'microschool'
                  ? 'Inquiry Led'
                  : archetype === 'elementary'
                      ? 'Standards'
                      : 'Active'}
              </span>
            </div>
            <div className="mt-3 text-3xl font-extrabold tracking-tight text-[var(--navy)]">
              {curriculumPlans > 0 ? curriculumPlans : activeStudents}
            </div>
            <p className="mt-1 text-xs text-[var(--slate)]">
              {taxonomy.telemetry.card3.subtext}
            </p>
          </div>
          <div className="mt-4 border-t border-slate-100 pt-3">
            <Link
              href={taxonomy.telemetry.card3.actionHref}
              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--navy)] hover:text-emerald-700 hover:underline"
            >
              {taxonomy.telemetry.card3.actionLabel}
            </Link>
          </div>
        </div>

        {/* Card 4: Tuition & Billing / ESA Vouchers / Fees */}
        <div className="flex flex-col justify-between rounded-[12px] border border-[var(--line)] bg-white p-5 transition-all hover:border-[var(--navy)] hover:shadow-md">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                {taxonomy.telemetry.card4.title}
              </span>
              {overdue > 0 ? (
                <span className="inline-flex items-center min-h-[20px] rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                  {overdue} overdue
                </span>
              ) : (
                <span className="inline-flex items-center min-h-[20px] rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                  Current
                </span>
              )}
            </div>
            <div className="mt-3 text-3xl font-extrabold tracking-tight text-[var(--navy)]">
              {unpaid.length}
            </div>
            <p className="mt-1 text-xs text-[var(--slate)]">
              {overdue > 0 ? (
                <span className="font-semibold text-amber-700">
                  {archetype === 'microschool'
                    ? `${overdue} overdue · Voucher tracking`
                    : `${overdue} accounts overdue`}
                </span>
              ) : (
                archetype === 'microschool'
                  ? 'All accounts current · ESA eligible'
                  : 'All accounts current'
              )}
            </p>
          </div>
          <div className="mt-4 border-t border-slate-100 pt-3">
            <Link
              href={taxonomy.telemetry.card4.actionHref}
              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--navy)] hover:text-emerald-700 hover:underline"
            >
              {taxonomy.telemetry.card4.actionLabel}
            </Link>
          </div>
        </div>
      </section>

      {/* 3. Quick Actions Bar */}
      <nav aria-label="Quick actions" className="flex flex-wrap items-center gap-2.5">
        <span className="mr-1 font-bold uppercase tracking-wider text-[11px] text-[var(--slate)]">
          Quick Actions:
        </span>
        {quickActions.map((action) => (
          <Link
            key={action.label}
            href={action.href}
            className="inline-flex items-center gap-1.5 rounded-[7px] border-2 border-[var(--navy)] bg-white px-3 py-1.5 text-xs font-bold text-[var(--navy)] shadow-2xs transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[2px_2px_0_var(--navy)] active:translate-x-0 active:translate-y-0"
          >
            <span>{action.label}</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        ))}
      </nav>
      </>
      )}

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

      {/* 4. Main Layout: Today's Rhythm + Action Items */}
      <div className={isChildcare ? "space-y-6" : "grid grid-cols-1 gap-6 lg:grid-cols-3"}>
        {/* Today's Rhythm (2/3 width) */}
        {v.scheduling && !isChildcare && <section aria-label="Today's Rhythm" className="space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between pb-1">
            <div>
              <h2 className="text-base font-bold text-[var(--navy)] sm:text-lg">Today&apos;s Rhythm</h2>
              <p className="text-xs text-[var(--slate)]">
                {todayEvents.length === 1
                  ? `1 ${taxonomy.groupLabel.toLowerCase()} session scheduled`
                  : `${todayEvents.length} ${taxonomy.groupLabel.toLowerCase()} sessions scheduled`}
              </p>
            </div>
            <Link
              href="/sessions"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--navy)] hover:underline"
            >
              View Full {taxonomy.scheduleLabel} →
            </Link>
          </div>

          {todayEvents.length > 0 ? (
            <div className="overflow-hidden rounded-[12px] border border-[var(--line)] bg-white shadow-xs">
              <div className="divide-y divide-slate-100">
                {todayEvents.map((event) => {
                  const startTimeStr = formatTimeInSchoolZone(event.startsAt, timeZone)
                  const endTimeStr = formatTimeInSchoolZone(event.endsAt, timeZone)
                  const timeParts = startTimeStr.split(' ')
                  const timeDigits = timeParts[0] || startTimeStr
                  const timeAmPm = timeParts[1] || ''
                  const teacherText = event.teachers.length
                    ? event.teachers.join(', ')
                    : `No ${taxonomy.teacherLabel.toLowerCase()} assigned`

                  return (
                    <div
                      key={event.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 transition-colors hover:bg-slate-50/60"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-[48px] py-1 border-2 border-[var(--navy)] rounded-[8px] text-center shrink-0 bg-slate-50">
                          <span className="block text-[11px] font-extrabold leading-tight text-[var(--navy)]">
                            {timeDigits}
                          </span>
                          {timeAmPm && (
                            <span className="block text-[9px] font-bold uppercase tracking-wider text-[var(--slate)]">
                              {timeAmPm}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-[var(--slate)]">
                              {startTimeStr} - {endTimeStr}
                            </span>
                            <span className="text-xs text-slate-300">·</span>
                            <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-[5px] border border-emerald-200">
                              {event.className}
                            </span>
                          </div>
                          <h3 className="mt-1 truncate text-sm font-bold text-[var(--navy)] sm:text-base">
                            {event.title}
                          </h3>
                          <p className="mt-0.5 text-xs text-[var(--slate)]">
                            {taxonomy.teacherLabel}: <span className="font-semibold text-[var(--navy)]">{teacherText}</span>
                          </p>
                        </div>
                      </div>
                      <Link
                        href="/sessions"
                        className="shrink-0 text-xs font-bold text-[var(--navy)] hover:text-emerald-700 hover:underline sm:text-right"
                      >
                        Details →
                      </Link>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            <div className="rounded-[12px] border border-[var(--line)] bg-white p-8 text-center shadow-xs">
              <p className="text-sm font-bold text-[var(--navy)]">No scheduled {taxonomy.groupLabel.toLowerCase()} sessions today. Enjoy your day!</p>
              <p className="mt-1 text-xs text-[var(--slate)]">Check the full {taxonomy.scheduleLabel.toLowerCase()} to plan upcoming routines.</p>
              <div className="mt-4">
                <Link
                  href="/sessions"
                  className="inline-flex items-center gap-1.5 rounded-[7px] border-2 border-[var(--navy)] bg-white px-3.5 py-1.5 text-xs font-bold text-[var(--navy)] shadow-2xs transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[2px_2px_0_var(--navy)] active:translate-x-0 active:translate-y-0"
                >
                  View Full {taxonomy.scheduleLabel} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}
        </section>}

        {/* Needs Attention Panel (1/3 width) */}
        <section id="attention" aria-label="Needs attention" className="space-y-3 lg:col-span-1">
          <div className="flex items-center justify-between pb-1">
            <div>
              <h2 className="text-base font-bold text-[var(--navy)] sm:text-lg">Needs Attention</h2>
              <p className="text-xs text-[var(--slate)]">
                {pending.length === 0
                  ? 'All systems clear'
                  : `${pending.length} ${pending.length === 1 ? 'item requires review' : 'items require review'}`}
              </p>
            </div>
          </div>

          {pending.length > 0 ? (
            <ul className="divide-y divide-slate-100 rounded-[12px] border border-[var(--line)] bg-white shadow-xs overflow-hidden">
              {pending.map((t) => (
                <li key={t.label}>
                  <Link
                    href={t.href}
                    className="flex items-center justify-between gap-3 p-3.5 text-sm transition-colors hover:bg-[var(--bg-soft)]"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-amber-300 bg-amber-50 px-1.5 text-xs font-extrabold text-amber-800">
                        {t.count}
                      </span>
                      <span className="font-bold text-[var(--navy)]">{t.label}</span>
                    </span>
                    <ArrowRight className="h-4 w-4 text-[var(--slate-light)]" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-[12px] border border-[var(--line)] bg-white p-5 text-center shadow-xs">
              <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 mb-2">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <p className="text-sm font-bold text-[var(--navy)]">All systems clear</p>
              <p className="mt-1 text-xs text-[var(--slate)]">
                No pending operational items require your attention right now.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
