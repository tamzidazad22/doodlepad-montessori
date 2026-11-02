import LearningWorkspace from '@/components/LearningWorkspace'
import WeekCalendar from '@/components/WeekCalendar'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, getRoleHomePath } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { loadSchoolWeek } from '@/lib/school-week'
import { addDays } from '@/lib/week-calendar'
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

  // The week view covers the whole school, so only operators get it. Guides keep their own list.
  let calendar = null
  if (role === 'operator') {
    const { schoolId } = await getPrimarySchoolContextForUser(user, role)
    if (schoolId) {
      const { week: weekParam } = await searchParams
      const { week, today, failed } = await loadSchoolWeek(createAdminClient(), schoolId, weekParam)
      calendar = (
        <>
          <WeekCalendar
            week={week}
            today={today}
            prevHref={`/sessions?week=${addDays(week.start, -7)}`}
            nextHref={`/sessions?week=${addDays(week.start, 7)}`}
            todayHref="/sessions"
            scheduleHref="/sessions"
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
