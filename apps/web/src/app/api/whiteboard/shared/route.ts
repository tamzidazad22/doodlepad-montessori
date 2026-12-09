import { NextRequest, NextResponse } from 'next/server'
import { BOARD_HEIGHT, BOARD_WIDTH, authorizeParentWrite, boardKey, createEmptyBoard, deserializeBoard } from '@/lib/whiteboard'
import {
  SHARED_MAX_BODY_BYTES,
  SHARED_MAX_RETRIES,
  applySharedChange,
  firstNameOf,
  isCursorFresh,
  isSharedBoardUnavailable,
  sharedAuthorColor,
  sharedUnavailableBody,
  type ClientCursor,
  type SharedActor,
} from '@/lib/whiteboard-shared'
import { resolveWhiteboardScope, type ScopeResult } from '@/lib/whiteboard-server'
import { normalizeModuleVisibility } from '@/lib/modules'

type Scope = Extract<ScopeResult, { ok: true }>

const cursorPresence = new Map<string, Map<string, ClientCursor>>()

// Shared (collaborative) board. One row per class/session: kind 'shared', student_id NULL.
// GET  /api/whiteboard/shared?class=&session=  -> { board: { doc, version, updated_at } | null }
// POST /api/whiteboard/shared { classId, sessionId?, studentId?, add?, remove?, clear?, collaborative? }
// Changes are merged by object id on the server (compare-and-swap on `version`), never a whole-board replace.

async function moduleOff(scope: Scope): Promise<boolean> {
  const { data } = await scope.access.db.from('schools').select('module_visibility').eq('id', scope.schoolId).maybeSingle()
  const mv = normalizeModuleVisibility(data?.module_visibility)
  return mv.curriculum === false || mv['curriculum.whiteboard_studio'] === false
}

const disabled = () =>
  NextResponse.json({ error: 'Whiteboard live sharing is turned off in your school settings.', unavailable: true, reason: 'disabled_by_admin' }, { status: 403 })

function staffActor(user: { id: string; user_metadata?: unknown }): SharedActor {
  const meta = user.user_metadata as Record<string, unknown> | undefined
  return { staff: true, by: user.id, byName: firstNameOf(meta?.full_name ?? meta?.name, 'Teacher') }
}

const unavailable = () => NextResponse.json(sharedUnavailableBody(), { status: 503 })

