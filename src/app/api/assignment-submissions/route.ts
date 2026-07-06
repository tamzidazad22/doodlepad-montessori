import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'

async function attachGradesToSubmissions(admin: ReturnType<typeof createAdminClient>, submissions: Record<string, unknown>[]) {
  const submissionIds = submissions.map((submission) => String(submission.id)).filter(Boolean)
  if (submissionIds.length === 0) return submissions

  const { data: grades } = await admin
    .from('grades')
    .select('id, student_id, assignment_id, assignment_submission_id, subject, score, max_score, letter_grade, notes, graded_at')
    .in('assignment_submission_id', submissionIds)

  const gradesBySubmission = new Map((grades || []).map((grade) => [grade.assignment_submission_id, grade]))
  return submissions.map((submission) => ({
    ...submission,
    grade: gradesBySubmission.get(String(submission.id)) || null,
  }))
}

async function getStudentForUserEmail(email?: string | null) {
  if (!email) return null
  const admin = createAdminClient()
  const normalizedEmail = email.trim().toLowerCase()

  const { data } = await admin
    .from('students')
    .select('id, school_id, grade_level, student_email, parent_email')
    .or(`student_email.ilike.${normalizedEmail},parent_email.ilike.${normalizedEmail}`)
    .eq('status', 'active')
    .limit(10)

  return (data || []).find((student) => student.student_email?.toLowerCase() === normalizedEmail) || data?.[0] || null
}

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  const admin = createAdminClient()

  if (role === 'student') {
    const student = await getStudentForUserEmail(user.email)
    if (!student) return NextResponse.json({ submissions: [] })

    const { data, error } = await admin
      .from('assignment_submissions')
      .select('*')
      .eq('student_id', student.id)
      .order('submitted_at', { ascending: false })

    return NextResponse.json({ submissions: error ? [] : await attachGradesToSubmissions(admin, data || []) })
  }

  if (role === 'operator' || role === 'teacher_guide') {
    const schoolId = await getSchoolIdForTeachingUser(user, role)
    if (!schoolId) return NextResponse.json({ submissions: [] })

    const { data, error } = await admin
      .from('assignment_submissions')
      .select('*, students(first_name,last_name,grade_level), assignments(title,subject,due_date)')
      .eq('school_id', schoolId)
      .order('submitted_at', { ascending: false })

    return NextResponse.json({ submissions: error ? [] : await attachGradesToSubmissions(admin, data || []) })
  }

  return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (getUserRole(user) !== 'student') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const student = await getStudentForUserEmail(user.email)
  if (!student) return NextResponse.json({ error: 'Student record not connected' }, { status: 404 })

  const { assignmentId, response } = await req.json()
  const cleanResponse = typeof response === 'string' ? response.trim() : ''
  if (!assignmentId || !cleanResponse) return NextResponse.json({ error: 'Assignment and response are required' }, { status: 400 })

  const admin = createAdminClient()
  const { data: assignment } = await admin
    .from('assignments')
    .select('id, school_id, grade_levels, status')
    .eq('id', assignmentId)
    .eq('school_id', student.school_id)
    .eq('status', 'published')
    .maybeSingle()

  if (!assignment) return NextResponse.json({ error: 'Assignment not found' }, { status: 404 })
  if (assignment.grade_levels?.length && student.grade_level && !assignment.grade_levels.includes(student.grade_level)) {
    return NextResponse.json({ error: 'Assignment is not assigned to this student' }, { status: 403 })
  }

  const { data, error } = await admin
    .from('assignment_submissions')
    .upsert({
      assignment_id: assignment.id,
      student_id: student.id,
      school_id: student.school_id,
      response: cleanResponse,
      status: 'submitted',
      feedback: null,
      reviewed_at: null,
      reviewed_by: null,
      submitted_at: new Date().toISOString(),
    }, { onConflict: 'assignment_id,student_id' })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ submission: data })
}

export async function PATCH(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'teacher_guide') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const schoolId = await getSchoolIdForTeachingUser(user, role)
  if (!schoolId) return NextResponse.json({ error: 'No school linked to this account' }, { status: 404 })

  const { id, status, feedback, publishGrade, score, maxScore, letterGrade } = await req.json()
  if (!id || !['reviewed', 'returned'].includes(status)) {
    return NextResponse.json({ error: 'Invalid review update' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('assignment_submissions')
    .update({
      status,
      feedback: typeof feedback === 'string' && feedback.trim() ? feedback.trim() : null,
      reviewed_at: new Date().toISOString(),
      reviewed_by: user.id,
    })
    .eq('id', id)
    .eq('school_id', schoolId)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })

  let grade = null
  if (publishGrade) {
    const numericScore = score === '' || score === null || score === undefined ? null : Number(score)
    const numericMaxScore = maxScore === '' || maxScore === null || maxScore === undefined ? 100 : Number(maxScore)
    const cleanLetterGrade = typeof letterGrade === 'string' && letterGrade.trim() ? letterGrade.trim() : null
    const cleanFeedback = typeof feedback === 'string' && feedback.trim() ? feedback.trim() : null

    if ((numericScore !== null && Number.isNaN(numericScore)) || Number.isNaN(numericMaxScore)) {
      return NextResponse.json({ error: 'Grade scores must be valid numbers' }, { status: 400 })
    }

    const { data: assignment } = await admin
      .from('assignments')
      .select('id, title, subject')
      .eq('id', data.assignment_id)
      .eq('school_id', schoolId)
      .single()

    if (!assignment) return NextResponse.json({ error: 'Assignment not found for grading' }, { status: 404 })

    const notes = cleanFeedback ? `${assignment.title}: ${cleanFeedback}` : assignment.title
    const gradePayload = {
      student_id: data.student_id,
      assignment_id: assignment.id,
      assignment_submission_id: data.id,
      subject: assignment.subject,
      score: numericScore,
      max_score: numericMaxScore,
      letter_grade: cleanLetterGrade,
      notes,
      graded_at: new Date().toISOString().slice(0, 10),
    }

    const { data: gradeData, error: gradeError } = await admin
      .from('grades')
      .upsert(gradePayload, { onConflict: 'assignment_submission_id' })
      .select()
      .single()

    if (gradeError) return NextResponse.json({ error: gradeError.message }, { status: 400 })
    grade = gradeData
  }

  return NextResponse.json({ submission: { ...data, grade } })
}
