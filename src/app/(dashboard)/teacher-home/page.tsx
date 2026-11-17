import LearningWorkspace from '@/components/LearningWorkspace'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { getRequestUser } from '@/lib/auth/request-user'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { createAdminClient } from '@/lib/supabase/admin'
import { schoolToday } from '@/lib/attendance-timeclock'
import { detectArchetype } from '@/lib/modules'
import { loadFieldTripRoster } from '@/lib/field-trip-server'
import { TeacherDoorAttendanceCard } from '@/components/teacher/TeacherDoorAttendanceCard'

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
  const showRoomLog = isChildcare && moduleVisibility.daily_care
  const showAttendance = moduleVisibility.attendance !== false

  let teacherStudents: { id: string; first_name: string; last_name: string; grade_level?: string | null }[] = []
  let timeZone = 'America/New_York'
  let today = ''

  if (showAttendance && workspace.schoolId) {
    const admin = createAdminClient()
    const { data: school } = await admin
      .from('schools')
      .select('time_zone')
      .eq('id', workspace.schoolId)
      .maybeSingle()

    if (school?.time_zone) timeZone = school.time_zone
    today = schoolToday(timeZone)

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

  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold">Today</h1>
        <p className="mt-2 text-sm text-slate-500">
          {isChildcare ? 'Your assigned rooms for today.' : 'Your classes and today’s sessions.'}
        </p>
      </header>

      {showAttendance && (
        <TeacherDoorAttendanceCard
          students={teacherStudents}
          timeZone={timeZone}
          today={today}
        />
      )}

      {!isChildcare && <LearningWorkspace mode="today" />}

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
