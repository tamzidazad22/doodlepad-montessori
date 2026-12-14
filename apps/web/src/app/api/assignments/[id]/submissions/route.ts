import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool, requireTeacherOrOperatorSchool } from '@/lib/auth/operator'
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
      const { data: account, error: accountError } = await admin
        .from('student_accounts')
        .select('student_id,school_id')
        .eq('user_id', user.id)
        .maybeSingle()
      if (accountError || !account) return fail('Student record not found.', 403)
      const student = { id: account.student_id as string, school_id: account.school_id as string }

      const isShowcase = _req.nextUrl.searchParams.get('showcase') === 'true'
      const submission = await fetchStudentSubmission(
        admin,
        student.school_id,
        assignmentId,
        student.id,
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

    const access = await requireTeacherOrOperatorSchool()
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
    const role = getUserRole(user)
    if (role !== 'student' && !['operator', 'admin'].includes(role)) {
      return fail('Only students may submit work.', 403)
    }

    let resolvedStudentId: string
    let resolvedSchoolId: string

    if (role === 'student') {
      const { data: account, error: accountError } = await admin
        .from('student_accounts')
        .select('student_id,school_id')
        .eq('user_id', user.id)
        .maybeSingle()
      if (accountError || !account) return fail('Student record not found.', 403)
      const student = { id: account.student_id as string, school_id: account.school_id as string }
      if (studentId !== student.id) return fail('You can only submit your own work.', 403)
      resolvedStudentId = student.id
      resolvedSchoolId = student.school_id
    } else {
      const access = await requireTeacherOrOperatorSchool()
      if ('error' in access) return fail(access.error, access.status)
      const { data: student, error: studentError } = await admin
        .from('students')
        .select('id,school_id')
        .eq('id', studentId)
        .eq('school_id', access.schoolId)
        .maybeSingle()
      if (studentError || !student) return fail('Student not found.', 404)
      resolvedStudentId = student.id as string
      resolvedSchoolId = access.schoolId
    }

    const { data: assignment, error: assignmentError } = await admin
      .from('assignments')
      .select('school_id,class_id,status')
      .eq('id', assignmentId)
      .eq('school_id', resolvedSchoolId)
      .maybeSingle()
    if (assignmentError || !assignment) return fail('Assignment not found.', 404)

    if (role === 'student') {
      if (assignment.status !== 'published') return fail('This assignment is not open.', 403)
      if (assignment.class_id) {
        const { data: schoolClass } = await admin
          .from('school_classes')
          .select('id')
          .eq('id', assignment.class_id)
          .eq('school_id', resolvedSchoolId)
          .contains('student_ids', [resolvedStudentId])
          .maybeSingle()
        if (!schoolClass) return fail('This assignment is not available to you.', 403)
      }
    }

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
      student_id: resolvedStudentId,
      school_id: resolvedSchoolId,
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
// Body: { submissionId?, studentId?, status: 'reviewed'|'revision_requested', score?, masteryRating?, feedback?, revisionNote? }
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await requireTeacherOrOperatorSchool()
    if ('error' in access) return fail(access.error, access.status)
    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object') return fail('Send the grade as JSON.', 400)
    const { submissionId, studentId, status, score, masteryRating, feedback, revisionNote } = body as Record<string, unknown>
    if (status !== 'reviewed' && status !== 'revision_requested')
      return fail('status must be "reviewed" or "revision_requested".', 400)

    const admin = createAdminClient()
    let targetSubmissionId = typeof submissionId === 'string' ? submissionId : null

    if (!targetSubmissionId && typeof studentId === 'string') {
      const { id: assignmentId } = await params
      const { data: existingSub } = await admin
        .from('assignment_submissions')
        .select('id')
        .eq('school_id', access.schoolId)
        .eq('assignment_id', assignmentId)
        .eq('student_id', studentId)
        .maybeSingle()

      if (existingSub?.id) {
        targetSubmissionId = existingSub.id
      } else {
        const { data: newSub, error: newSubError } = await admin
          .from('assignment_submissions')
          .insert({
            assignment_id: assignmentId,
            student_id: studentId,
            school_id: access.schoolId,
            submission_type: 'real_time_collab',
            response: '',
            attachments: [],
            quiz_answers: {},
            status: 'submitted',
          })
          .select('id')
          .single()
        if (newSubError) throw newSubError
        targetSubmissionId = newSub.id
      }
    }

    if (!targetSubmissionId) return fail('submissionId or studentId is required.', 400)

    const submission = await gradeSubmission(admin, access.schoolId, targetSubmissionId, {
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
