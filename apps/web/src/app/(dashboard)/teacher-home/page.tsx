import Link from 'next/link'
import { Phone, ShieldAlert, Users, Clock, ArrowRight, UserCheck, CalendarCheck, BookOpen } from 'lucide-react'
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

type TeacherStudent = {
  id: string
  first_name: string
  last_name: string
  grade_level?: string | null
  allergies: string | null
  medical_notes: string | null
  carries_epipen: boolean
  epipen_location: string | null
  emergencyContacts: { name: string; relationship: string; phone: string }[]
  notes: string | null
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
  const showSessions = moduleVisibility.scheduling !== false && moduleVisibility['scheduling.daily_sessions'] !== false && moduleVisibility['scheduling.timetables_routines'] !== false

  const hasCaregiverAttendance = Boolean(moduleVisibility['multi_program.caregiver_attendance'])
  const hasTimesheets = moduleVisibility['staff.timeclock_timesheets'] !== false
  const showAttendanceCard = showAttendance || hasCaregiverAttendance || hasTimesheets

  let todaySessions: TodaySession[] = []
  let sessionsFailed = false
  let teacherStudents: TeacherStudent[] = []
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

  let todayAttendanceCount = 0
  if (showAttendance && workspace.schoolId && workspace.studentIds.length > 0) {
    const { count } = await admin
      .from('student_attendance')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', workspace.schoolId)
      .eq('date', today)
      .in('student_id', workspace.studentIds)
    todayAttendanceCount = count || 0
  }

  if (workspace.schoolId && workspace.studentIds.length > 0) {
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
        emergencyContacts: ft?.emergencyContacts || [],
        notes: s.notes || null,
      }
    })
  }

  const alertStudents = teacherStudents.filter(
    (s) => s.allergies || s.carries_epipen || s.medical_notes,
  )
  const studentMap = new Map(teacherStudents.map((s) => [s.id, s]))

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
    <div className="mx-auto max-w-4xl space-y-8 p-4 sm:p-6 md:p-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--navy)]">Today</h1>
          <p className="mt-1 text-sm text-slate-500">
            {isChildcare
              ? 'Your assigned rooms and care updates for today.'
              : 'Your assigned cohorts, learner safety details, and daily updates.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasTimesheets && (
            <Link
              href="/staff?tab=timesheets"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Clock className="h-3.5 w-3.5 text-slate-500" />
              Timesheet
            </Link>
          )}
          {moduleVisibility.feed !== false && (
            <Link
              href={
                workspace.classes.length === 1
                  ? `/classes/${workspace.classes[0].id}/daily-feed`
                  : '/classes'
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Classroom Moments →
            </Link>
          )}
        </div>
      </header>

      {weeklyTheme && <WeeklyThemeBanner theme={weeklyTheme} />}

      {showAttendanceCard && (
        <section aria-labelledby="attendance-overview-heading" className="rounded-xl border border-[var(--line)] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
            <div className="flex items-center gap-2">
              <CalendarCheck className="h-5 w-5 text-[var(--navy)]" />
              <h2 id="attendance-overview-heading" className="font-semibold text-base text-[var(--navy)]">
                Today&apos;s Attendance
              </h2>
            </div>
            <Link
              href="/attendance"
              className="inline-flex items-center gap-1.5 rounded-[7px] border-2 border-[#0F172A] bg-[var(--navy)] px-3 py-1.5 text-xs font-bold text-white shadow-[2px_2px_0_#0F172A] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_#0F172A] transition-all"
            >
              {todayAttendanceCount > 0 ? 'Full roster / View attendance' : 'Take attendance'}
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-6">
            <div className="text-center">
              <p className="text-2xl font-bold text-[var(--navy)]">{workspace.studentIds.length}</p>
              <p className="text-xs text-slate-500">Enrolled learners</p>
            </div>
            <div className="text-center">
              <p className={`text-2xl font-bold ${todayAttendanceCount > 0 ? 'text-emerald-600' : 'text-amber-600'}`}>
                {todayAttendanceCount}
              </p>
              <p className="text-xs text-slate-500">Checked in today</p>
            </div>
            <div className="flex items-center gap-1.5">
              {todayAttendanceCount > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  <UserCheck className="h-3.5 w-3.5" />
                  Attendance taken
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                  Not yet taken
                </span>
              )}
            </div>
          </div>
          {(hasTimesheets || hasCaregiverAttendance) && (
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[var(--line)] pt-3">
              {hasTimesheets && (
                <Link
                  href="/staff?tab=timesheets"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Clock className="h-3.5 w-3.5 text-slate-500" />
                  Clock in / out
                </Link>
              )}
              {hasCaregiverAttendance && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <UserCheck className="h-3.5 w-3.5" />
                  Caregiver attendance active
                </span>
              )}
            </div>
          )}
        </section>
      )}

      {showSessions && (
        <section aria-labelledby="today-sessions" className="rounded-xl border border-[var(--line)] bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
            <div className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-[var(--navy)]" />
              <h2 id="today-sessions" className="font-semibold text-base text-[var(--navy)]">What&apos;s Planned for Today</h2>
            </div>
            <Link
              href="/sessions"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
            >
              Schedule a session
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {sessionsFailed ? (
            <p role="alert" className="mt-3 text-sm text-red-700">
              Today&apos;s sessions could not be loaded. Refresh to try again.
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
                      className="flex flex-wrap justify-between gap-2 py-3 text-sm hover:bg-slate-50 -mx-2 px-2 rounded-md transition-colors"
                    >
                      <span className="font-medium text-[var(--navy)]">{s.activity_snapshot?.title || 'Session'}</span>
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
            <div className="mt-4 text-center py-4">
              <BookOpen className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm text-slate-500">No sessions scheduled for today.</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <Link
                  href="/programs/content"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cohort Content
                  <ArrowRight className="h-3 w-3" />
                </Link>
                <Link
                  href="/sessions"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  View Sessions
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          )}
          <p className="mt-2 text-xs text-slate-400">Times shown in {formatTimeZoneLabel(timeZone)}.</p>
        </section>
      )}

      {alertStudents.length > 0 && (
        <section aria-labelledby="health-safety-heading" className="rounded-xl border border-amber-200 bg-amber-50/40 p-5 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-amber-900">
              <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0" />
              <h2 id="health-safety-heading" className="font-semibold text-sm sm:text-base">
                Health & Safety Notices ({alertStudents.length})
              </h2>
            </div>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              Immediate Reference
            </span>
          </div>
          <p className="mt-1 text-xs text-amber-800/80">
            Allergies, EpiPen locations, and instant family emergency phone contacts for learners in your classes.
          </p>
          <div className="mt-4 divide-y divide-amber-200/60 rounded-lg border border-amber-200 bg-white">
            {alertStudents.map((s) => (
              <div key={s.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 text-sm">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Link href={`/learners/${s.id}`} className="font-semibold text-[var(--navy)] hover:underline">
                      {s.first_name} {s.last_name}
                    </Link>
                    {s.grade_level && (
                      <span className="text-xs text-slate-500">· {s.grade_level}</span>
                    )}
                    {s.carries_epipen && (
                      <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                        Carries EpiPen
                      </span>
                    )}
                  </div>
                  {s.allergies && (
                    <p className="text-xs font-medium text-red-700">
                      Allergies: {s.allergies}
                    </p>
                  )}
                  {s.medical_notes && (
                    <p className="text-xs text-slate-600">
                      Medical notes: {s.medical_notes}
                    </p>
                  )}
                  {s.epipen_location && (
                    <p className="text-xs text-rose-700">
                      EpiPen location: {s.epipen_location}
                    </p>
                  )}
                </div>
                {s.emergencyContacts.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {s.emergencyContacts.slice(0, 2).map((c, idx) => (
                      <a
                        key={idx}
                        href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
                        title={`Call ${c.name} (${c.relationship})`}
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        Call {c.name}: {c.phone}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="classes-cohorts-heading" className="rounded-xl border border-[var(--line)] bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[var(--navy)]" />
            <h2 id="classes-cohorts-heading" className="font-semibold text-base text-[var(--navy)]">
              {isChildcare ? 'My Assigned Rooms' : 'Assigned Classes & Cohorts'}
            </h2>
          </div>
          <Link
            href={showRoomLog ? '/classes/room-log' : '/classes'}
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
          >
            {showRoomLog ? 'Room Log' : 'View class rosters'}
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        {workspace.classes.length ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {workspace.classes.map((c) => {
              const classLearners = c.student_ids
                .map((id) => studentMap.get(id))
                .filter(Boolean) as TeacherStudent[]

              return (
                <div
                  key={c.id}
                  className="flex flex-col justify-between rounded-lg border border-[var(--line)] bg-slate-50/50 p-4 transition-colors hover:border-slate-300"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-sm text-[var(--navy)]">{c.name}</h3>
                      <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {c.student_ids.length} {c.student_ids.length === 1 ? 'learner' : 'learners'}
                      </span>
                    </div>
                    {c.grouping && (
                      <p className="mt-0.5 text-xs text-slate-500">{c.grouping}</p>
                    )}

                    {classLearners.length > 0 && (
                      <div className="mt-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Learner Roster
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {classLearners.slice(0, 8).map((learner) => (
                            <Link
                              key={learner.id}
                              href={`/learners/${learner.id}`}
                              className="inline-flex items-center rounded-md bg-white px-2 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
                            >
                              {learner.first_name} {learner.last_name[0]}.
                            </Link>
                          ))}
                          {classLearners.length > 8 && (
                            <span className="inline-flex items-center px-1 text-xs text-slate-400">
                              +{classLearners.length - 8} more
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-200/80 pt-3 text-xs">
                    <Link
                      href={`/classes`}
                      className="font-semibold text-slate-700 hover:text-[var(--navy)] hover:underline"
                    >
                      Class roster →
                    </Link>
                    {moduleVisibility.feed !== false && (
                      <Link
                        href={`/classes/${c.id}/daily-feed`}
                        className="font-semibold text-emerald-700 hover:underline"
                      >
                        Moments log →
                      </Link>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <p className="mt-4 text-sm text-slate-500">
            {isChildcare
              ? 'No rooms are assigned to you yet. Ask your operator to add you to a room.'
              : 'No classes assigned yet. Ask your operator to add you as a teacher.'}
          </p>
        )}
      </section>

    </div>
  )
}
