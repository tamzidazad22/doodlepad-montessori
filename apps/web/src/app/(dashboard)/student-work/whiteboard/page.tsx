import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentProfile } from '@/lib/student-portal'
import { createAdminClient } from '@/lib/supabase/admin'
import { isUuid } from '@/lib/whiteboard'
import WhiteboardClient, { type WhiteboardClass, type WhiteboardSession } from '../../whiteboard/WhiteboardClient'

// Student entry point: the same canvas, scoped to the signed-in student's own board.
// Reached from a session link (?session=&class=); teachers see this board in their Student Grid View.
export default async function StudentWhiteboardPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string; class?: string }>
}) {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (role !== 'student') redirect(getRoleHomePath(role))
  const student = await getStudentProfile(user.id)
  if (!student) return <p className="p-8 text-sm text-slate-500">Ask your school to connect this login to your student record.</p>

  const params = await searchParams
  const db = createAdminClient()
  const { data: classRows } = await db
    .from('school_classes')
    .select('id,name')
    .eq('school_id', student.school_id)
    .eq('archived', false)
    .contains('student_ids', [student.id])
    .order('name')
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
  const requested = isUuid(params.session) ? sessions.find((s) => s.id === params.session) : undefined
  const initialClassId = classes.find((c) => c.id === (requested?.class_id ?? params.class))?.id ?? classes[0]?.id ?? ''
  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">
      <WhiteboardClient mode="student" classes={classes} sessions={sessions} initialClassId={initialClassId} initialSessionId={requested?.id ?? ''} self={{ id: student.id, name }} />
    </div>
  )
}
