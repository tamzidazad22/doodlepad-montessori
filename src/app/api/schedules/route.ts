import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  const schoolId = await getSchoolIdForTeachingUser(user, role)
  if (!schoolId) return NextResponse.json({ schedules: [] })

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('schedules')
    .select('*, courses(id, title, subject)')
    .eq('school_id', schoolId)
    .order('day_of_week')
    .order('start_time')

  return NextResponse.json({ schedules: error ? [] : data || [] })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'teacher_guide') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const schoolId = await getSchoolIdForTeachingUser(user, role)
  if (!schoolId) return NextResponse.json({ error: 'No school found' }, { status: 404 })

  const body = await req.json()
  const payload = {
    school_id: schoolId,
    title: typeof body.title === 'string' ? body.title.trim() : '',
    subject: typeof body.subject === 'string' ? body.subject.trim() : '',
    day_of_week: typeof body.day_of_week === 'number' ? body.day_of_week : 1,
    start_time: body.start_time || '09:00',
    end_time: body.end_time || '10:00',
    location: typeof body.location === 'string' && body.location.trim() ? body.location.trim() : null,
    instructor: typeof body.instructor === 'string' && body.instructor.trim() ? body.instructor.trim() : null,
    color: body.color || '#10B981',
    course_id: typeof body.course_id === 'string' && body.course_id ? body.course_id : null,
    grade_level: typeof body.grade_level === 'string' && body.grade_level ? body.grade_level : null,
  }

  if (!payload.title) {
    return NextResponse.json({ error: 'Title is required' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('schedules')
    .insert(payload)
    .select('*, courses(id, title, subject)')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ schedule: data })
}

export async function DELETE(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'teacher_guide') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const schoolId = await getSchoolIdForTeachingUser(user, role)
  if (!schoolId) return NextResponse.json({ error: 'No school found' }, { status: 404 })

  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const admin = createAdminClient()
  const { error } = await admin.from('schedules').delete().eq('id', id).eq('school_id', schoolId)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ success: true })
}
