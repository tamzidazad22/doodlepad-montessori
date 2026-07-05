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
  if (role !== 'operator' && role !== 'teacher_guide') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const schoolId = await getSchoolIdForTeachingUser(user, role)
  if (!schoolId) return NextResponse.json({ lessonPlans: [] })

  const admin = createAdminClient()
  const { data, error } = await admin.from('lesson_plans').select('*').eq('school_id', schoolId).order('created_at', { ascending: false })
  if (error) return NextResponse.json({ lessonPlans: [] })
  return NextResponse.json({ lessonPlans: data || [] })
}

export async function DELETE(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'teacher_guide') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const schoolId = await getSchoolIdForTeachingUser(user, role)
  if (!schoolId) return NextResponse.json({ error: 'No school linked to this account' }, { status: 404 })

  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const admin = createAdminClient()
  const { error } = await admin.from('lesson_plans').delete().eq('id', id).eq('school_id', schoolId)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ success: true })
}
