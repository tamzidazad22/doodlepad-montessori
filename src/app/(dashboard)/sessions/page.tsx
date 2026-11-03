import LearningWorkspace from '@/components/LearningWorkspace'
import WeekCalendar from '@/components/WeekCalendar'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, getRoleHomePath } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { loadSchoolWeek } from '@/lib/school-week'
import { addDays } from '@/lib/week-calendar'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { redirect } from 'next/navigation'

export default async function SessionsPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>
}) {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (!['operator', 'teacher_guide'].includes(role)) redirect(getRoleHomePath(role))

  // Operators see the whole school's week; teachers see only the classes they teach.
  let calendar = null
  {
    let schoolId: string | null = null
    let onlyClassIds: string[] | undefined
    if (role === 'operator') {
      schoolId = (await getPrimarySchoolContextForUser(user, role)).schoolId
    } else {
      try {
        const w = await getTeacherWorkspace(user)
        schoolId = w.schoolId
        onlyClassIds = w.classes.map((c) => c.id)
      } catch {
        schoolId = null
      }
    }
    if (schoolId) {
      const { week: weekParam } = await searchParams
      const { week, today, failed } = await loadSchoolWeek(
        createAdminClient(),
        schoolId,
        weekParam,
        onlyClassIds,
      )
      calendar = (
        <>
          <WeekCalendar
            week={week}
            today={today}
            prevHref={`/sessions?week=${addDays(week.start, -7)}`}
            nextHref={`/sessions?week=${addDays(week.start, 7)}`}
            todayHref="/sessions"
          />
          {failed && (
            <p role="alert" className="text-sm text-red-700">
              Some sessions could not be loaded. Refresh to try again.
            </p>
          )}
        </>
      )
    }
  }
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      <LearningWorkspace calendar={calendar} />
    </div>
  )
}
