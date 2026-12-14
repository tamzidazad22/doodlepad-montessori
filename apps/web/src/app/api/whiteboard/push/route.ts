import { NextRequest, NextResponse } from 'next/server'
import { boardKey, deserializeBoard, isUuid, type BoardObject, type BoardTemplate } from '@/lib/whiteboard'
import { isMissingBoardsTable, resolveWhiteboardScope } from '@/lib/whiteboard-server'
import { normalizeModuleVisibility } from '@/lib/modules'

const MODES = ['merge', 'overwrite'] as const
type PushMode = (typeof MODES)[number]

type PushBody = {
  classId: string
  sessionId?: string | null
  mode?: PushMode
  studentIds?: string[]
  doc: {
    template: BoardTemplate
    templatePrompts?: string[]
    backgroundUrl?: string | null
    objects: BoardObject[]
  }
}

export async function POST(req: NextRequest) {
  try {
    let body: Record<string, unknown>
    try {
      body = (await req.json()) as Record<string, unknown>
    } catch {
      return NextResponse.json({ error: 'Send the board as JSON.' }, { status: 400 })
    }

    if (!isUuid(body.classId)) return NextResponse.json({ error: 'classId must be a valid UUID.' }, { status: 400 })
    if (body.sessionId !== undefined && body.sessionId !== null && !isUuid(body.sessionId))
      return NextResponse.json({ error: 'sessionId must be a valid UUID.' }, { status: 400 })

    const mode: PushMode = MODES.includes(body.mode as PushMode) ? (body.mode as PushMode) : 'merge'

    if (!body.doc || typeof body.doc !== 'object' || Array.isArray(body.doc))
      return NextResponse.json({ error: 'doc is required.' }, { status: 400 })
    const rawDoc = body.doc as Record<string, unknown>
    if (!Array.isArray(rawDoc.objects))
      return NextResponse.json({ error: 'doc.objects must be an array.' }, { status: 400 })

    const scope = await resolveWhiteboardScope(body.classId, body.sessionId ?? null)
    if (!scope.ok) return NextResponse.json({ error: scope.error }, { status: scope.status })
    const { access, schoolId, classId, sessionId } = scope

    const { data: schoolRow } = await access.db.from('schools').select('module_visibility').eq('id', schoolId).maybeSingle()
    const mv = normalizeModuleVisibility(schoolRow?.module_visibility)
    if (mv.curriculum === false || mv['curriculum.whiteboard_studio'] === false) {
      return NextResponse.json(
        { error: 'Whiteboard Studio is turned off in your school settings.', unavailable: true, reason: 'disabled_by_admin' },
        { status: 403 },
      )
    }

    if (access.role !== 'operator' && access.role !== 'teacher_guide') {
      return NextResponse.json({ error: 'Only teaching staff can push to student slates.' }, { status: 403 })
    }

    const { data: klass } = await access.db
      .from('school_classes')
      .select('student_ids')
      .eq('id', classId)
      .eq('school_id', schoolId)
      .maybeSingle()

    const studentIds: string[] = Array.isArray(klass?.student_ids) ? (klass.student_ids as string[]) : []
    if (studentIds.length === 0) {
      return NextResponse.json({ ok: true, pushed_count: 0, message: 'No students enrolled in this class.' })
    }

    let targetStudentIds: string[] = studentIds
    if (body.studentIds !== undefined) {
      if (Array.isArray(body.studentIds)) {
        targetStudentIds = (body.studentIds as unknown[]).filter(
          (id): id is string => typeof id === 'string' && isUuid(id) && studentIds.includes(id),
        )
        if (targetStudentIds.length === 0) {
          return NextResponse.json({ error: 'No valid enrolled students selected.' }, { status: 400 })
        }
      }
    }

    const teacherDoc = deserializeBoard(rawDoc)
    const now = new Date().toISOString()

    let existingBoards: Record<string, unknown>[] = []
    if (mode === 'merge') {
      let q = access.db
        .from('whiteboard_boards')
        .select('student_id,doc')
        .eq('school_id', schoolId)
        .eq('class_id', classId)
        .eq('kind', 'student')
      q = sessionId ? q.eq('session_id', sessionId) : q.is('session_id', null)
      q = q.in('student_id', targetStudentIds)
      const { data } = await q
      existingBoards = (data as Record<string, unknown>[] | null) ?? []
    }

    const existingByStudent = new Map<string, BoardObject[]>()
    for (const row of existingBoards) {
      if (typeof row.student_id === 'string' && row.doc) {
        const parsed = deserializeBoard(row.doc)
        if (parsed.objects.length > 0) {
          existingByStudent.set(row.student_id, parsed.objects)
        }
      }
    }

    const rows = targetStudentIds.map((studentId) => {
      let mergedObjects: BoardObject[]
      if (mode === 'merge') {
        const studentObjects = existingByStudent.get(studentId)
        mergedObjects = studentObjects
          ? [...teacherDoc.objects, ...studentObjects]
          : [...teacherDoc.objects]
      } else {
        mergedObjects = [...teacherDoc.objects]
      }

      const finalDoc = deserializeBoard({
        ...teacherDoc,
        objects: mergedObjects,
        pushed_at: now,
        pushed_by: access.user.id,
        push_mode: mode,
      })

      return {
        school_id: schoolId,
        class_id: classId,
        session_id: sessionId,
        student_id: studentId,
        kind: 'student' as const,
        board_key: boardKey({ sessionId, classId, studentId, kind: 'student' }),
        doc: finalDoc,
        ready: false,
        updated_by: access.user.id,
        updated_at: now,
      }
    })

    if (mode === 'overwrite') {
      let fbQ = access.db
        .from('whiteboard_boards')
        .delete()
        .eq('school_id', schoolId)
        .eq('class_id', classId)
        .eq('kind', 'feedback')
      fbQ = sessionId ? fbQ.eq('session_id', sessionId) : fbQ.is('session_id', null)
      fbQ = fbQ.in('student_id', targetStudentIds)
      await fbQ
    }

    const { error } = await access.db.from('whiteboard_boards').upsert(rows, { onConflict: 'school_id,board_key' })
    if (error) {
      if (isMissingBoardsTable(error)) {
        return NextResponse.json({ error: 'Whiteboard boards are not available yet.', unavailable: true }, { status: 503 })
      }
      throw error
    }

    return NextResponse.json({ ok: true, pushed_count: targetStudentIds.length, pushed_at: now, mode })
  } catch {
    return NextResponse.json({ error: 'Push failed. Try again.' }, { status: 500 })
  }
}
