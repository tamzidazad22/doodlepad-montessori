import { NextRequest, NextResponse } from 'next/server'
import { authorizeParentWrite, boardKey, deserializeBoard, isUuid, type BoardKind } from '@/lib/whiteboard'
import { isMissingBoardsTable, resolveWhiteboardScope } from '@/lib/whiteboard-server'
import { normalizeModuleVisibility } from '@/lib/modules'

const MAX_BOARD_BYTES = 1_500_000
const UNAVAILABLE = 'Live sharing is not available yet. Your board stays on this device.'

// GET /api/whiteboard?class=&session= -> persisted boards for the scope.
// Teaching staff see every board in the scope; a student sees the teacher board, their own board and
// the teacher's feedback layer on it. This is the polling seam: swap for Supabase realtime later.
export async function GET(req: NextRequest) {
  try {
    const p = req.nextUrl.searchParams
    const scope = await resolveWhiteboardScope(p.get('class'), p.get('session'))
    if (!scope.ok) return NextResponse.json({ error: scope.error }, { status: scope.status })
    const { access, schoolId, classId, sessionId, parentChildIds } = scope
    const { data: schoolRow } = await access.db.from('schools').select('module_visibility').eq('id', schoolId).maybeSingle()
    const mv = normalizeModuleVisibility(schoolRow?.module_visibility)
    if (mv.curriculum === false || mv['curriculum.whiteboard_studio'] === false) {
      return NextResponse.json({ boards: [], unavailable: true, reason: 'disabled_by_admin' })
    }
    let q = access.db
      .from('whiteboard_boards')
      .select('student_id,kind,doc,ready,updated_at,version')
      .eq('school_id', schoolId)
      .eq('class_id', classId)
    q = sessionId ? q.eq('session_id', sessionId) : q.is('session_id', null)
    // Everyone in the scope may read the teacher board and the shared board; student boards stay private.
    if (access.role === 'student') q = q.or(`kind.eq.teacher,kind.eq.shared,student_id.eq.${access.student!.id}`)
    if (access.role === 'parent') q = q.or(`kind.eq.teacher,kind.eq.shared,student_id.in.(${parentChildIds.join(',')})`)
    const { data, error } = await q.limit(200)
    if (error) {
      if (isMissingBoardsTable(error)) return NextResponse.json({ boards: [], unavailable: true })
      throw error
    }
    return NextResponse.json({ boards: data ?? [], unavailable: false })
  } catch {
    return NextResponse.json({ error: 'Boards could not be loaded. Try again.' }, { status: 500 })
  }
}

// PUT /api/whiteboard { classId, sessionId?, kind, studentId?, doc, ready? } -> save one board.
export async function PUT(req: NextRequest) {
  try {
    if (Number(req.headers.get('content-length') || 0) > MAX_BOARD_BYTES)
      return NextResponse.json({ error: 'This board is too large to share. Clear some drawings.' }, { status: 413 })
    let body: Record<string, unknown>
    try {
      body = (await req.json()) as Record<string, unknown>
    } catch {
      return NextResponse.json({ error: 'Send the board as JSON.' }, { status: 400 })
    }
    const scope = await resolveWhiteboardScope(body.classId, body.sessionId)
    if (!scope.ok) return NextResponse.json({ error: scope.error }, { status: scope.status })
    const { access, schoolId, classId, sessionId, parentChildIds } = scope
    const { data: schoolRow } = await access.db.from('schools').select('module_visibility').eq('id', schoolId).maybeSingle()
    const mv = normalizeModuleVisibility(schoolRow?.module_visibility)
    if (mv.curriculum === false || mv['curriculum.whiteboard_studio'] === false) {
      return NextResponse.json(
        { error: 'Whiteboard live sharing is turned off in your school settings.', unavailable: true, reason: 'disabled_by_admin' },
        { status: 403 },
      )
    }
    const kind = body.kind as BoardKind
    if (!['teacher', 'student', 'feedback'].includes(kind))
      return NextResponse.json({ error: 'Choose a board.' }, { status: 400 })
    let studentId: string | null = null
    if (access.role === 'parent') {
      const decision = authorizeParentWrite(kind, body.studentId, parentChildIds)
      if (!decision.ok) return NextResponse.json({ error: decision.error }, { status: decision.status })
      studentId = decision.studentId
    } else if (access.role === 'student') {
      if (kind !== 'student') return NextResponse.json({ error: 'You can only change your own board.' }, { status: 403 })
      studentId = access.student!.id
    } else if (kind !== 'teacher') {
      if (!isUuid(body.studentId)) return NextResponse.json({ error: 'Choose a student.' }, { status: 400 })
      const { data: klass } = await access.db
        .from('school_classes')
        .select('student_ids')
        .eq('id', classId)
        .eq('school_id', schoolId)
        .maybeSingle()
      if (!((klass?.student_ids as string[] | undefined) ?? []).includes(body.studentId))
        return NextResponse.json({ error: 'That student is not in this class.' }, { status: 403 })
      studentId = body.studentId
    }
    const doc = deserializeBoard(body.doc)
    const now = new Date().toISOString()
    const row = {
      school_id: schoolId,
      class_id: classId,
      session_id: sessionId,
      student_id: studentId,
      kind,
      board_key: boardKey({ sessionId, classId, studentId, kind }),
      doc,
      ready: kind === 'student' ? body.ready === true : false,
      updated_by: access.user.id,
      updated_at: now,
    }
    const { error } = await access.db.from('whiteboard_boards').upsert(row, { onConflict: 'school_id,board_key' })
    if (error) {
      if (isMissingBoardsTable(error)) return NextResponse.json({ error: UNAVAILABLE, unavailable: true }, { status: 503 })
      throw error
    }
    return NextResponse.json({ ok: true, updated_at: now })
  } catch {
    return NextResponse.json({ error: 'The board could not be saved. Try again.' }, { status: 500 })
  }
}
