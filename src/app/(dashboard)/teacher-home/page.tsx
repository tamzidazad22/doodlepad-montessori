import Link from 'next/link'
import WeeklyThemeBanner from '@/components/WeeklyThemeBanner'
import { loadCurrentTheme } from '@/lib/weekly-theme-server'
import { weeklyThemesEnabled, type WeeklyTheme } from '@/lib/weekly-theme'
import { redirect } from 'next/navigation'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { getRequestUser } from '@/lib/auth/request-user'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { createAdminClient } from '@/lib/supabase/admin'
import { schoolToday, formatTimeZoneLabel } from '@/lib/attendance-timeclock'
import { detectArchetype } from '@/lib/modules'
import { loadFieldTripRoster } from '@/lib/field-trip-server'
import { TeacherDoorAttendanceCard } from '@/components/teacher/TeacherDoorAttendanceCard'

function windowEdge(hours: number) {
  return new Date(new Date().getTime() + hours * 3600_000).toISOString()
}

type TodaySession = {
  id: string
  class_id: string
  starts_at: string
  ends_at: string
  timezone: string
  activity_snapshot: { title?: string } | null
}

export default async function TeacherHomePage() {
  const user = await getRequestUser()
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
  const isChildcare = detectArchetype(moduleVisibility) === 'childcare'
  const showRoomLog = isChildcare && moduleVisibility.daily_care !== false && moduleVisibility['daily_care.infant_toddler_routines'] !== false
  const showAttendance = moduleVisibility.attendance !== false && moduleVisibility['attendance.student_roster'] !== false && moduleVisibility['attendance.daily_roster'] !== false
  const showSessions = !isChildcare && moduleVisibility.scheduling !== false && moduleVisibility['scheduling.daily_sessions'] !== false && moduleVisibility['scheduling.timetables_routines'] !== false

  let todaySessions: TodaySession[] = []
  let sessionsFailed = false
  let teacherStudents: { id: string; first_name: string; last_name: string; grade_level?: string | null }[] = []
  let timeZone = 'America/New_York'
  let today = ''

  const admin = createAdminClient()
  {
    const { data: school } = await admin
      .from('schools')
      .select('time_zone')
      .eq('id', workspace.schoolId)
      .maybeSingle()

    if (school?.time_zone) timeZone = school.time_zone
    today = schoolToday(timeZone)
    if (showSessions && workspace.classes.length) {
      const { data, error } = await admin
        .from('learning_sessions')
        .select('id,class_id,starts_at,ends_at,timezone,activity_snapshot')
        .eq('school_id', workspace.schoolId)
        .in('class_id', workspace.classes.map((c) => c.id))
        .neq('status', 'cancelled')
        .gte('starts_at', windowEdge(-36))
        .lte('starts_at', windowEdge(36))
        .order('starts_at')
      if (error) sessionsFailed = true
      todaySessions = ((data || []) as TodaySession[]).filter(
        (s) => schoolToday(timeZone, new Date(s.starts_at)) === today,
      )
    }
  }

  if (showAttendance && isChildcare && workspace.schoolId) {

    if (workspace.studentIds.length > 0) {
      const [learnersResult, fieldTripRoster] = await Promise.all([
        admin
          .from('students')
          .select('id, first_name, last_name, grade_level, allergies, notes')
          .eq('school_id', workspace.schoolId)
          .in('id', workspace.studentIds)
          .order('last_name'),
        loadFieldTripRoster(admin, workspace.schoolId).catch(() => []),
      ])

      const ftMap = new Map((fieldTripRoster || []).map((s) => [s.id, s]))
      teacherStudents = (learnersResult.data || []).map((s) => {
        const ft = ftMap.get(s.id)
        return {
          id: s.id,
          first_name: s.first_name,
          last_name: s.last_name,
          grade_level: s.grade_level,
          allergies: ft?.allergies || (s as { allergies?: string | null }).allergies || null,
          medical_notes: ft?.medicalNotes || null,
          carries_epipen: ft?.carriesEpipen || false,
          epipen_location: ft?.epipenLocation || null,
          notes: s.notes || null,
        }
      })
    }
  }

  // This week's theme: a theme for one of this teacher's own classes, else the school-wide one.
  // Any failure (including the table not existing yet) just means no banner.
  let weeklyTheme: WeeklyTheme | null = null
  if (!isChildcare && weeklyThemesEnabled(moduleVisibility)) {
    try {
      weeklyTheme = await loadCurrentTheme(workspace.schoolId, { classIds: workspace.classes.map((c) => c.id), timeZone })
    } catch {
      weeklyTheme = null
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold">Today</h1>
        <p className="mt-2 text-sm text-slate-500">
          {isChildcare ? 'Your assigned rooms for today.' : 'Your classes and today’s sessions.'}
        </p>
      </header>

      {weeklyTheme && <WeeklyThemeBanner theme={weeklyTheme} />}

      {showAttendance && (
        <TeacherDoorAttendanceCard
          students={teacherStudents}
          timeZone={timeZone}
          today={today}
          showStudentAttendance={isChildcare}
        />
      )}

      {showAttendance && !isChildcare && (
        <Link
          href="/attendance"
          className="inline-flex h-10 items-center rounded-[7px] bg-[var(--navy)] px-4 text-sm font-bold text-white"
        >
          Take daily attendance
        </Link>
      )}

      {showSessions && (
        <section aria-labelledby="today-sessions">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="today-sessions" className="font-semibold">Today’s sessions</h2>
            <Link
              href="/sessions"
              className="inline-flex h-10 items-center rounded-[7px] bg-[var(--navy)] px-4 text-sm font-bold text-white"
            >
              Schedule a session
            </Link>
          </div>
          {sessionsFailed ? (
            <p role="alert" className="mt-3 text-sm text-red-700">
              Today’s sessions could not be loaded. Refresh to try again.
            </p>
          ) : todaySessions.length ? (
            <ul className="mt-3 divide-y divide-[var(--line)]">
              {todaySessions.map((s) => {
                const fmt = new Intl.DateTimeFormat('en-CA', { timeZone, timeStyle: 'short' })
                const cls = workspace.classes.find((c) => c.id === s.class_id)
                return (
                  <li key={s.id}>
                    <Link
                      href={`/sessions?class=${encodeURIComponent(s.class_id)}`}
                      className="flex flex-wrap justify-between gap-2 py-4 text-sm"
                    >
                      <span className="font-medium">{s.activity_snapshot?.title || 'Session'}</span>
                      <span className="text-slate-500">
                        {cls?.name ? `${cls.name} · ` : ''}
                        {fmt.format(new Date(s.starts_at))} – {fmt.format(new Date(s.ends_at))}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-slate-500">No sessions scheduled for today.</p>
          )}
          <p className="mt-2 text-xs text-slate-500">Times shown in {formatTimeZoneLabel(timeZone)}.</p>
        </section>
      )}

      <section>
        <div className="flex justify-between">
          <h2 className="font-semibold">{isChildcare ? 'My rooms' : 'My classes'}</h2>
          {(showRoomLog || !isChildcare) && (
            <Link href={showRoomLog ? '/classes/room-log' : '/teacher-classes'} className="text-sm text-slate-500">
              {showRoomLog ? 'Room Log →' : 'View classes →'}
            </Link>
          )}
        </div>
        {workspace.classes.length ? (
          <ul className="mt-3 divide-y divide-[var(--line)]">
            {workspace.classes.map((c) => (
              <li key={c.id}>
                {isChildcare && !showRoomLog ? (
                  <span className="block py-4 text-sm">{c.name}</span>
                ) : (
                  <Link
                    href={showRoomLog ? `/classes/${c.id}/daily-feed` : `/teacher-classes?class=${encodeURIComponent(c.id)}`}
                    className="flex justify-between gap-4 py-4 text-sm"
                  >
                    <span>{c.name}</span>
                    <span className="text-slate-500">
                      {showRoomLog ? 'Open log →' : `${c.student_ids.length} learners · ${c.assignments.length} subjects`}
                    </span>
                  </Link>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-500">
            {isChildcare ? 'No rooms are assigned to you yet. Ask your operator to add you to a room.' : 'No classes assigned yet. Ask your operator to add you as a teacher.'}
          </p>
        )}
      </section>
    </div>
  )
}
