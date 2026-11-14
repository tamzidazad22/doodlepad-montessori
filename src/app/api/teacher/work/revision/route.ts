import { NextRequest, NextResponse } from 'next/server'
import { workflowAccess } from '@/lib/workflow-access'
import { isUuid } from '@/lib/curriculum'
import { object, text } from '@/lib/learning-workflow'
import {
  getInMemoryRevision,
  saveInMemoryRevision,
  type WorkRevisionStatus,
} from '@/lib/student-work-revisions'

export async function POST(req: NextRequest) {
  try {
    const a = await workflowAccess()
    if ('error' in a) return NextResponse.json({ error: a.error }, { status: a.status })
    const { db, role } = a

    if (role !== 'teacher_guide' && role !== 'operator') {
      return NextResponse.json({ error: 'Teaching access required.' }, { status: 403 })
    }

    const body = object(await req.json())
    const sessionId = String(body.session_id || '')
    const studentId = String(body.student_id || '')

    if (!isUuid(sessionId) || !isUuid(studentId)) {
      return NextResponse.json({ error: 'Valid session_id and student_id required.' }, { status: 400 })
    }

    const revisionNote = text(body.revision_note, 2000, true)
    if (!revisionNote) {
      return NextResponse.json({ error: 'Please provide a note explaining what to revise.' }, { status: 400 })
    }

    // Verify session belongs to school and class accessible by teacher
    const { data: session, error: sessionErr } = await db
      .from('learning_sessions')
      .select('id,class_id,school_id,student_ids')
      .eq('id', sessionId)
      .in('school_id', a.schoolIds)
      .maybeSingle()

    if (sessionErr || !session) {
      return NextResponse.json({ error: 'Session not found.' }, { status: 404 })
    }

    if (role === 'teacher_guide' && !a.classes.some((c) => c.id === session.class_id)) {
      return NextResponse.json({ error: 'Class access denied.' }, { status: 403 })
    }

    if (!session.student_ids.includes(studentId)) {
      return NextResponse.json({ error: 'Student is not enrolled in this session.' }, { status: 400 })
    }

    const nowIso = new Date().toISOString()
    const nextStatus: WorkRevisionStatus = 'revision_requested'

    // Update in Supabase
    let updatedWork: Record<string, unknown> | null = null

    try {
      const { data, error } = await db
        .from('learning_work')
        .update({
          status: nextStatus,
          revision_note: revisionNote,
          revision_requested_at: nowIso,
        })
        .eq('session_id', sessionId)
        .eq('student_id', studentId)
        .select('*')
        .maybeSingle()

      if (!error && data) {
        updatedWork = data
      }
    } catch {
      // Column may not exist; handled by in-memory fallback
    }

    // Fallback if work row exists without new columns or mock
    const existingInMem = getInMemoryRevision(sessionId, studentId)
    const savedInMem = saveInMemoryRevision({
      session_id: sessionId,
      student_id: studentId,
      status: nextStatus,
      revision_note: revisionNote,
      revision_requested_at: nowIso,
      revision_history: existingInMem?.revision_history ?? [],
      self_reflection: existingInMem?.self_reflection ?? {},
    })

    const finalWork = updatedWork
      ? {
          ...updatedWork,
          status: nextStatus,
          revision_note: revisionNote,
          revision_requested_at: nowIso,
        }
      : {
          session_id: sessionId,
          student_id: studentId,
          status: nextStatus,
          revision_note: revisionNote,
          revision_requested_at: nowIso,
          revision_history: savedInMem.revision_history,
          self_reflection: savedInMem.self_reflection,
        }

    return NextResponse.json({ success: true, work: finalWork })
  } catch (error) {
    const e = error as { message?: string }
    return NextResponse.json(
      { error: e.message || 'Could not request revision.' },
      { status: 500 },
    )
  }
}
