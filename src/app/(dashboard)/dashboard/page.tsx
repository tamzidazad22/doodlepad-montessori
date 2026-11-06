import OnboardingPrompt from '@/components/OnboardingPrompt'
import WeekCalendar from '@/components/WeekCalendar'
import ScheduleView from '@/components/ScheduleView'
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
import { addDays, localDateTime, mondayOf } from '@/lib/week-calendar'
import { getRequestUser } from '@/lib/auth/request-user'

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

  // Attendance figures are always for today, whichever week the calendar is showing.
  const [todaysSessions, legacyAttendance] = await Promise.all([
    admin
      .from('learning_sessions')
      .select('id,starts_at')
      .eq('school_id', schoolId)
      .in('status', ['planned', 'completed'])
      .gte('starts_at', `${addDays(today, -1)}T00:00:00Z`)
      .lt('starts_at', `${addDays(today, 2)}T00:00:00Z`),
    db.from('attendance').select('student_id,status').eq('school_id', schoolId).eq('date', today),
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
