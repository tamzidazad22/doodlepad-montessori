import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRequestUser } from '@/lib/auth/request-user'
import { getUserRole } from '@/lib/auth/roles'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

// PATCH /api/assignments/[id]/submissions/draft
// Saves a student's work-in-progress link, whiteboard canvas ID, or interactive slate BoardDoc.
// Body: { studentWorkLink?: string; studentCanvasId?: string; boardDoc?: object; snapshotUrl?: string }
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getRequestUser()
    if (!user) return fail('Sign in to continue.', 401)
    const role = getUserRole(user)
    if (role !== 'student') return fail('Only students may save draft work links.', 403)

    const { id: assignmentId } = await params
    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object') return fail('Send the draft as JSON.', 400)

    const { studentWorkLink, studentCanvasId, boardDoc, snapshotUrl } = body as Record<string, unknown>
    if (
      studentWorkLink !== undefined &&
      studentWorkLink !== null &&
      typeof studentWorkLink !== 'string'
    ) {
      return fail('studentWorkLink must be a string.', 400)
    }
    if (boardDoc !== undefined && boardDoc !== null && (typeof boardDoc !== 'object' || Array.isArray(boardDoc))) {
      return fail('boardDoc must be an object.', 400)
    }
    if (snapshotUrl !== undefined && snapshotUrl !== null && typeof snapshotUrl !== 'string') {
      return fail('snapshotUrl must be a string.', 400)
    }

    const admin = createAdminClient()
    let studentId: string | null = null
    let schoolId: string | null = null

    // 1. Look up student_accounts mapping
    const { data: account } = await admin
      .from('student_accounts')
      .select('student_id,school_id')
      .eq('user_id', user.id)
      .maybeSingle()

    if (account?.student_id) {
      studentId = account.student_id as string
      schoolId = (account.school_id as string) || null
    }

    // 2. Fallback to direct students query (for schemas with user_id or test mocks)
    if (!studentId) {
      const { data: directStudent } = await admin
        .from('students')
        .select('id,school_id')
        .eq('user_id', user.id)
        .maybeSingle()
      if (directStudent?.id) {
        studentId = directStudent.id as string
        schoolId = (directStudent.school_id as string) || null
      }
    }

    // If schoolId is still null, retrieve it from students using studentId
    if (studentId && !schoolId) {
      const { data: studentRec } = await admin
        .from('students')
        .select('school_id')
        .eq('id', studentId)
        .maybeSingle()
      if (studentRec?.school_id) {
        schoolId = studentRec.school_id as string
      }
    }

    if (!studentId || !schoolId) return fail('Student record not found.', 403)

    // Load any existing submission to merge quiz_answers
    const { data: existing } = await admin
      .from('assignment_submissions')
      .select('id,quiz_answers')
      .eq('assignment_id', assignmentId)
      .eq('student_id', studentId)
      .maybeSingle()

    const prevAnswers =
      existing?.quiz_answers && typeof existing.quiz_answers === 'object'
        ? (existing.quiz_answers as Record<string, unknown>)
        : {}

    const updatedAnswers: Record<string, unknown> = { ...prevAnswers }
    if (typeof studentWorkLink === 'string') updatedAnswers._work_link = studentWorkLink
    if (typeof studentCanvasId === 'string') updatedAnswers._canvas_id = studentCanvasId
    if (boardDoc && typeof boardDoc === 'object' && !Array.isArray(boardDoc)) updatedAnswers._board_doc = boardDoc
    if (typeof snapshotUrl === 'string') updatedAnswers._snapshot_url = snapshotUrl
    updatedAnswers._updated_at = new Date().toISOString()

    if (existing?.id) {
      const { data, error } = await admin
        .from('assignment_submissions')
        .update({ quiz_answers: updatedAnswers, submitted_at: new Date().toISOString() })
        .eq('id', existing.id)
        .select()
        .single()
      if (error) throw error
      return NextResponse.json({ submission: data })
    }

    // Create a bare draft record so the link is persisted even before full submission
    const { data, error } = await admin
      .from('assignment_submissions')
      .insert({
        assignment_id: assignmentId,
        student_id: studentId,
        school_id: schoolId,
        submission_type: 'draft',
        response: '',
        attachments: [],
        quiz_answers: updatedAnswers,
      })
      .select()
      .single()
    if (error) throw error
    return NextResponse.json({ submission: data }, { status: 201 })
  } catch {
    return fail('Draft could not be saved.', 500)
  }
}