export async function GET(req: NextRequest) {
  try {
    const p = req.nextUrl.searchParams
    const scope = await resolveWhiteboardScope(p.get('class'), p.get('session'))
    if (!scope.ok) return NextResponse.json({ error: scope.error }, { status: scope.status })
    if (await moduleOff(scope)) return NextResponse.json({ board: null, unavailable: true, reason: 'disabled_by_admin' })
    const { access, schoolId, classId, sessionId } = scope
    const key = boardKey({ sessionId, classId, kind: 'shared' })
    const { data, error } = await access.db
      .from('whiteboard_boards')
      .select('doc,version,updated_at')
      .eq('school_id', schoolId)
      .eq('board_key', key)
      .maybeSingle()
    if (error) {
      if (isSharedBoardUnavailable(error)) return unavailable()
      throw error
    }
    // `you` lets teaching staff label and undo their own drawings (parents and students already know their child).
    let you =
      access.role === 'parent'
        ? null
        : access.role === 'student'
          ? { staff: false, by: access.student!.id as string, byName: firstNameOf(access.student!.first_name, 'Student') }
          : staffActor(access.user)
    if (access.role === 'parent') {
      const studentId = p.get('studentId') || p.get('student')
      if (studentId && scope.parentChildIds.includes(studentId)) {
        const kids = ('children' in access ? access.children : []) as { id: string; first_name?: string | null }[]
        you = { staff: false, by: studentId, byName: firstNameOf(kids.find((k) => k.id === studentId)?.first_name, 'Student') }
      }
    }
    // Cursor presence: read cx/cy from query params
    const cxRaw = p.get('cx')
    const cyRaw = p.get('cy')
    const cx = cxRaw !== null ? parseFloat(cxRaw) : NaN
    const cy = cyRaw !== null ? parseFloat(cyRaw) : NaN
    const now = Date.now()
    if (you && Number.isFinite(cx) && Number.isFinite(cy) && cx >= 0 && cx <= BOARD_WIDTH && cy >= 0 && cy <= BOARD_HEIGHT) {
      let boardCursors = cursorPresence.get(key)
      if (!boardCursors) { boardCursors = new Map(); cursorPresence.set(key, boardCursors) }
      boardCursors.set(you.by, { by: you.by, byName: you.byName, x: cx, y: cy, color: sharedAuthorColor(you.by), updatedAt: now })
    }
    // Clean up stale cursors
    const boardCursors2 = cursorPresence.get(key)
    const cursors: ClientCursor[] = []
    if (boardCursors2) {
      for (const [id, cursor] of boardCursors2) {
        if (!isCursorFresh(cursor, now)) { boardCursors2.delete(id) }
        else if (!you || id !== you.by) { cursors.push(cursor) }
      }
    }
    return NextResponse.json({ board: data ? { doc: deserializeBoard(data.doc), version: data.version, updated_at: data.updated_at } : null, you, cursors })
  } catch {
    return NextResponse.json({ error: 'The shared board could not be loaded. Try again.' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    if (Number(req.headers.get('content-length') || 0) > SHARED_MAX_BODY_BYTES)
      return NextResponse.json({ error: 'That is too much to send at once.' }, { status: 413 })
    let body: Record<string, unknown>
    try {
      body = (await req.json()) as Record<string, unknown>
    } catch {
      return NextResponse.json({ error: 'Send the change as JSON.' }, { status: 400 })
    }
    const scope = await resolveWhiteboardScope(body.classId, body.sessionId)
    if (!scope.ok) return NextResponse.json({ error: scope.error }, { status: scope.status })
    if (await moduleOff(scope)) return disabled()
    const { access, schoolId, classId, sessionId, parentChildIds } = scope

    // Who is acting. Authors are decided here from the signed-in user, never from the request body.
    let actor: SharedActor
    if (access.role === 'parent') {
      const decision = authorizeParentWrite('student', body.studentId, parentChildIds)
      if (!decision.ok) return NextResponse.json({ error: decision.error }, { status: decision.status })
      const kids = ('children' in access ? access.children : []) as { id: string; first_name?: string | null }[]
      actor = { staff: false, by: decision.studentId, byName: firstNameOf(kids.find((k) => k.id === decision.studentId)?.first_name, 'Student') }
    } else if (access.role === 'student') {
      actor = { staff: false, by: access.student!.id as string, byName: firstNameOf(access.student!.first_name, 'Student') }
    } else {
      actor = staffActor(access.user)
    }

    const key = boardKey({ sessionId, classId, kind: 'shared' })
    // Optional live cursor update
    const cursorBody = body.cursor as { x?: unknown; y?: unknown } | undefined
    if (cursorBody && typeof cursorBody.x === 'number' && typeof cursorBody.y === 'number' &&
        Number.isFinite(cursorBody.x) && Number.isFinite(cursorBody.y) &&
        cursorBody.x >= 0 && cursorBody.x <= BOARD_WIDTH && cursorBody.y >= 0 && cursorBody.y <= BOARD_HEIGHT) {
      let boardCursors = cursorPresence.get(key)
      if (!boardCursors) { boardCursors = new Map(); cursorPresence.set(key, boardCursors) }
      boardCursors.set(actor.by, { by: actor.by, byName: actor.byName, x: cursorBody.x, y: cursorBody.y, color: sharedAuthorColor(actor.by), updatedAt: Date.now() })
    }
    const change = { add: body.add, remove: body.remove, clear: body.clear, collaborative: body.collaborative, locked: body.locked }
    for (let attempt = 0; attempt < SHARED_MAX_RETRIES; attempt++) {
      const { data: row, error: readError } = await access.db
        .from('whiteboard_boards')
        .select('id,doc,version')
        .eq('school_id', schoolId)
        .eq('board_key', key)
        .maybeSingle()
      if (readError) {
        if (isSharedBoardUnavailable(readError)) return unavailable()
        throw readError
      }
      const result = applySharedChange(row ? deserializeBoard(row.doc) : createEmptyBoard(), change, actor)
      if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
      const now = new Date().toISOString()
      if (!row) {
        if (!result.changed) return NextResponse.json({ ok: true, version: 0, collaborative: false })
        const { error } = await access.db.from('whiteboard_boards').insert({
          school_id: schoolId,
          class_id: classId,
          session_id: sessionId,
          student_id: null,
          kind: 'shared',
          board_key: key,
          doc: result.doc,
          ready: false,
          version: 1,
          updated_by: access.user.id,
          updated_at: now,
        })
        if (!error) return NextResponse.json({ ok: true, version: 1, collaborative: result.doc.collaborative === true })
        if (isSharedBoardUnavailable(error)) return unavailable()
        if (error.code === '23505') continue // someone created it first: re-read and merge
        throw error
      }
      const version = row.version as number
      if (!result.changed) return NextResponse.json({ ok: true, version, collaborative: result.doc.collaborative === true })
      const { data: updated, error } = await access.db
        .from('whiteboard_boards')
        .update({ doc: result.doc, version: version + 1, updated_by: access.user.id, updated_at: now })
        .eq('id', row.id)
        .eq('version', version)
        .select('id')
      if (error) {
        if (isSharedBoardUnavailable(error)) return unavailable()
        throw error
      }
      if (updated && updated.length) return NextResponse.json({ ok: true, version: version + 1, collaborative: result.doc.collaborative === true })
      // The version moved under us: another person saved first. Re-read, re-merge, try again.
    }
    return NextResponse.json({ error: 'The board is busy. Try again.', retry: true }, { status: 409 })
  } catch {
    return NextResponse.json({ error: 'Your drawing could not be shared. Try again.' }, { status: 500 })
  }
}
