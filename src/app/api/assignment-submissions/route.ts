import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'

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

    return NextResponse.json({ submissions: error ? [] : data || [] })
  }

  if (role === 'operator' || role === 'teacher_guide') {
    const schoolId = await getSchoolIdForTeachingUser(user, role)
    if (!schoolId) return NextResponse.json({ submissions: [] })

    const { data, error } = await admin
      .from('assignment_submissions')
      .select('*, students(first_name,last_name,grade_level), assignments(title,subject,due_date)')
      .eq('school_id', schoolId)
      .order('submitted_at', { ascending: false })

    return NextResponse.json({ submissions: error ? [] : data || [] })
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

  const { id, status, feedback } = await req.json()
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
  return NextResponse.json({ submission: data })
}
