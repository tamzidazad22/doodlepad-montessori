import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'
import { recordMatchesGrade } from '@/lib/learning'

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
    if (!student) return NextResponse.json({ attempts: [] })
    const { data, error } = await admin
      .from('quiz_attempts')
      .select('*, quizzes(title,kind,max_score)')
      .eq('student_id', student.id)
      .order('submitted_at', { ascending: false })
    return NextResponse.json({ attempts: error ? [] : data || [] })
  }

  if (role === 'operator' || role === 'teacher_guide') {
    const schoolId = await getSchoolIdForTeachingUser(user, role)
    if (!schoolId) return NextResponse.json({ attempts: [] })
    const { data, error } = await admin
      .from('quiz_attempts')
      .select('*, students(first_name,last_name,grade_level), quizzes(title,kind,max_score)')
      .eq('school_id', schoolId)
      .order('submitted_at', { ascending: false })
    return NextResponse.json({ attempts: error ? [] : data || [] })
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

  const { quizId, answers } = await req.json()
  if (!quizId || !answers || typeof answers !== 'object') {
    return NextResponse.json({ error: 'Quiz and answers are required' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: quiz } = await admin
    .from('quizzes')
    .select('id, school_id, grade_levels, status, max_score')
    .eq('id', quizId)
    .eq('school_id', student.school_id)
    .eq('status', 'published')
    .maybeSingle()

  if (!quiz) return NextResponse.json({ error: 'Quiz not found' }, { status: 404 })
  if (!recordMatchesGrade(quiz, student.grade_level)) return NextResponse.json({ error: 'Quiz is not assigned to this student' }, { status: 403 })

  const { data, error } = await admin
    .from('quiz_attempts')
    .upsert({
      quiz_id: quiz.id,
      student_id: student.id,
      school_id: student.school_id,
      answers,
      status: 'submitted',
      score: null,
      max_score: quiz.max_score || 100,
      feedback: null,
      submitted_at: new Date().toISOString(),
      reviewed_at: null,
      reviewed_by: null,
    }, { onConflict: 'quiz_id,student_id' })
    .select('*, quizzes(title,kind,max_score)')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ attempt: data })
}

export async function PATCH(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'teacher_guide') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const schoolId = await getSchoolIdForTeachingUser(user, role)
  if (!schoolId) return NextResponse.json({ error: 'No school linked to this account' }, { status: 404 })

  const { id, status, score, maxScore, feedback } = await req.json()
  if (!id || !['reviewed', 'returned'].includes(status)) {
    return NextResponse.json({ error: 'Invalid attempt update' }, { status: 400 })
  }

  const numericScore = score === '' || score === null || score === undefined ? null : Number(score)
  const numericMaxScore = maxScore === '' || maxScore === null || maxScore === undefined ? 100 : Number(maxScore)
  if ((numericScore !== null && Number.isNaN(numericScore)) || Number.isNaN(numericMaxScore)) {
    return NextResponse.json({ error: 'Scores must be valid numbers' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('quiz_attempts')
    .update({
      status,
      score: numericScore,
      max_score: numericMaxScore,
      feedback: typeof feedback === 'string' && feedback.trim() ? feedback.trim() : null,
      reviewed_at: new Date().toISOString(),
      reviewed_by: user.id,
    })
    .eq('id', id)
    .eq('school_id', schoolId)
    .select('*, quizzes(title,kind,max_score)')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })

  if (status === 'reviewed') {
    const { data: quiz } = await admin
      .from('quizzes')
      .select('id, title, kind, course_id, courses(subject)')
      .eq('id', data.quiz_id)
      .eq('school_id', schoolId)
      .single()

    const relatedCourses = quiz?.courses as { subject?: string } | { subject?: string }[] | null | undefined
    const subject = Array.isArray(relatedCourses) ? relatedCourses[0]?.subject : relatedCourses?.subject
    const { error: gradeError } = await admin
      .from('grades')
      .upsert({
        student_id: data.student_id,
        quiz_id: data.quiz_id,
        quiz_attempt_id: data.id,
        subject: subject || (quiz?.kind === 'exam' ? 'Exam' : 'Quiz'),
        score: numericScore,
        max_score: numericMaxScore,
        letter_grade: null,
        notes: `${quiz?.title || 'Quiz'}${data.feedback ? `: ${data.feedback}` : ''}`,
        graded_at: new Date().toISOString().slice(0, 10),
      }, { onConflict: 'quiz_attempt_id' })

    if (gradeError) return NextResponse.json({ error: gradeError.message }, { status: 400 })
  }

  return NextResponse.json({ attempt: data })
}
