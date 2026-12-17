import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentProfile } from '@/lib/student-portal'
import { createAdminClient } from '@/lib/supabase/admin'
import { isUuid } from '@/lib/whiteboard'
import WhiteboardClient, { type WhiteboardClass, type WhiteboardSession } from '../../whiteboard/WhiteboardClient'

export default async function StudentWhiteboardPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string; class?: string; templateUrl?: string; backgroundUrl?: string; assignment?: string; title?: string }>
}) {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (role !== 'student') redirect(getRoleHomePath(role))
  const student = await getStudentProfile(user.id)
  if (!student) return <p className="p-8 text-sm text-slate-500">Ask your school to connect this login to your student record.</p>

  const params = await searchParams
  const db = createAdminClient()
  let classRows: { id: string; name: string }[] = []
  const studentClassId = (student as { class_id?: string | null }).class_id
  if (studentClassId) {
    const { data } = await db
      .from('school_classes')
      .select('id,name')
      .eq('school_id', student.school_id)
      .eq('archived', false)
      .or(`contains(student_ids,{"${student.id}"}),id.eq.${studentClassId}`)
      .order('name')
    if (data && data.length) {
      classRows = data as { id: string; name: string }[]
    } else {
      // Check fallback where class matches eq('id', student.class_id)
      const { data: byId } = await db
        .from('school_classes')
        .select('id,name')
        .eq('id', studentClassId)
        .maybeSingle()
      if (byId) classRows = [byId as { id: string; name: string }]
    }
  } else {
    const { data } = await db
      .from('school_classes')
      .select('id,name')
      .eq('school_id', student.school_id)
      .eq('archived', false)
      .contains('student_ids', [student.id])
      .order('name')
    classRows = (data ?? []) as { id: string; name: string }[]
  }
  const name = `${student.first_name ?? ''} ${student.last_name ?? ''}`.trim() || 'Me'
  const classes: WhiteboardClass[] = (classRows ?? []).map((c) => ({ id: c.id as string, name: c.name as string, students: [{ id: student.id, name }] }))
  const ids = classes.map((c) => c.id)
  const { data: sessionRows } = ids.length
    ? await db
        .from('learning_sessions')
        .select('id,class_id,starts_at,activity_snapshot')
        .eq('school_id', student.school_id)
        .in('class_id', ids)
        .contains('student_ids', [student.id])
        .neq('status', 'cancelled')
        .order('starts_at', { ascending: false })
        .limit(40)
    : { data: [] }
  const sessions: WhiteboardSession[] = (sessionRows ?? []).map((s) => ({
    id: s.id as string,
    class_id: s.class_id as string,
    starts_at: s.starts_at as string,
    title: (s.activity_snapshot as { title?: string } | null)?.title?.trim() || 'Class session',
  }))
  let requested = isUuid(params.session) ? sessions.find((s) => s.id === params.session) : undefined
  if (!requested && isUuid(params.session)) {
    const { data: row } = await db
      .from('learning_sessions')
      .select('id,class_id,starts_at,activity_snapshot')
      .eq('id', params.session!)
      .eq('school_id', student.school_id)
      .maybeSingle()
    if (row) {
      requested = {
        id: row.id as string,
        class_id: row.class_id as string,
        starts_at: row.starts_at as string,
        title: (row.activity_snapshot as { title?: string } | null)?.title?.trim() || 'Class session',
      }
    }
  }
  const initialClassId = classes.find((c) => c.id === (requested?.class_id ?? params.class))?.id ?? classes[0]?.id ?? ''

  const assignmentTitle = params.title ? decodeURIComponent(params.title) : null
  const assignmentId = params.assignment ?? null
  const hasAssignmentContext = !!(assignmentId && assignmentTitle)

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">
      {hasAssignmentContext && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-[12px] border border-blue-100 bg-blue-50 px-4 py-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-blue-900">
            <span className="text-blue-500">📌</span>
            <span>Working on: <span className="font-bold">{assignmentTitle}</span></span>
          </div>
          <a
            href="/student-work"
            className="inline-flex items-center gap-1 rounded-[9px] border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50"
          >
            Done — Return to Assignments
          </a>
        </div>
      )}
      <WhiteboardClient mode="student" classes={classes} sessions={sessions} initialClassId={initialClassId} initialSessionId={requested?.id ?? ''} self={{ id: student.id, name }} />
    </div>
  )
}
