import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'
import { getCoursesForSchool } from '@/lib/learning'

function cleanCoursePayload(body: Record<string, unknown>, userId: string, schoolId: string) {
  return {
    school_id: schoolId,
    title: typeof body.title === 'string' ? body.title.trim() : '',
    subject: typeof body.subject === 'string' ? body.subject.trim() : '',
    description: typeof body.description === 'string' && body.description.trim() ? body.description.trim() : null,
    grade_levels: Array.isArray(body.grade_levels) ? body.grade_levels.filter((grade) => typeof grade === 'string') : [],
    instructor: typeof body.instructor === 'string' && body.instructor.trim() ? body.instructor.trim() : null,
    status: body.status === 'draft' || body.status === 'archived' ? body.status : 'active',
    created_by: userId,
    updated_at: new Date().toISOString(),
  }
}

async function getCourseContext() {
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
  const context = await getCourseContext()
  if (context.error) return context.error
  const courses = await getCoursesForSchool(context.schoolId)
  return NextResponse.json({ courses })
}

export async function POST(req: NextRequest) {
  const context = await getCourseContext()
  if (context.error) return context.error

  const body = await req.json()
  const payload = cleanCoursePayload(body, context.user!.id, context.schoolId!)
  if (!payload.title || !payload.subject) {
    return NextResponse.json({ error: 'Title and subject are required' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data, error } = await admin.from('courses').insert(payload).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ course: data })
}

export async function DELETE(req: NextRequest) {
  const context = await getCourseContext()
  if (context.error) return context.error

  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const admin = createAdminClient()
  const { error } = await admin.from('courses').delete().eq('id', id).eq('school_id', context.schoolId!)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ success: true })
}
