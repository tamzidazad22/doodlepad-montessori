import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { getAssignmentsForSchool, getSchoolIdForAssignmentUser } from '@/lib/assignments'

function cleanAssignmentPayload(body: Record<string, unknown>, userId: string, schoolId: string) {
  return {
    school_id: schoolId,
    title: typeof body.title === 'string' ? body.title.trim() : '',
    subject: typeof body.subject === 'string' ? body.subject.trim() : '',
    instructions: typeof body.instructions === 'string' ? body.instructions.trim() : '',
    grade_levels: Array.isArray(body.grade_levels) ? body.grade_levels.filter((grade) => typeof grade === 'string') : [],
    due_date: typeof body.due_date === 'string' && body.due_date ? body.due_date : null,
    status: body.status === 'draft' || body.status === 'archived' ? body.status : 'published',
    created_by: userId,
  }
}

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'teacher_guide') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const schoolId = await getSchoolIdForAssignmentUser(user, role)
  const assignments = await getAssignmentsForSchool(schoolId)
  return NextResponse.json({ assignments })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'teacher_guide') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const schoolId = await getSchoolIdForAssignmentUser(user, role)
  if (!schoolId) return NextResponse.json({ error: 'No school linked to this account' }, { status: 404 })

  const body = await req.json()
  const payload = cleanAssignmentPayload(body, user.id, schoolId)
  if (!payload.title || !payload.subject || !payload.instructions) {
    return NextResponse.json({ error: 'Title, subject, and instructions are required' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data, error } = await admin.from('assignments').insert(payload).select().single()

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ assignment: data })
}

export async function DELETE(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'teacher_guide') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const schoolId = await getSchoolIdForAssignmentUser(user, role)
  if (!schoolId) return NextResponse.json({ error: 'No school linked to this account' }, { status: 404 })

  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const admin = createAdminClient()
  const { error } = await admin.from('assignments').delete().eq('id', id).eq('school_id', schoolId)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ success: true })
}
