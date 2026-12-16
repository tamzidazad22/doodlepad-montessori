import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireTeacherOrOperatorSchool } from '@/lib/auth/operator'
import { fetchAssignments, createAssignment } from '@/lib/assignments-server'
import { logServerError } from '@/lib/server-error-logger'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

// GET /api/assignments?classId=...&sessionId=...&status=...
export async function GET(req: NextRequest) {
  try {
    const access = await requireTeacherOrOperatorSchool()
    if ('error' in access) return fail(access.error, access.status)
    const p = req.nextUrl.searchParams
    const assignments = await fetchAssignments(createAdminClient(), access.schoolId, {
      classId: p.get('classId'),
      sessionId: p.get('sessionId'),
      status: p.get('status'),
    })
    return NextResponse.json({ assignments })
  } catch (err) {
    await logServerError({ endpoint: 'GET /api/assignments', error: err })
    return fail('Assignments could not be loaded.', 500)
  }
}

// POST /api/assignments  { title, classId?, sessionId?, subject?, instructions?, objectives?, submissionTypes?, gradingType?, points?, dueDate?, status? }
export async function POST(req: NextRequest) {
  try {
    const access = await requireTeacherOrOperatorSchool()
    if ('error' in access) return fail(access.error, access.status)
    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object') return fail('Send the assignment as JSON.', 400)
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
    if (!title || typeof title !== 'string' || !title.trim())
      return fail('Title is required.', 400)
    const numericPoints =
      typeof points === 'number'
        ? points
        : typeof points === 'string' && !isNaN(Number(points))
          ? Number(points)
          : 100
    const resolvedSessionIds = Array.isArray(sessionIds)
      ? (sessionIds as string[])
      : Array.isArray(session_ids)
        ? (session_ids as string[])
        : undefined
    const effectiveSessionId =
      typeof sessionId === 'string' && sessionId.trim()
        ? sessionId.trim()
        : resolvedSessionIds && resolvedSessionIds.length > 0
          ? resolvedSessionIds[0]
          : null

    const assignment = await createAssignment(createAdminClient(), {
      school_id: access.schoolId,
      title: title.trim(),
      class_id: typeof classId === 'string' ? classId : null,
      session_id: effectiveSessionId,
      session_ids: resolvedSessionIds,
      subject: typeof subject === 'string' && subject.trim() ? subject.trim() : 'General',
      instructions: typeof instructions === 'string' ? instructions : '',
      objectives: Array.isArray(objectives) ? (objectives as string[]) : undefined,
      submission_types: Array.isArray(submissionTypes) ? (submissionTypes as string[]) : undefined,
      grading_type:
        gradingType === 'points' || gradingType === 'complete'
          ? (gradingType as 'points' | 'complete')
          : 'mastery',
      points: numericPoints,
      due_date: typeof dueDate === 'string' ? dueDate : null,
      status: status === 'draft' || status === 'archived' ? (status as 'draft' | 'archived') : 'published',
      quiz_data: Array.isArray(quizData) ? quizData : undefined,
      allow_peer_showcase: allowPeerShowcase === true || allow_peer_showcase === true,
      template_materials: Array.isArray(templateMaterials)
        ? templateMaterials
        : Array.isArray(template_materials)
          ? template_materials
          : [],
      created_by: access.user.id,
    })
    return NextResponse.json({ assignment }, { status: 201 })
  } catch (err) {
    await logServerError({ endpoint: 'POST /api/assignments', error: err })
    return fail(err instanceof Error ? err.message : 'Assignment could not be saved.', 500)
  }
}
