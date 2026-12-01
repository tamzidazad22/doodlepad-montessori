import 'server-only'
import { workflowAccess } from '@/lib/workflow-access'
import { isUuid, parentAllowedChildIds } from '@/lib/whiteboard'

export type WhiteboardAccess = Exclude<Awaited<ReturnType<typeof workflowAccess>>, { error: string }>
export type ScopeResult =
  | { ok: true; access: WhiteboardAccess; schoolId: string; classId: string; sessionId: string | null; parentChildIds: string[] }
  | { ok: false; status: number; error: string }

/** True when the whiteboard_boards migration has not been applied yet. */
export function isMissingBoardsTable(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /whiteboard_boards/.test(error.message || '') && /(does not exist|schema cache|not find)/i.test(error.message || '')
  )
}

/**
 * Signs the user in and checks the class (and optional session) is theirs. The school always comes from
 * the signed-in user. Teaching staff reach their classes; a student only the classes and sessions they are in.
 */
export async function resolveWhiteboardScope(classId: unknown, sessionId: unknown): Promise<ScopeResult> {
  const a = await workflowAccess()
  if ('error' in a) return { ok: false, status: a.status as number, error: a.error as string }
  if (a.role === 'parent') return resolveParentScope(a, classId, sessionId)
  const schoolId = a.schoolIds[0]
  if (!schoolId) return { ok: false, status: 403, error: 'Set up your school first.' }
  if (!isUuid(classId)) return { ok: false, status: 400, error: 'Choose a class.' }
  if (sessionId !== null && sessionId !== undefined && sessionId !== '' && !isUuid(sessionId))
    return { ok: false, status: 400, error: 'Choose a session.' }
  const session = typeof sessionId === 'string' && sessionId ? sessionId : null
  if (a.role === 'student') {
    const { data: klass } = await a.db
      .from('school_classes')
      .select('id')
      .eq('id', classId)
      .eq('school_id', schoolId)
      .contains('student_ids', [a.student!.id])
      .maybeSingle()
    if (!klass) return { ok: false, status: 403, error: 'Class access denied.' }
  } else if (!a.classes.some((c) => c.id === classId)) {
    return { ok: false, status: 403, error: 'Class access denied.' }
  }
  if (session) {
    let q = a.db.from('learning_sessions').select('id').eq('id', session).eq('school_id', schoolId).eq('class_id', classId)
    if (a.role === 'student') q = q.contains('student_ids', [a.student!.id])
    const { data } = await q.maybeSingle()
    if (!data) return { ok: false, status: 403, error: 'Session access denied.' }
  }
  return { ok: true, access: a, schoolId, classId, sessionId: session, parentChildIds: [] }
}

/**
 * A parent reaches a class only through their own admitted children who are enrolled in it right now
 * (checked on every request, so removing a child from the class revokes access at once). Returns the
 * children they may draw as; the route must never trust a child id from the client beyond this set.
 */
async function resolveParentScope(a: WhiteboardAccess, classId: unknown, sessionId: unknown): Promise<ScopeResult> {
  if (!isUuid(classId)) return { ok: false, status: 400, error: 'Choose a class.' }
  if (sessionId !== null && sessionId !== undefined && sessionId !== '' && !isUuid(sessionId))
    return { ok: false, status: 400, error: 'Choose a session.' }
  const session = typeof sessionId === 'string' && sessionId ? sessionId : null
  const linked = a.studentIds
  if (!linked.length || !a.schoolIds.length) return { ok: false, status: 403, error: 'Class access denied.' }
  const { data: klass } = await a.db
    .from('school_classes')
    .select('id,school_id,student_ids')
    .eq('id', classId)
    .in('school_id', a.schoolIds)
    .eq('archived', false)
    .maybeSingle()
  if (!klass) return { ok: false, status: 403, error: 'Class access denied.' }
  let sessionStudents: string[] | null = null
  if (session) {
    const { data } = await a.db
      .from('learning_sessions')
      .select('student_ids')
      .eq('id', session)
      .eq('school_id', klass.school_id as string)
      .eq('class_id', classId)
      .maybeSingle()
    if (!data) return { ok: false, status: 403, error: 'Session access denied.' }
    sessionStudents = (data.student_ids as string[] | null) ?? []
  }
  const allowed = parentAllowedChildIds(linked, klass.student_ids as string[] | null, sessionStudents)
  if (!allowed.length) return { ok: false, status: 403, error: 'Class access denied.' }
  return { ok: true, access: a, schoolId: klass.school_id as string, classId, sessionId: session, parentChildIds: allowed }
}
