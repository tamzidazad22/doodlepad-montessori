import LearningWorkspace from '@/components/LearningWorkspace'
import WeekCalendar from '@/components/WeekCalendar'
import WallSchedule from '@/components/schedule/WallSchedule'
import type { WallSession } from '@/lib/wall-schedule'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, getRoleHomePath, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { detectArchetype } from '@/lib/modules'
import { loadSchoolWeek } from '@/lib/school-week'
import { addDays, formatRange } from '@/lib/week-calendar'
import { getTeacherWorkspace } from '@/lib/portal-server'
import Link from 'next/link'
import WeeklyThemeBanner from '@/components/WeeklyThemeBanner'
import { loadCurrentTheme } from '@/lib/weekly-theme-server'
import { weeklyThemesEnabled, type WeeklyTheme } from '@/lib/weekly-theme'
import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'

export default async function SessionsPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; class?: string; teacher?: string; view?: string; session?: string }>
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

  const scheduleView = params.view === 'agenda' || params.session ? 'agenda' : 'calendar'
  let weekOf: string | undefined
  let calendar = null
  let classroomId = ''
  let teacherId = ''
  let weeklyTheme: WeeklyTheme | null = null
  if (schoolId) {
    const admin = createAdminClient()
    const teacherWorkspace = role === 'teacher_guide' ? await getTeacherWorkspace(user).catch(() => null) : null
    const assignedClasses = teacherWorkspace && teacherWorkspace.schoolId === schoolId ? teacherWorkspace.classes : []
    const schoolClasses = isOperatorRole(role)
      ? await admin.from('school_classes').select('id, name, grade_level').eq('school_id', schoolId).eq('archived', false).order('name')
      : null
    const classrooms: { id: string; name: string; grade_level?: string | null }[] = isOperatorRole(role) ? schoolClasses?.data ?? [] : assignedClasses
    classroomId = classrooms.find((classroom) => classroom.id === params.class)?.id ?? ''
    const staffMembersResult = isOperatorRole(role)
      ? await admin.from('staff_members').select('id, name, role').eq('school_id', schoolId).eq('status', 'active').order('name')
      : null
    const staffMembers = staffMembersResult?.data ?? []
    teacherId = staffMembers.find((staff) => staff.id === params.teacher)?.id ?? ''

    const { week, today, failed } = await loadSchoolWeek(
      admin,
      schoolId,
      params.week,
      role === 'teacher_guide' ? assignedClasses.map((classroom) => classroom.id) : undefined,
      {
        classId: classroomId || undefined,
        teacherId: teacherId || undefined,
      },
    )
    weekOf = week.start
    // This week's theme: the school-wide one, or one for the selected class (teachers: their own classes only).
    // Any failure (including the table not existing yet) just means no banner.
    if (weeklyThemesEnabled(moduleVisibility)) {
      try {
        const themeClassIds = [classroomId, ...(role === 'teacher_guide' ? assignedClasses.map((c) => c.id) : [])].filter(Boolean)
        weeklyTheme = await loadCurrentTheme(schoolId, { classIds: [...new Set(themeClassIds)] })
      } catch {
        weeklyTheme = null
      }
    }
    function scheduleHref(weekStart?: string, view = scheduleView) {
      const query = new URLSearchParams()
      if (weekStart) query.set('week', weekStart)
      if (classroomId) query.set('class', classroomId)
      if (teacherId) query.set('teacher', teacherId)
      if (view === 'agenda') query.set('view', 'agenda')
      return query.size ? `/sessions?${query}` : '/sessions'
    }
    const clearQuery = new URLSearchParams({ week: week.start })
    if (scheduleView === 'agenda') clearQuery.set('view', 'agenda')
    const clearFiltersHref = `/sessions?${clearQuery}`
    const attendanceQuery =new URLSearchParams({ view: 'attendance' })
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
    calendar = (
      <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Schedule view" className="flex gap-1">
            {(['calendar', 'agenda'] as const).map((view) => (
              <Link key={view} href={scheduleHref(week.start, view)}
                aria-current={scheduleView === view ? 'page' : undefined}
                className={`rounded-lg px-3 py-2 text-sm font-semibold capitalize ${scheduleView === view ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'text-[var(--slate)] hover:bg-[var(--bg-soft)]'}`}>
                {view}
              </Link>
            ))}
          </nav>
          <WallSchedule sessions={wallSessions} days={wallDays} weekLabel={formatRange(week.start, week.end)} />
        </div>
        <form action="/sessions" method="get" className="flex flex-wrap items-end gap-3 rounded-xl border border-[var(--line)] bg-white p-3">
          <input type="hidden" name="week" value={week.start} />
          {scheduleView === 'agenda' && <input type="hidden" name="view" value="agenda" />}
          <label className="space-y-1 text-sm font-medium" htmlFor="schedule-filter-class">
            <span className="block">Classroom / Grade</span>
            <select id="schedule-filter-class" name="class" defaultValue={classroomId} className="min-w-48 rounded-lg border border-[var(--line)] bg-white px-3 py-2">
              <option value="">All classrooms</option>
              {classrooms.map((classroom) => (
                <option key={classroom.id} value={classroom.id}>
                  {classroom.name}{classroom.grade_level ? ` (${classroom.grade_level})` : ''}
                </option>
              ))}
            </select>
          </label>
          {isOperatorRole(role) && (
            <label className="space-y-1 text-sm font-medium" htmlFor="schedule-filter-teacher">
              <span className="block">Teacher / Guide</span>
              <select id="schedule-filter-teacher" name="teacher" defaultValue={teacherId} className="min-w-48 rounded-lg border border-[var(--line)] bg-white px-3 py-2">
                <option value="">All teachers &amp; guides</option>
                {staffMembers.map((staff) => <option key={staff.id} value={staff.id}>{staff.name}</option>)}
              </select>
            </label>
          )}
          <button type="submit" className="rounded-lg bg-[var(--navy)] px-3 py-2 text-sm font-semibold text-white">Apply</button>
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
          today={today}
          navigationOnly={scheduleView === 'agenda'}
          prevHref={scheduleHref(addDays(week.start, -7))}
          nextHref={scheduleHref(addDays(week.start, 7))}
          todayHref={scheduleHref()}
          sessionQuery={new URLSearchParams({
            week: week.start,
            view: 'agenda',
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
      {weeklyTheme && <WeeklyThemeBanner theme={weeklyTheme} compact />}
      <LearningWorkspace calendar={calendar} classId={classroomId} heading={isElementary ? 'Bell schedule' : undefined}
        scheduleView={calendar ? scheduleView : 'agenda'} weekOf={weekOf} />
    </div>
  )
}
