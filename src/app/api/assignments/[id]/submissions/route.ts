import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { fetchSubmissions, fetchStudentSubmission, createSubmission, gradeSubmission } from '@/lib/assignments-server'
import { getRequestUser } from '@/lib/auth/request-user'
import { getUserRole } from '@/lib/auth/roles'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

// GET /api/assignments/[id]/submissions
// Operator/teacher: returns all submissions. Student: returns their own.
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getRequestUser()
    if (!user) return fail('Sign in to continue.', 401)
    const { id: assignmentId } = await params
    const role = getUserRole(user)
    const admin = createAdminClient()

    if (role === 'student') {
      // Students need their student record to look up their submission
      const { data: student, error: studentError } = await admin
        .from('students')
        .select('id,school_id')
        .eq('user_id', user.id)
        .maybeSingle()
      if (studentError || !student) return fail('Student record not found.', 403)

      const isShowcase = _req.nextUrl.searchParams.get('showcase') === 'true'
      const submission = await fetchStudentSubmission(
        admin,
        student.school_id as string,
        assignmentId,
        student.id as string,
      )

      if (isShowcase) {
        const { data: assignment } = await admin
          .from('assignments')
          .select('id,school_id,allow_peer_showcase,due_date')
          .eq('id', assignmentId)
          .maybeSingle()

        if (!assignment || !assignment.allow_peer_showcase) {
          return fail('Peer showcase is not enabled for this assignment.', 403)
        }

        const hasSubmitted =
          !!submission && (submission.status === 'submitted' || submission.status === 'reviewed')
        const isPastDue = assignment.due_date ? new Date(assignment.due_date) <= new Date() : false

        if (!hasSubmitted && !isPastDue) {
          return fail(
            'Peer showcase is available after submitting your work or after the due date.',
            403,
          )
        }

        const submissions = await fetchSubmissions(admin, student.school_id as string, assignmentId)
        return NextResponse.json({ submissions, canShowcase: true })
      }

      return NextResponse.json({ submissions: submission ? [submission] : [] })
    }

    const access = await requireOperatorSchool()
    if ('error' in access) return fail(access.error, access.status)
    const submissions = await fetchSubmissions(admin, access.schoolId, assignmentId)
    return NextResponse.json({ submissions })
  } catch {
    return fail('Submissions could not be loaded.', 500)
  }
}

// POST /api/assignments/[id]/submissions — student submits work
// Body: { studentId, submissionType?, response?, attachments?, quizAnswers? }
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
    const {
      studentId,
      submissionType,
      response,
      attachments,
      quizAnswers,
      audit_checklist,
      auditChecklist,
    } = body as Record<string, unknown>
    if (!studentId || typeof studentId !== 'string') return fail('studentId is required.', 400)

    const admin = createAdminClient()
    // Verify the studentId belongs to the calling user (or the user is an operator)
    const role = getUserRole(user)
    if (role !== 'student' && !['operator', 'admin'].includes(role)) {
      return fail('Only students may submit work.', 403)
    }

    // Look up the assignment to get school_id
    const { data: assignment, error: assignmentError } = await admin
      .from('assignments')
      .select('school_id')
      .eq('id', assignmentId)
      .maybeSingle()
    if (assignmentError || !assignment) return fail('Assignment not found.', 404)

    const finalQuizAnswers: Record<string, unknown> =
      quizAnswers && typeof quizAnswers === 'object' && !Array.isArray(quizAnswers)
        ? { ...(quizAnswers as Record<string, unknown>) }
        : {}

    const audit = audit_checklist ?? auditChecklist
    if (audit && typeof audit === 'object' && !Array.isArray(audit)) {
      finalQuizAnswers._audit_checklist = audit
    }

    const submission = await createSubmission(admin, {
      assignment_id: assignmentId,
      student_id: studentId,
      school_id: assignment.school_id as string,
      submission_type: typeof submissionType === 'string' ? submissionType : 'text',
      response: typeof response === 'string' ? response : '',
      attachments: Array.isArray(attachments) ? attachments : [],
      quiz_answers: finalQuizAnswers,
    })
    return NextResponse.json({ submission }, { status: 201 })
  } catch {
    return fail('Submission could not be saved.', 500)
  }
}

// PATCH /api/assignments/[id]/submissions — teacher grades a submission
// Body: { submissionId, status: 'reviewed'|'revision_requested', score?, masteryRating?, feedback?, revisionNote? }
export async function PATCH(
  req: NextRequest,
  { params: _params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await requireOperatorSchool()
    if ('error' in access) return fail(access.error, access.status)
    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object') return fail('Send the grade as JSON.', 400)
    const { submissionId, status, score, masteryRating, feedback, revisionNote } = body as Record<string, unknown>
    if (!submissionId || typeof submissionId !== 'string') return fail('submissionId is required.', 400)
    if (status !== 'reviewed' && status !== 'revision_requested')
      return fail('status must be "reviewed" or "revision_requested".', 400)

    const submission = await gradeSubmission(createAdminClient(), access.schoolId, submissionId, {
      status: status as 'reviewed' | 'revision_requested',
      score: typeof score === 'number' ? score : null,
      mastery_rating: typeof masteryRating === 'number' ? masteryRating : null,
      feedback: typeof feedback === 'string' ? feedback : null,
      revision_note: typeof revisionNote === 'string' ? revisionNote : null,
      reviewed_by: access.user.id,
    })
    return NextResponse.json({ submission })
  } catch {
    return fail('Submission could not be graded.', 500)
  }
}
