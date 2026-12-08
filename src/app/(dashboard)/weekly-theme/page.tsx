import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getSchoolTimeZone } from '@/lib/school-week'
import { todayIn } from '@/lib/week-calendar'
import { themeContext } from '@/lib/weekly-theme-route'
import WeeklyThemeClient from './WeeklyThemeClient'

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6 lg:p-8">
      <div className="rounded-[12px] border border-[var(--line)] bg-white p-6">
        <h1 className="text-xl font-bold text-[var(--navy)]">{title}</h1>
        <p className="mt-2 text-sm text-[var(--slate)]">{body}</p>
      </div>
    </div>
  )
}

export default async function WeeklyThemePage() {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (!isOperatorRole(role) && role !== 'teacher_guide') redirect(getRoleHomePath(role))

  let result
  try {
    result = await themeContext()
  } catch {
    return (
      <p role="alert" className="p-8 text-red-700">
        Weekly themes could not be loaded. Refresh to try again.
      </p>
    )
  }
  if (!result.ok) {
    const off = result.status === 403 && /not turned on/i.test(result.error)
    return (
      <Notice
        title="Weekly theme"
        body={
          off
            ? 'Weekly themes are not switched on for this school. Turn on Curriculum in Settings, or ask your school leader.'
            : result.error
        }
      />
    )
  }

  const { ctx } = result
  let timeZone = 'UTC'
  try {
    timeZone = await getSchoolTimeZone(ctx.db, ctx.schoolId)
  } catch {
    // The school time zone only decides which week is "this week"; fall back to UTC.
  }
  const classes = ctx.classes.filter((c) => !c.archived).map((c) => ({ id: c.id, name: c.name }))

  type CurriculumSubject = { id: string; name: string }
  type CurriculumUnit = { title: string; goals: string[] }
  type CurriculumPlan = { id: string; subject_id: string; title: string; units: CurriculumUnit[] }
  let curriculumSubjects: CurriculumSubject[] = []
  let curriculumPlans: CurriculumPlan[] = []
  try {
    const [subjectsRes, plansRes] = await Promise.all([
      ctx.db.from('curriculum_subjects').select('id, name').eq('school_id', ctx.schoolId).order('name').limit(100),
      ctx.db.from('curriculum_plans').select('id, subject_id, title, units').eq('school_id', ctx.schoolId).order('title').limit(200),
    ])
    if (!subjectsRes.error) curriculumSubjects = (subjectsRes.data ?? []) as CurriculumSubject[]
    if (!plansRes.error) curriculumPlans = (plansRes.data ?? []) as CurriculumPlan[]
  } catch {
    // Gracefully default to empty arrays; curriculum linking is optional.
  }

  return (
    <WeeklyThemeClient
      role={isOperatorRole(role) ? 'operator' : 'teacher_guide'}
      classes={classes}
      today={todayIn(timeZone)}
      timeZone={timeZone}
      curriculumSubjects={curriculumSubjects}
      curriculumPlans={curriculumPlans}
    />
  )
}
