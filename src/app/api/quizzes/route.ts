import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'
import { getQuizzesForSchool } from '@/lib/learning'

function cleanQuizPayload(body: Record<string, unknown>, userId: string, schoolId: string) {
  const maxScore = body.max_score === '' || body.max_score === null || body.max_score === undefined ? 100 : Number(body.max_score)
  return {
    school_id: schoolId,
    course_id: typeof body.course_id === 'string' && body.course_id ? body.course_id : null,
    title: typeof body.title === 'string' ? body.title.trim() : '',
    kind: body.kind === 'exam' ? 'exam' : 'quiz',
    description: typeof body.description === 'string' && body.description.trim() ? body.description.trim() : null,
    instructions: typeof body.instructions === 'string' && body.instructions.trim() ? body.instructions.trim() : null,
    questions: Array.isArray(body.questions) ? body.questions.filter((question) => typeof question === 'string' && question.trim()).map((question) => question.trim()) : [],
    grade_levels: Array.isArray(body.grade_levels) ? body.grade_levels.filter((grade) => typeof grade === 'string') : [],
    due_date: typeof body.due_date === 'string' && body.due_date ? body.due_date : null,
    max_score: Number.isNaN(maxScore) ? 100 : maxScore,
    status: body.status === 'draft' || body.status === 'archived' ? body.status : 'published',
    created_by: userId,
    updated_at: new Date().toISOString(),
  }
}

async function getQuizContext() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }

  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'teacher_guide') {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }

  const schoolId = await getSchoolIdForTeachingUser(user, role)
  if (!schoolId) return { error: NextResponse.json({ error: 'No school linked to this account' }, { status: 404 }) }
  return { user, schoolId }
}

export async function GET() {
  const context = await getQuizContext()
  if (context.error) return context.error
  const quizzes = await getQuizzesForSchool(context.schoolId)
  return NextResponse.json({ quizzes })
}

export async function POST(req: NextRequest) {
  const context = await getQuizContext()
  if (context.error) return context.error

  const body = await req.json()
  const payload = cleanQuizPayload(body, context.user!.id, context.schoolId!)
  if (!payload.title) return NextResponse.json({ error: 'Title is required' }, { status: 400 })

  const admin = createAdminClient()
  if (payload.course_id) {
    const { data: course } = await admin
      .from('courses')
      .select('id')
      .eq('id', payload.course_id)
      .eq('school_id', context.schoolId!)
      .maybeSingle()
    if (!course) return NextResponse.json({ error: 'Course not found' }, { status: 404 })
  }

  const { data, error } = await admin.from('quizzes').insert(payload).select('*, courses(title, subject)').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ quiz: data })
}

export async function DELETE(req: NextRequest) {
  const context = await getQuizContext()
  if (context.error) return context.error

  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const admin = createAdminClient()
  const { error } = await admin.from('quizzes').delete().eq('id', id).eq('school_id', context.schoolId!)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ success: true })
}
