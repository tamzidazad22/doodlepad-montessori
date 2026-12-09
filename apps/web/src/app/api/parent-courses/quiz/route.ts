import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { getSchoolIdsForUser } from '@/lib/school-context'
import { scoreQuizAttempt } from '@/lib/parent-courses'
import type { ParentQuizQuestion } from '@/lib/parent-courses'

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const role = getUserRole(user)
  if (role !== 'parent') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  if (!user.email) return NextResponse.json({ error: 'No email on account.' }, { status: 400 })

  const body = await req.json()
  const materialId = String(body.materialId || '').trim()
  if (!materialId) return NextResponse.json({ error: 'materialId is required.' }, { status: 400 })
  if (!Array.isArray(body.answers)) return NextResponse.json({ error: 'answers must be an array.' }, { status: 400 })

  const schoolIds = await getSchoolIdsForUser(user, role)
  if (!schoolIds.length) return NextResponse.json({ error: 'School not linked.' }, { status: 400 })

  const admin = createAdminClient()

  const { data: material } = await admin
    .from('parent_materials')
    .select('id, school_id, type')
    .eq('id', materialId)
    .in('school_id', schoolIds)
    .maybeSingle()
  if (!material) return NextResponse.json({ error: 'Quiz not found.' }, { status: 404 })
  if (material.type !== 'quiz') return NextResponse.json({ error: 'Material is not a quiz.' }, { status: 400 })

  const { data: questionRows, error: qErr } = await admin
    .from('parent_quiz_questions')
    .select('*')
    .eq('material_id', materialId)
    .order('sort_order', { ascending: true })
  if (qErr) return NextResponse.json({ error: qErr.message }, { status: 400 })

  const questions = (questionRows || []) as ParentQuizQuestion[]
  const answers: number[] = body.answers.map(Number)
  const { score, total, passed } = scoreQuizAttempt(questions, answers)

  const { error: insertErr } = await admin.from('quiz_attempts').insert({
    material_id: materialId,
    parent_email: user.email,
    answers,
    score,
    total,
    passed,
    attempted_at: new Date().toISOString(),
  })
  if (insertErr) return NextResponse.json({ error: insertErr.message }, { status: 400 })

  return NextResponse.json({
    score,
    total,
    passed,
    correct_indices: questions.map((q) => q.correct_index),
  })
}
