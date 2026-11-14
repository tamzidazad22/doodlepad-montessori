import OnboardingPrompt from '@/components/OnboardingPrompt'
import WeekCalendar from '@/components/WeekCalendar'
import ScheduleView from '@/components/ScheduleView'
import { isUuid } from '@/lib/curriculum'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  ArrowRight,
  Clock,
  LogIn,
  Users,
  CreditCard,
  ShieldCheck,
  ShieldAlert,
  FileSpreadsheet,
} from 'lucide-react'
import Link from 'next/link'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { redirect } from 'next/navigation'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { loadSetup } from '@/lib/onboarding-server'
import { loadSchoolWeek } from '@/lib/school-week'
import { addDays, localDateTime, mondayOf } from '@/lib/week-calendar'
import { getRequestUser } from '@/lib/auth/request-user'
import {
  calculateAttendancePresenceStats,
  calculateSafetyGuardianCompliance,
} from '@/lib/operations-command'
import { formatTimeInSchoolZone } from '@/lib/attendance-timeclock'
import { loadFieldTripRoster } from '@/lib/field-trip-server'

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
  // One view at a time: a class wins over a teacher, and anything that is not an id is ignored.
  const classFilter = isUuid(classParam) ? classParam : ''
  const teacherFilter = !classFilter && isUuid(teacherParam) ? teacherParam : ''

  const [school, schoolWeek, students, setup, invoices, classRows, teacherRows] = await Promise.all([
    db.from('schools').select('name').eq('id', schoolId).single(),
    loadSchoolWeek(admin, schoolId, weekParam, undefined, {
      classId: classFilter || undefined,
      teacherId: teacherFilter || undefined,
    }),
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
    admin
      .from('school_classes')
      .select('id,name')
      .eq('school_id', schoolId)
      .eq('archived', false)
      .order('name'),
    admin
      .from('staff_members')
      .select('id,name,email')
      .eq('school_id', schoolId)
      .eq('role', 'teacher_guide')
      .order('name'),
  ])
  const classChoices = (classRows.data ?? []).map((c) => ({ id: c.id as string, name: c.name as string }))
  const teacherChoices = (teacherRows.data ?? []).map((t) => ({
    id: t.id as string,
    name: (t.name as string) || (t.email as string),
  }))
  const viewQuery = classFilter ? `&class=${classFilter}` : teacherFilter ? `&teacher=${teacherFilter}` : ''
  const viewOnly = viewQuery ? `?${viewQuery.slice(1)}` : ''
  const { week, today, timeZone } = schoolWeek

  // Attendance figures and operational telemetry are always for today, whichever week the calendar is showing.
  const [
    todaysSessions,
    legacyAttendance,
    openStaffEntries,
    allStaffMembers,
    familiesRows,
    fieldTripRoster,
  ] = await Promise.all([
    admin
      .from('learning_sessions')
      .select('id,starts_at')
      .eq('school_id', schoolId)
      .in('status', ['planned', 'completed'])
      .gte('starts_at', `${addDays(today, -1)}T00:00:00Z`)
      .lt('starts_at', `${addDays(today, 2)}T00:00:00Z`),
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
      .select('id,name,email')
      .eq('school_id', schoolId),
    admin
      .from('families')
      .select('id,name,secondary_parent_name,secondary_parent_email,secondary_parent_phone')
      .eq('school_id', schoolId),
    loadFieldTripRoster(admin, schoolId).catch(() => []),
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

  // Attendance can be taken from the Students page or per session by a teacher; count both.
  const todaysRecords = (records.data ?? []).filter((r) => r.attendance !== 'unknown')
  const attendanceTaken = (legacyAttendance.data?.length ?? 0) > 0 || todaysRecords.length > 0
  const present = new Set(
    [
      ...(legacyAttendance.data ?? []).map((r) => ({ studentId: r.student_id as string, status: r.status as string })),
      ...todaysRecords.map((r) => ({ studentId: r.student_id as string, status: r.attendance as string })),
    ]
      .filter((r) => r.status === 'present' || r.status === 'late')
      .map((r) => r.studentId),
  ).size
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

  // Safety & guardian compliance
  const missingEmergencyContactsCount = (fieldTripRoster || []).filter(
    (s) => !s.emergencyContacts || s.emergencyContacts.length === 0
  ).length

  const safetyCompliance = calculateSafetyGuardianCompliance({
    families: (familiesRows.data ?? []).map((f) => ({
      id: f.id as string,
      name: f.name as string,
      secondary_parent_name: f.secondary_parent_name as string | null,
    })),
    studentsMissingEmergencyContactsCount: missingEmergencyContactsCount,
  })

  const unpaid = invoices.data ?? []
  const overdue = unpaid.filter((i) => i.due_date && i.due_date < today).length
  const currencies = new Set(unpaid.map((i) => i.currency || 'USD'))
  const unpaidTotal = unpaid.reduce((sum, i) => sum + Number(i.amount || 0), 0)
  const unpaidLabel =
    currencies.size === 1
      ? new Intl.NumberFormat('en-CA', {
          style: 'currency',
          currency: [...currencies][0],
          currencyDisplay: 'narrowSymbol',
          maximumFractionDigits: 0,
        }).format(unpaidTotal)
      : `${unpaid.length} invoice${unpaid.length === 1 ? '' : 's'}`

  // Review of submitted work is not listed here yet: the older assignment and quiz reviews no
  // longer have a screen to open, and the newer student submissions are reviewed under Progress.
  const attention = [
    {
      count: overdue,
      label: overdue === 1 ? 'Overdue invoice' : 'Overdue invoices',
      href: '/billing',
      visible: v.billing,
      failed: Boolean(invoices.error),
    },
    {
      count: todayWeekday < 5 && activeStudents > 0 && !attendanceTaken ? 1 : 0,
      label: 'Attendance not taken today',
      href: '/students',
      visible: true,
      failed: false,
    },
  ].filter((t) => t.visible)
  const pending = attention.filter((t) => !t.failed && t.count > 0)
  const failed = attention.some((t) => t.failed) || Boolean(students.error)

  const facts = [
    {
      key: 'students',
      href: '/students',
      text: `${activeStudents} active ${activeStudents === 1 ? 'student' : 'students'}`,
    },
    ...(attendanceTaken
      ? [{ key: 'present', href: '/students', text: `${present} present today` }]
      : []),
    ...(v.billing && unpaid.length
      ? [
          {
            key: 'unpaid',
            href: '/billing',
            text: `${unpaidLabel} unpaid${overdue ? ` · ${overdue} overdue` : ''}`,
          },
        ]
      : []),
  ]

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold tracking-tight text-[var(--navy)] sm:text-3xl">
            {school.data?.name || 'Your school'}
          </h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-sm text-[var(--slate)]">
            {facts.map((f, i) => (
              <span key={f.key} className="inline-flex items-center gap-2">
                {i > 0 && <span aria-hidden>·</span>}
                <Link href={f.href} className="hover:text-[var(--navy)] hover:underline">
                  {f.text}
                </Link>
              </span>
            ))}
          </p>
        </div>
      </header>

      <OnboardingPrompt operatorId={user.id} state={setup} />

      {/* Morning Operations Command Center */}
      <section
        aria-label="Morning Operations Command Center"
        className="rounded-2xl border border-[var(--line)] bg-white p-5 shadow-sm space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <h2 className="text-base font-bold text-[var(--navy)] sm:text-lg">
                Morning Operations Command Center
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--slate)]">
              Live campus presence, staffing, pickup compliance, and billing health
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-[var(--bg-soft)] border border-[var(--line)] px-3 py-1 text-xs font-semibold text-[var(--navy)]">
              {today}
            </span>
            <Link
              href="/attendance"
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--navy)] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[var(--navy-light)]"
            >
              Open Door Tablet <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* 4 Operations Grid Tiles */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Tile 1: Live Door Presence */}
          <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--slate)]">
                <span className="flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-[var(--navy)]" />
                  Live Door Presence
                </span>
                <span className="font-bold text-[var(--navy)]">{doorPresence.presencePercentage}%</span>
              </div>
              <div className="mt-2 text-xl font-bold tracking-tight text-[var(--navy)]">
                {doorPresence.presentCount} / {doorPresence.totalActive}
              </div>
              <p className="text-xs text-[var(--slate)] mt-0.5">
                {doorPresence.checkedInNow} checked in now
                {doorPresence.checkedOut > 0 ? ` · ${doorPresence.checkedOut} checked out` : ''}
              </p>

              {/* Progress bar */}
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${doorPresence.presencePercentage}%` }}
                />
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-[var(--line)]">
              <Link
                href="/attendance"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--navy)] hover:underline"
              >
                Open Door Tablet <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>

          {/* Tile 2: On-Duty Staff */}
          <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--slate)]">
                <span className="flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-[var(--navy)]" />
                  On-Duty Staff
                </span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  {activeStaffClockEntries.length} Active
                </span>
              </div>
              <div className="mt-2 text-xl font-bold tracking-tight text-[var(--navy)]">
                {activeStaffClockEntries.length}{' '}
                <span className="text-sm font-normal text-[var(--slate)]">
                  {activeStaffClockEntries.length === 1 ? 'guide active' : 'guides active'}
                </span>
              </div>

              {/* Active Guides List */}
              <div className="mt-2.5 flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                {activeStaffClockEntries.length > 0 ? (
                  activeStaffClockEntries.map((st) => (
                    <span
                      key={st.id}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-white px-2 py-0.5 text-[11px] font-medium text-[var(--navy)] shadow-2xs"
                      title={`Clocked in at ${st.clockInFormatted}`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                      <span className="truncate max-w-[120px]">{st.name}</span>
                      <span className="text-[10px] text-[var(--slate)]">({st.clockInFormatted})</span>
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-[var(--slate)] italic">No staff clocked in right now</span>
                )}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-[var(--line)]">
              <Link
                href="/staff?tab=timesheets"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--navy)] hover:underline"
              >
                View Staff Timesheets <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>

          {/* Tile 3: Tuition & Subsidy Pulse */}
          <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--slate)]">
                <span className="flex items-center gap-1.5">
                  <CreditCard className="h-4 w-4 text-[var(--navy)]" />
                  Tuition & Subsidy Pulse
                </span>
                {overdue > 0 && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    {overdue} Overdue
                  </span>
                )}
              </div>
              <div className="mt-2 text-xl font-bold tracking-tight text-[var(--navy)]">
                {unpaidLabel}
              </div>
              <p className="text-xs text-[var(--slate)] mt-0.5">
                {overdue > 0 ? `${overdue} overdue · ` : ''}
                {unpaid.length} sent invoices
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-[var(--line)]">
              <Link
                href="/billing"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--navy)] hover:underline"
              >
                Review Invoices & Subsidies <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>

          {/* Tile 4: Safety & Guardian Compliance */}
          <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--slate)]">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[var(--navy)]" />
                  Pickup & Safety
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    safetyCompliance.missingEmergencyContactsCount > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {safetyCompliance.compliancePercentage}% Pickup Ready
                </span>
              </div>
              <div className="mt-2 text-xl font-bold tracking-tight text-[var(--navy)]">
                {safetyCompliance.familiesWithSecondaryGuardian} / {safetyCompliance.totalFamilies}
              </div>
              <p className="text-xs text-[var(--slate)] mt-0.5">
                {safetyCompliance.missingEmergencyContactsCount > 0 ? (
                  <span className="text-amber-700 font-medium">
                    {safetyCompliance.missingEmergencyContactsCount} missing emergency contacts
                  </span>
                ) : (
                  <span>All emergency contacts verified</span>
                )}
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-[var(--line)]">
              <Link
                href="/families"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--navy)] hover:underline"
              >
                Manage Family Pickups <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>

        {/* Quick Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
            Quick Actions:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/attendance?view=headcount"
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50/80 px-3 py-1.5 text-xs font-semibold text-red-800 shadow-sm transition hover:bg-red-100"
            >
              <ShieldAlert className="h-3.5 w-3.5 text-red-600" />
              Emergency Headcount
            </Link>
            <Link
              href="/attendance"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--navy)] shadow-sm transition hover:bg-slate-50"
            >
              <LogIn className="h-3.5 w-3.5 text-emerald-600" />
              Door Tablet Mode
            </Link>
            <Link
              href="/staff"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--navy)] shadow-sm transition hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-blue-600" />
              Export Payroll
            </Link>
            <Link
              href="/billing"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--navy)] shadow-sm transition hover:bg-slate-50"
            >
              <CreditCard className="h-3.5 w-3.5 text-purple-600" />
              Review Invoices
            </Link>
          </div>
        </div>
      </section>

      {v.scheduling && (
        <ScheduleView
          classes={classChoices}
          teachers={teacherChoices}
          classId={classFilter}
          teacherId={teacherFilter}
          week={weekParam && week.start !== mondayOf(today) ? week.start : ''}
        />
      )}
      {v.scheduling && (
        <WeekCalendar
          week={week}
          today={today}
          prevHref={`/dashboard?week=${addDays(week.start, -7)}${viewQuery}`}
          nextHref={`/dashboard?week=${addDays(week.start, 7)}${viewQuery}`}
          todayHref={`/dashboard${viewOnly}`}
          scheduleHref="/sessions"
        />
      )}
      {v.scheduling && schoolWeek.failed && (
        <p role="alert" className="text-sm text-red-700">
          Some sessions could not be loaded. Refresh to try again.
        </p>
      )}

      {failed && (
        <p role="alert" className="text-sm text-red-700">
          Some figures could not be loaded. Refresh to try again.
        </p>
      )}

      {pending.length > 0 && (
        <section aria-label="Needs attention">
          <h2 className="text-sm font-semibold text-[var(--navy)]">Needs attention</h2>
          <ul className="mt-2 divide-y divide-[var(--line)] rounded-[13px] border border-[var(--line)] bg-white">
            {pending.map((t) => (
              <li key={t.label}>
                <Link
                  href={t.href}
                  className="flex items-center justify-between gap-4 px-4 py-3 text-sm transition-colors hover:bg-[var(--bg)]"
                >
                  <span className="flex items-center gap-3">
                    <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-amber-50 px-1.5 text-xs font-bold text-amber-800">
                      {t.count}
                    </span>
                    <span className="font-medium text-[var(--navy)]">{t.label}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-[var(--slate-light)]" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
