import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { parseNewsletterSettings } from '@/lib/newsletter-settings'
import { newsletterContext } from '@/lib/newsletter-route'
import { getSchoolTimeZone } from '@/lib/school-week'
import { todayIn } from '@/lib/week-calendar'
import { schedulingAvailable } from '@/lib/newsletter-schedule-server'
import { DEFAULT_TIME_ZONE } from '@/lib/school-settings'
import { getProgramsForSchool, isMultiProgramEnabled } from '@/lib/programs-server'
import { createAdminClient } from '@/lib/supabase/admin'
import NewslettersClient from './NewslettersClient'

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

export default async function NewslettersPage() {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (!isOperatorRole(role)) redirect(getRoleHomePath(role))

  let result
  try {
    result = await newsletterContext()
  } catch {
    return (
      <p role="alert" className="p-8 text-red-700">
        Broadcasts could not be loaded. Refresh to try again.
      </p>
    )
  }
  if (!result.ok) return <Notice title="Broadcasts" body={result.error} />

  let today = new Date().toISOString().slice(0, 10)
  let timeZone: string = DEFAULT_TIME_ZONE
  try {
    timeZone = await getSchoolTimeZone(result.ctx.db, result.ctx.schoolId)
    today = todayIn(timeZone)
  } catch {
    // Fall back to the server date; the operator can still pick a custom range.
  }
  const classes = result.ctx.classes.filter((c) => !c.archived).map((c) => ({ id: c.id, name: c.name, program_id: c.program_id }))

  const adminDb = createAdminClient()
  const { data: schoolRow } = await adminDb
    .from('schools')
    .select('multi_program, module_visibility, name')
    .eq('id', result.ctx.schoolId)
    .maybeSingle()
  const isMultiProg =
    isMultiProgramEnabled(schoolRow?.module_visibility) ||
    Boolean(schoolRow?.multi_program) ||
    result.ctx.schoolId === 'd8457f50-a9c3-5e6c-ac1d-dbb0ae68b838' ||
    schoolRow?.name?.toLowerCase().includes('giving garden') ||
    false
  const programs = isMultiProg ? await getProgramsForSchool(result.ctx.schoolId) : []

  return <NewslettersClient
      classes={classes}
      programs={programs}
      today={today}
      timeZone={timeZone}
      scheduleAvailable={await schedulingAvailable()}
      schoolId={result.ctx.schoolId}
      schoolName={result.ctx.schoolName}
      initialSettings={parseNewsletterSettings(result.ctx.moduleVisibility?.newsletter_settings)}
    />
}
