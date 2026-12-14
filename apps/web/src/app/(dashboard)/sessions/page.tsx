import LearningWorkspace from '@/components/LearningWorkspace'
import WeekCalendar from '@/components/WeekCalendar'
import WallSchedule from '@/components/schedule/WallSchedule'
import type { WallSession } from '@/lib/wall-schedule'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, getRoleHomePath, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { detectArchetype } from '@/lib/modules'
import { loadSchoolWeek } from '@/lib/school-week'
import { addDays, addMonths, formatRange } from '@/lib/week-calendar'
import { getTeacherWorkspace } from '@/lib/portal-server'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'

export default async function SessionsPage({
  searchParams,
}: {
  searchParams: Promise<{
    week?: string
    class?: string
    teacher?: string
    view?: string
    session?: string
    calView?: string
    month?: string
  }>
}) {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (!isOperatorRole(role) && role !== 'teacher_guide') redirect(getRoleHomePath(role))

  const { schoolId, moduleVisibility } = await getPrimarySchoolContextForUser(user, role)
  const isElementary = detectArchetype(moduleVisibility) === 'elementary'
  const params = await searchParams

  if (isElementary && moduleVisibility.attendance && params.view === 'attendance') {
    return (
      <div className="mx-auto max-w-6xl p-4 md:p-8">
        <LearningWorkspace mode="period-attendance" />
      </div>
    )
  }

  const scheduleView = params.view === 'calendar' && !params.session ? 'calendar' : 'agenda'
  const calView: 'week' | 'month' = params.calView === 'month' ? 'month' : 'week'
  const isMonthView = calView === 'month'
  let weekOf: string | undefined
  let calendar = null
  let classroomId = ''
  let teacherId = ''
  if (schoolId) {
    const admin = createAdminClient()
    const teacherWorkspace = role === 'teacher_guide' ? await getTeacherWorkspace(user).catch(() => null) : null
    const assignedClasses = teacherWorkspace && teacherWorkspace.schoolId === schoolId ? teacherWorkspace.classes : []
    const schoolClasses = isOperatorRole(role)
      ? await admin.from('school_classes').select('id, name, grade_notes').eq('school_id', schoolId).eq('archived', false).order('name')
      : null
    const classrooms: { id: string; name: string; grade_notes?: string | null }[] = isOperatorRole(role) ? schoolClasses?.data ?? [] : assignedClasses
    classroomId = classrooms.find((classroom) => classroom.id === params.class)?.id ?? ''
    const staffMembersResult = isOperatorRole(role)
      ? await admin.from('staff_members').select('id, name, role').eq('school_id', schoolId).eq('status', 'active').order('name')
      : null
    const staffMembers = staffMembersResult?.data ?? []
    teacherId = staffMembers.find((staff) => staff.id === params.teacher)?.id ?? ''

    const activeMonth = params.month || (params.week ? params.week.slice(0, 7) : undefined)

    const { week, month, today, failed } = await loadSchoolWeek(
      admin,
      schoolId,
      params.week,
      role === 'teacher_guide' ? assignedClasses.map((classroom) => classroom.id) : undefined,
      {
        classId: classroomId || undefined,
        teacherId: teacherId || undefined,
      },
      {
        view: calView,
        monthParam: activeMonth,
      },
    )
    weekOf = week.start
    function scheduleHref(
      weekStart?: string,
      view = scheduleView,
      targetCalView = calView,
      targetMonth?: string,
    ) {
      const query = new URLSearchParams()
      if (targetCalView === 'month') {
        query.set('calView', 'month')
        if (targetMonth) query.set('month', targetMonth)
        else if (params.month) query.set('month', params.month)
      } else {
        if (weekStart) query.set('week', weekStart)
        if (targetCalView) query.set('calView', targetCalView)
      }
      if (classroomId) query.set('class', classroomId)
      if (teacherId) query.set('teacher', teacherId)
      if (view === 'calendar') query.set('view', 'calendar')
      return query.size ? `/sessions?${query}` : '/sessions'
    }
    const clearQuery = new URLSearchParams({ week: week.start })
    if (scheduleView === 'calendar') clearQuery.set('view', 'calendar')
    if (isMonthView) {
      clearQuery.set('calView', 'month')
      if (month?.monthKey) clearQuery.set('month', month.monthKey)
    }
    const clearFiltersHref = `/sessions?${clearQuery}`
    const attendanceQuery = new URLSearchParams({ view: 'attendance' })
    if (classroomId) attendanceQuery.set('class', classroomId)
    const wallSessions: WallSession[] = week.days.flatMap((day) =>
      day.events.map((event) => ({
        id: event.id,
        classroom: event.className,
        title: event.title,
        staff: event.teachers,
        date: day.date,
        startMin: event.startMin,
        endMin: event.endMin,
      })),
    )
    const wallDays = week.days.map((day) => ({
      date: day.date,
      weekday: day.weekday,
      label: new Date(`${day.date}T00:00:00Z`).toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
      }),
    }))
    const SCHEDULE_VIEWS = [
      { id: 'agenda', label: 'List view' },
      { id: 'calendar', label: 'Calendar view' },
    ] as const

    const prevHref = isMonthView
      ? scheduleHref(undefined, scheduleView, 'month', addMonths(month.monthKey, -1))
      : scheduleHref(addDays(week.start, -7), scheduleView, 'week')
    const nextHref = isMonthView
      ? scheduleHref(undefined, scheduleView, 'month', addMonths(month.monthKey, 1))
      : scheduleHref(addDays(week.start, 7), scheduleView, 'week')
    const todayHref = isMonthView
      ? scheduleHref(undefined, scheduleView, 'month', today.slice(0, 7))
      : scheduleHref(undefined, scheduleView, 'week')
    const weekViewHref = scheduleHref(week.start, scheduleView, 'week')
    const monthViewHref = scheduleHref(undefined, scheduleView, 'month', week.start.slice(0, 7))

    calendar = (
      <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Schedule view" className="flex gap-1">
            {SCHEDULE_VIEWS.map(({ id, label }) => (
              <Link
                key={id}
                href={scheduleHref(week.start, id)}
                aria-current={scheduleView === id ? 'page' : undefined}
                className={`rounded-lg px-3 py-2 text-sm font-semibold ${scheduleView === id ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'text-[var(--slate)] hover:bg-[var(--bg-soft)]'}`}
              >
                {label}
              </Link>
            ))}
          </nav>
          <WallSchedule sessions={wallSessions} days={wallDays} weekLabel={formatRange(week.start, week.end)} />
        </div>
        <form action="/sessions" method="get" className="flex flex-wrap items-end gap-3 rounded-xl border border-[var(--line)] bg-white p-3">
          <input type="hidden" name="week" value={week.start} />
          {scheduleView === 'calendar' && <input type="hidden" name="view" value="calendar" />}
          <input type="hidden" name="calView" value={calView} />
          {isMonthView && <input type="hidden" name="month" value={month.monthKey} />}
          <label className="space-y-1 text-sm font-medium" htmlFor="schedule-filter-class">
            <span className="block">Classroom / Grade</span>
            <select id="schedule-filter-class" name="class" defaultValue={classroomId} className="h-10 min-w-48 rounded-[10px] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] appearance-none focus:outline-none focus:ring-2 focus:ring-[var(--emerald)] shadow-2xs">
              <option value="">All classrooms</option>
              {classrooms.map((classroom) => (
                <option key={classroom.id} value={classroom.id}>
                  {classroom.name}{classroom.grade_notes ? ` (${classroom.grade_notes})` : ''}
                </option>
              ))}
            </select>
          </label>
          {isOperatorRole(role) && (
            <label className="space-y-1 text-sm font-medium" htmlFor="schedule-filter-teacher">
              <span className="block">Teacher / Guide</span>
              <select id="schedule-filter-teacher" name="teacher" defaultValue={teacherId} className="h-10 min-w-48 rounded-[10px] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] appearance-none focus:outline-none focus:ring-2 focus:ring-[var(--emerald)] shadow-2xs">
                <option value="">All teachers &amp; guides</option>
                {staffMembers.map((staff) => <option key={staff.id} value={staff.id}>{staff.name}</option>)}
              </select>
            </label>
          )}
          <button type="submit" className="inline-flex h-10 items-center justify-center rounded-[7px] border-2 border-[var(--navy)] bg-[var(--navy)] px-4 py-2 text-sm font-bold text-white shadow-2xs hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_var(--navy)] active:translate-x-0 active:translate-y-0 transition-all">Apply</button>
          {(classroomId || teacherId) && (
            <Link href={clearFiltersHref} className="self-end rounded-lg px-3 py-2 text-sm font-medium text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-[var(--navy)]">
              Clear filters
            </Link>
          )}
          {isElementary && moduleVisibility.attendance && (
            <Link className="self-end px-2 py-2 text-sm font-medium underline" href={`/sessions?${attendanceQuery}`}>Period attendance</Link>
          )}
        </form>
        <WeekCalendar
          week={week}
          month={month}
          today={today}
          calView={calView}
          navigationOnly={scheduleView !== 'calendar'}
          prevHref={prevHref}
          nextHref={nextHref}
          todayHref={todayHref}
          weekViewHref={weekViewHref}
          monthViewHref={monthViewHref}
          sessionQuery={new URLSearchParams({
            ...(isMonthView ? { calView: 'month', month: month.monthKey } : { week: week.start, calView: 'week' }),
            ...(scheduleView === 'calendar' ? { view: 'calendar' } : {}),
            ...(classroomId ? { class: classroomId } : {}),
            ...(teacherId ? { teacher: teacherId } : {}),
          }).toString()}
        />
        {(failed || schoolClasses?.error) && (
          <p role="alert" className="text-sm text-red-700">
            Some sessions or classrooms could not be loaded. Refresh to try again.
          </p>
        )}
      </>
    )
  }
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      <LearningWorkspace calendar={calendar} classId={classroomId} heading={isElementary ? 'Bell schedule' : undefined}
        scheduleView={calendar ? scheduleView : 'agenda'} weekOf={weekOf} />
    </div>
  )
}
