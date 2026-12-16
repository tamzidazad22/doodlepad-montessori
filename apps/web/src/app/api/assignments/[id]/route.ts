import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireTeacherOrOperatorSchool } from '@/lib/auth/operator'
import { fetchAssignment, updateAssignment } from '@/lib/assignments-server'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

// GET /api/assignments/[id]
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await requireTeacherOrOperatorSchool()
    if ('error' in access) return fail(access.error, access.status)
    const { id } = await params
    const assignment = await fetchAssignment(createAdminClient(), access.schoolId, id)
    if (!assignment) return fail('Assignment not found.', 404)
    return NextResponse.json({ assignment })
  } catch {
    return fail('Assignment could not be loaded.', 500)
  }
}

// PATCH /api/assignments/[id]
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await requireTeacherOrOperatorSchool()
    if ('error' in access) return fail(access.error, access.status)
    const { id } = await params
    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object') return fail('Send the update as JSON.', 400)
    const {
      title,
      classId,
      sessionId,
      sessionIds,
      session_ids,
      subject,
      instructions,
      objectives,
      submissionTypes,
      gradingType,
      points,
      dueDate,
      status,
      quizData,
      allowPeerShowcase,
      allow_peer_showcase,
      templateMaterials,
      template_materials,
    } = body as Record<string, unknown>
    const patch: Record<string, unknown> = {}
    if (typeof title === 'string' && title.trim()) patch.title = title.trim()
    if (classId !== undefined) patch.class_id = typeof classId === 'string' ? classId : null
    const resolvedSessionIds = Array.isArray(sessionIds)
      ? (sessionIds as string[])
      : Array.isArray(session_ids)
        ? (session_ids as string[])
        : undefined
    if (resolvedSessionIds !== undefined) {
      patch.session_ids = resolvedSessionIds
      if (sessionId === undefined && resolvedSessionIds.length > 0) {
        patch.session_id = resolvedSessionIds[0]
      }
    }
    if (sessionId !== undefined) patch.session_id = typeof sessionId === 'string' ? sessionId : null
    if (subject !== undefined) patch.subject = (typeof subject === 'string' && (subject as string).trim()) ? (subject as string).trim() : 'General'
    if (instructions !== undefined) patch.instructions = typeof instructions === 'string' ? instructions : ''
    if (Array.isArray(objectives)) patch.objectives = objectives
    if (Array.isArray(submissionTypes)) patch.submission_types = submissionTypes
    if (gradingType === 'mastery' || gradingType === 'points' || gradingType === 'complete') patch.grading_type = gradingType
    if (typeof points === 'number') patch.points = points
    if (dueDate !== undefined) patch.due_date = typeof dueDate === 'string' ? dueDate : null
    if (status === 'draft' || status === 'published' || status === 'archived') patch.status = status
    if (Array.isArray(quizData)) patch.quiz_data = quizData
    if (allowPeerShowcase !== undefined) patch.allow_peer_showcase = Boolean(allowPeerShowcase)
    if (allow_peer_showcase !== undefined) patch.allow_peer_showcase = Boolean(allow_peer_showcase)
    const rawMaterials = templateMaterials ?? template_materials
    if (Array.isArray(rawMaterials)) patch.template_materials = rawMaterials
    const assignment = await updateAssignment(createAdminClient(), access.schoolId, id, patch)
    return NextResponse.json({ assignment })
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Assignment could not be updated.', 500)
  }
}

// DELETE /api/assignments/[id] — archives the assignment
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await requireTeacherOrOperatorSchool()
    if ('error' in access) return fail(access.error, access.status)
    const { id } = await params
    await updateAssignment(createAdminClient(), access.schoolId, id, { status: 'archived' })
    return NextResponse.json({ ok: true })
  } catch {
    return fail('Assignment could not be archived.', 500)
  }
}
