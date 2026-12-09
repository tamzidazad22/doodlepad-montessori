import { getParentBase } from '@/lib/parent-portal-server'
import { isUuid, parentAllowedChildIds } from '@/lib/whiteboard'
import WhiteboardClient, { type WhiteboardClass, type WhiteboardSession } from '../../whiteboard/WhiteboardClient'
import { EmptyNote } from '@/components/portal/PortalPage'

// Parent entry point: open a class session's whiteboard and draw as one of their own children, so
// families need no student login. Only children linked to this family and enrolled in the class (and
// session) are offered; /api/whiteboard re-checks all of this on every request.
export default async function ParentWhiteboardPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string; class?: string }>
}) {
  const params = await searchParams
  const base = await getParentBase()
  const wrapper = (node: React.ReactNode) => <div className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">{node}</div>
  if (base.moduleVisibility.curriculum === false || base.moduleVisibility['curriculum.whiteboard_studio'] === false)
    return wrapper(<EmptyNote>The whiteboard is not turned on for your school.</EmptyNote>)

  let classId = isUuid(params.class) ? params.class : ''
  let session: WhiteboardSession | null = null
  let sessionStudents: string[] | null = null
  if (isUuid(params.session)) {
    const { data } = await base.admin
      .from('learning_sessions')
      .select('id,class_id,starts_at,student_ids,activity_snapshot')
      .eq('id', params.session)
      .in('school_id', base.schoolIds)
      .neq('status', 'cancelled')
      .maybeSingle()
    if (data) {
      classId = data.class_id as string
      sessionStudents = (data.student_ids as string[] | null) ?? []
      session = {
        id: data.id as string,
        class_id: classId,
        starts_at: data.starts_at as string,
        title: (data.activity_snapshot as { title?: string } | null)?.title?.trim() || 'Class session',
      }
    }
  }
  const klass = base.classes.find((c) => c.id === classId)
  const allowed = klass ? parentAllowedChildIds(base.children.map((c) => c.id), klass.studentIds, sessionStudents) : []
  if (!klass || !allowed.length)
    return wrapper(<EmptyNote>This class is not available for your children.</EmptyNote>)

  // First names only, never another family's children.
  const drawAs = allowed.map((id) => ({ id, name: base.children.find((c) => c.id === id)?.first_name || 'Child' }))
  const classes: WhiteboardClass[] = [{ id: klass.id, name: klass.name, students: drawAs }]
  return wrapper(
    <WhiteboardClient
      mode="student"
      classes={classes}
      sessions={session ? [session] : []}
      initialClassId={klass.id}
      initialSessionId={session?.id ?? ''}
      drawAs={drawAs}
    />,
  )
}
