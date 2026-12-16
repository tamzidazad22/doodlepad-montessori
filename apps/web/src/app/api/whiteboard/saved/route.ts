import { NextRequest, NextResponse } from 'next/server'
import { isUuid } from '@/lib/whiteboard'
import { isMissingBoardsTable, resolveWhiteboardScope } from '@/lib/whiteboard-server'

export async function GET(req: NextRequest) {
  try {
    const classId = req.nextUrl.searchParams.get('class_id')
    const scope = await resolveWhiteboardScope(classId, null)
    if (!scope.ok) return NextResponse.json({ error: scope.error }, { status: scope.status })
    const { access, schoolId, classId: cid } = scope
    if (access.role === 'student' || access.role === 'parent')
      return NextResponse.json({ error: 'Not available.' }, { status: 403 })

    const { data, error } = await access.db
      .from('whiteboard_boards')
      .select('board_key,doc,created_at,updated_at')
      .eq('school_id', schoolId)
      .eq('class_id', cid)
      .eq('kind', 'teacher')
      .like('board_key', 'saved:%')
      .order('updated_at', { ascending: false })
      .limit(200)

    if (error) {
      if (isMissingBoardsTable(error)) return NextResponse.json({ boards: [], unavailable: true })
      throw error
    }

    const boards = (data ?? []).map((row) => {
      const doc = (row.doc ?? {}) as Record<string, unknown>
      return { ...doc, createdAt: doc.createdAt ?? row.created_at, updatedAt: doc.updatedAt ?? row.updated_at }
    })

    return NextResponse.json({ boards })
  } catch {
    return NextResponse.json({ error: 'Could not load saved boards.' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    let body: Record<string, unknown>
    try {
      body = (await req.json()) as Record<string, unknown>
    } catch {
      return NextResponse.json({ error: 'Send JSON.' }, { status: 400 })
    }
    const { classId, board } = body as { classId: unknown; board: Record<string, unknown> | undefined }
    const scope = await resolveWhiteboardScope(classId, null)
    if (!scope.ok) return NextResponse.json({ error: scope.error }, { status: scope.status })
    const { access, schoolId, classId: cid } = scope
    if (access.role === 'student' || access.role === 'parent')
      return NextResponse.json({ error: 'Not available.' }, { status: 403 })
    if (!board || typeof board !== 'object' || !board.id || typeof board.id !== 'string')
      return NextResponse.json({ error: 'Board id is required.' }, { status: 400 })

    const boardKey = `saved:${board.id}`
    const now = new Date().toISOString()
    const doc = {
      ...board,
      authorId: board.authorId || access.user.id,
      authorName: board.authorName || (access.user.user_metadata?.full_name as string) || (access.user.user_metadata?.name as string) || access.user.email?.split('@')[0] || 'Teacher',
      saved_board: true,
    }

    const { error } = await access.db.from('whiteboard_boards').upsert(
      {
        school_id: schoolId,
        class_id: cid,
        session_id: (board.sessionId as string) || null,
        student_id: null,
        kind: 'teacher' as const,
        board_key: boardKey,
        doc,
        ready: false,
        updated_by: access.user.id,
        updated_at: now,
      },
      { onConflict: 'school_id,board_key' },
    )

    if (error) {
      if (isMissingBoardsTable(error)) return NextResponse.json({ error: 'Saved boards not available yet.' }, { status: 503 })
      throw error
    }

    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Could not save board.' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const classId = req.nextUrl.searchParams.get('class_id')
    const id = req.nextUrl.searchParams.get('id')
    const scope = await resolveWhiteboardScope(classId, null)
    if (!scope.ok) return NextResponse.json({ error: scope.error }, { status: scope.status })
    const { access, schoolId, classId: cid } = scope
    if (access.role === 'student' || access.role === 'parent')
      return NextResponse.json({ error: 'Not available.' }, { status: 403 })
    if (!id) return NextResponse.json({ error: 'Board id is required.' }, { status: 400 })

    await access.db
      .from('whiteboard_boards')
      .delete()
      .eq('school_id', schoolId)
      .eq('class_id', cid)
      .eq('board_key', `saved:${id}`)

    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Could not delete board.' }, { status: 500 })
  }
}
