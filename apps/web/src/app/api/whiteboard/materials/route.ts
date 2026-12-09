import { NextRequest, NextResponse } from 'next/server'
import { buildSessionMaterialsPayload, mergeSessionMaterials, isUuid } from '@/lib/whiteboard'
import { resolveWhiteboardScope } from '@/lib/whiteboard-server'

// POST /api/whiteboard/materials { sessionId, classId, teacher?: {file_id,title}, students?: [{student_id,file_id,title}] }
// Appends already-uploaded whiteboard snapshots (via /api/learning-files) to the session's materials.
// Backward compatible: only activity_snapshot.resources / activity_snapshot.whiteboard_work change, no new column.
export async function POST(req: NextRequest) {
  try {
    let body: Record<string, unknown>
    try {
      body = (await req.json()) as Record<string, unknown>
    } catch {
      return NextResponse.json({ error: 'Send the details as JSON.' }, { status: 400 })
    }
    if (!isUuid(body.sessionId)) return NextResponse.json({ error: 'Open a session first.' }, { status: 400 })
    const scope = await resolveWhiteboardScope(body.classId, body.sessionId)
    if (!scope.ok) return NextResponse.json({ error: scope.error }, { status: scope.status })
    const { access, schoolId, classId, sessionId } = scope
    if (access.role !== 'operator' && access.role !== 'teacher_guide')
      return NextResponse.json({ error: 'Teaching access required.' }, { status: 403 })
    const payload = buildSessionMaterialsPayload({
      sessionId: sessionId!,
      classId,
      teacher: body.teacher as { file_id: string; title: string } | null,
      students: Array.isArray(body.students) ? (body.students as { student_id: string; file_id: string; title: string }[]).slice(0, 60) : [],
    })
    if (!payload.teacher && !payload.students.length)
      return NextResponse.json({ error: 'Nothing to add. Draw something and save again.' }, { status: 400 })
    // Every file must be a file in this school.
    const fileIds = [...(payload.teacher ? [payload.teacher.file_id] : []), ...payload.students.map((s) => s.file_id)]
    const { data: files, error: fileError } = await access.db.from('learning_files').select('id').eq('school_id', schoolId).in('id', fileIds)
    if (fileError) throw fileError
    if ((files ?? []).length !== new Set(fileIds).size)
      return NextResponse.json({ error: 'One of the saved images could not be found. Save the board again.' }, { status: 422 })

    for (let attempt = 0; attempt < 2; attempt++) {
      const { data: session, error } = await access.db
        .from('learning_sessions')
        .select('id,version,activity_snapshot')
        .eq('id', sessionId!)
        .eq('school_id', schoolId)
        .eq('class_id', classId)
        .maybeSingle()
      if (error) throw error
      if (!session) return NextResponse.json({ error: 'Session not found.' }, { status: 404 })
      let merged
      try {
        merged = mergeSessionMaterials(session.activity_snapshot, payload)
      } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not add to materials.' }, { status: 422 })
      }
      const { data: updated, error: updateError } = await access.db
        .from('learning_sessions')
        .update({ activity_snapshot: merged, version: Number(session.version || 1) + 1, updated_at: new Date().toISOString(), updated_by: access.user.id })
        .eq('id', sessionId!)
        .eq('school_id', schoolId)
        .eq('version', session.version)
        .select('id,version')
        .maybeSingle()
      if (updateError) throw updateError
      if (updated) return NextResponse.json({ ok: true, version: updated.version, resources: merged.resources?.length ?? 0 })
    }
    return NextResponse.json({ error: 'The session changed while saving. Try again.' }, { status: 409 })
  } catch {
    return NextResponse.json({ error: 'Could not add to session materials. Try again.' }, { status: 500 })
  }
}
