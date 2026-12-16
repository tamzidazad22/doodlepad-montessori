import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isUuid } from '@/lib/whiteboard'
import WhiteboardClient, { type WhiteboardClass, type WhiteboardSession } from './WhiteboardClient'

const DAY = 86_400_000
const currentTime = () => Date.now()

export default async function WhiteboardPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string; class?: string }>
}) {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  const params = await searchParams
  if (role === 'student') {
    const search = new URLSearchParams()
    if (params.session) search.set('session', params.session)
    if (params.class) search.set('class', params.class)
    const qs = search.toString()
    redirect(`/student-work/whiteboard${qs ? `?${qs}` : ''}`)
  }
  if (!isOperatorRole(role) && role !== 'teacher_guide') redirect(getRoleHomePath(role))

  const { schoolId, moduleVisibility } = await getPrimarySchoolContextForUser(user, role)
  if (!schoolId) redirect(getRoleHomePath(role))
  if (moduleVisibility.curriculum === false)
    return (
      <div className="mx-auto max-w-3xl p-4 sm:p-6 lg:p-8">
        <div className="rounded-[13px] border border-[var(--line)] bg-white p-6">
          <h1 className="text-xl font-bold text-[var(--navy)]">Whiteboard</h1>
          <p className="mt-2 text-sm text-[var(--slate)]">Turn on Curriculum in Settings to use the whiteboard.</p>
        </div>
      </div>
    )

  const db = createAdminClient()

  let classRows: { id: string; name: string; student_ids: string[] | null }[] = []
  if (isOperatorRole(role)) {
    const { data } = await db.from('school_classes').select('id,name,student_ids').eq('school_id', schoolId).eq('archived', false).order('name')
    classRows = (data ?? []) as typeof classRows
  } else {
    const workspace = await getTeacherWorkspace(user).catch(() => null)
    classRows = workspace && workspace.schoolId === schoolId ? workspace.classes.map((c) => ({ id: c.id, name: c.name, student_ids: c.student_ids })) : []
  }

  const studentIds = [...new Set(classRows.flatMap((c) => c.student_ids ?? []))]
  const { data: studentRows } = studentIds.length
    ? await db.from('students').select('id,first_name,last_name,status').eq('school_id', schoolId).in('id', studentIds)
    : { data: [] as { id: string; first_name: string | null; last_name: string | null; status: string | null }[] }
  const names = new Map(
    (studentRows ?? [])
      .filter((s) => s.status === 'active')
      .map((s) => [s.id as string, `${s.first_name ?? ''} ${s.last_name ?? ''}`.trim() || 'Student'] as const),
  )
  const classes: WhiteboardClass[] = classRows.map((c) => ({
    id: c.id,
    name: c.name,
    students: (c.student_ids ?? []).flatMap((id) => (names.has(id) ? [{ id, name: names.get(id)! }] : [])).sort((a, b) => a.name.localeCompare(b.name)),
  }))

  // Past 60 days and upcoming 90 days of sessions plus the one asked for in the URL.
  const classIds = classes.map((c) => c.id)
  const now = currentTime()
  const sessionRows: { id: string; class_id: string; starts_at: string; activity_snapshot: { title?: string } | null }[] = []
  if (classIds.length) {
    const { data } = await db
      .from('learning_sessions')
      .select('id,class_id,starts_at,activity_snapshot')
      .eq('school_id', schoolId)
      .in('class_id', classIds)
      .neq('status', 'cancelled')
      .gte('starts_at', new Date(now - 60 * DAY).toISOString())
      .lte('starts_at', new Date(now + 90 * DAY).toISOString())
      .order('starts_at', { ascending: false })
      .limit(200)
    sessionRows.push(...((data ?? []) as typeof sessionRows))
    if (isUuid(params.session) && !sessionRows.some((s) => s.id === params.session)) {
      const { data: asked } = await db
        .from('learning_sessions')
        .select('id,class_id,starts_at,activity_snapshot')
        .eq('id', params.session)
        .eq('school_id', schoolId)
        .in('class_id', classIds)
        .maybeSingle()
      if (asked) sessionRows.push(asked as (typeof sessionRows)[number])
    }
  }
  const sessions: WhiteboardSession[] = sessionRows.map((s) => ({
    id: s.id,
    class_id: s.class_id,
    starts_at: s.starts_at,
    title: s.activity_snapshot?.title?.trim() || 'Class session',
  }))

  const requestedSession = sessions.find((s) => s.id === params.session)
  const initialClassId = classes.find((c) => c.id === (requestedSession?.class_id ?? params.class))?.id ?? classes[0]?.id ?? ''

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <WhiteboardClient
        mode="teacher"
        classes={classes}
        sessions={sessions}
        initialClassId={initialClassId}
        initialSessionId={requestedSession?.id ?? ''}
        gradebookEnabled={moduleVisibility.gradebook === true}
        self={{
          id: user.id,
          name: (user.user_metadata?.full_name as string) || (user.user_metadata?.name as string) || user.email?.split('@')[0] || 'Teacher',
        }}
      />
    </div>
  )
}
