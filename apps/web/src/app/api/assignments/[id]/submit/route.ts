import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRequestUser } from '@/lib/auth/request-user'
import { getUserRole } from '@/lib/auth/roles'
import {
  fetchStudentSubmission,
  fetchSubmissions,
  createSubmission,
} from '@/lib/assignments-server'
import { getParentFamilyIds } from '@/lib/families-server'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

// GET /api/assignments/[id]/submit
// Student: returns their own submission + grading feedback.
// Parent: returns submission for ?studentId=... (must be their child).
// Operator/teacher: returns all submissions for the assignment.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getRequestUser()
    if (!user) return fail('Sign in to continue.', 401)
    const { id: assignmentId } = await params
    const admin = createAdminClient()
    const role = getUserRole(user)

    if (role === 'student') {
      const { data: account, error: accountError } = await admin
        .from('student_accounts')
        .select('student_id,school_id')
        .eq('user_id', user.id)
        .maybeSingle()
      if (accountError || !account) return fail('Student record not found.', 403)
      const student = { id: account.student_id as string, school_id: account.school_id as string }
      const submission = await fetchStudentSubmission(
        admin,
        student.school_id,
        assignmentId,
        student.id,
      )
      return NextResponse.json({ submission: submission ?? null })
    }

    if (role === 'parent') {
      const studentId = req.nextUrl.searchParams.get('studentId')
      if (!studentId) return NextResponse.json({ submission: null })
      const familyIds = await getParentFamilyIds(admin, user.id)
      if (!familyIds.length) return fail('No family record found.', 403)
      const { data: student, error: studentError } = await admin
        .from('students')
        .select('id,school_id,family_id')
        .eq('id', studentId)
        .maybeSingle()
      if (studentError || !student) return fail('Student not found.', 404)
      if (!familyIds.includes(student.family_id as string)) return fail('Access denied.', 403)
      const submission = await fetchStudentSubmission(
        admin,
        student.school_id as string,
        assignmentId,
        studentId,
      )
      return NextResponse.json({ submission: submission ?? null })
    }

    // Operator / teacher: return all submissions
    const { data: assignment } = await admin
      .from('assignments')
      .select('school_id')
      .eq('id', assignmentId)
      .maybeSingle()
    if (!assignment) return fail('Assignment not found.', 404)
    const submissions = await fetchSubmissions(admin, assignment.school_id as string, assignmentId)
    return NextResponse.json({ submissions })
  } catch {
    return fail('Submission could not be loaded.', 500)
  }
}

type AttachmentInput = {
  url?: unknown
  file_name?: unknown
  file_size?: unknown
  mime_type?: unknown
}

// POST /api/assignments/[id]/submit
// Student submits work. Parent may submit on behalf of a child (requires studentId in body).
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getRequestUser()
    if (!user) return fail('Sign in to continue.', 401)
    const { id: assignmentId } = await params
    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object') return fail('Send the submission as JSON.', 400)

    const role = getUserRole(user)
    if (role !== 'student' && role !== 'parent') {
      return fail('Only students and parents may use this endpoint.', 403)
    }

    const {
      submission_type,
      content,
      attachments,
      video_url,
      whiteboard_board_id,
      audit_checklist,
      boardDoc,
      studentId: bodyStudentId,
    } = body as Record<string, unknown>

    const admin = createAdminClient()

    let resolvedStudentId: string
    let resolvedSchoolId: string

    if (role === 'student') {
      const { data: account, error: accountError } = await admin
        .from('student_accounts')
        .select('student_id,school_id')
        .eq('user_id', user.id)
        .maybeSingle()
      if (accountError || !account) return fail('Student record not found.', 403)
      resolvedStudentId = account.student_id as string
      resolvedSchoolId = account.school_id as string
    } else {
      // parent role
      if (!bodyStudentId || typeof bodyStudentId !== 'string') {
        return fail('studentId is required for parent submissions.', 400)
      }
      const familyIds = await getParentFamilyIds(admin, user.id)
      if (!familyIds.length) return fail('No family record found.', 403)
      const { data: student, error: studentError } = await admin
        .from('students')
        .select('id,school_id,family_id')
        .eq('id', bodyStudentId)
        .maybeSingle()
      if (studentError || !student) return fail('Student not found.', 404)
      if (!familyIds.includes(student.family_id as string)) return fail('Access denied.', 403)
      resolvedStudentId = bodyStudentId
      resolvedSchoolId = student.school_id as string
    }

    const { data: assignment, error: assignmentError } = await admin
      .from('assignments')
      .select('school_id')
      .eq('id', assignmentId)
      .maybeSingle()
    if (assignmentError || !assignment) return fail('Assignment not found.', 404)

    const subType = typeof submission_type === 'string' ? submission_type : 'text'

    let responseValue = typeof content === 'string' ? content : ''
    if (!responseValue && (video_url || whiteboard_board_id)) {
      responseValue = JSON.stringify({
        ...(video_url ? { video_url } : {}),
        ...(whiteboard_board_id ? { whiteboard_board_id } : {}),
      })
    }

    if (subType === 'whiteboard_drawing' && responseValue.trim().startsWith('{')) {
      try {
        const v = JSON.parse(responseValue)
        if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
          responseValue = ''
        }
      } catch {
        // not valid JSON
      }
    }

    const mappedAttachments = Array.isArray(attachments)
      ? (attachments as AttachmentInput[]).map((a) => ({
          name: typeof a.file_name === 'string' ? a.file_name : '',
          url: typeof a.url === 'string' ? a.url : '',
          size: typeof a.file_size === 'number' ? a.file_size : undefined,
          type: typeof a.mime_type === 'string' ? a.mime_type : undefined,
        }))
      : []

    if (typeof video_url === 'string' && video_url && mappedAttachments.length === 0) {
      mappedAttachments.push({ name: 'video', url: video_url, size: undefined, type: 'video' })
    }

    let quizAnswers: Record<string, unknown> = {}
    if (subType === 'quiz' && typeof content === 'string') {
      try {
        const parsed = JSON.parse(content)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          quizAnswers = parsed as Record<string, unknown>
        }
      } catch {
        // non-JSON content for quiz — leave answers empty
      }
    }
    if (audit_checklist && typeof audit_checklist === 'object' && !Array.isArray(audit_checklist)) {
      quizAnswers._audit_checklist = audit_checklist
    }
    if (boardDoc && typeof boardDoc === 'object' && !Array.isArray(boardDoc)) {
      quizAnswers._board_doc = boardDoc
    }

    const submission = await createSubmission(admin, {
      assignment_id: assignmentId,
      student_id: resolvedStudentId,
      school_id: resolvedSchoolId,
      submission_type: subType,
      response: responseValue,
      attachments: mappedAttachments,
      quiz_answers: quizAnswers,
    })

    const { data: updated } = await admin
      .from('assignment_submissions')
      .update({ status: 'submitted', submitted_at: new Date().toISOString() })
      .eq('id', submission.id)
      .select()
      .single()

    return NextResponse.json({ submission: updated ?? submission }, { status: 201 })
  } catch {
    return fail('Submission could not be saved.', 500)
  }
}
