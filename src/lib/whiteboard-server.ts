import 'server-only'
import { workflowAccess } from '@/lib/workflow-access'
import { isUuid } from '@/lib/whiteboard'

export type WhiteboardAccess = Exclude<Awaited<ReturnType<typeof workflowAccess>>, { error: string }>
export type ScopeResult =
  | { ok: true; access: WhiteboardAccess; schoolId: string; classId: string; sessionId: string | null }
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
  if (a.role === 'parent') return { ok: false, status: 403, error: 'Teaching or student access required.' }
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
  return { ok: true, access: a, schoolId, classId, sessionId: session }
}
