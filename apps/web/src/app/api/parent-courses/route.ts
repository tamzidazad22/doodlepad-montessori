import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'

async function getOperatorSchool() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const role = getUserRole(user)
  if (role !== 'operator') return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  const schoolId = await getPrimarySchoolIdForUser(user, role)
  if (!schoolId) return { error: NextResponse.json({ error: 'School not linked' }, { status: 400 }) }
  return { user, schoolId }
}

export async function GET() {
  const ctx = await getOperatorSchool()
  if ('error' in ctx) return ctx.error
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('parent_courses')
    .select('*')
    .eq('school_id', ctx.schoolId)
    .order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ courses: data || [] })
}

export async function POST(req: NextRequest) {
  const ctx = await getOperatorSchool()
  if ('error' in ctx) return ctx.error
  const body = await req.json()
  const title = String(body.title || '').trim()
  if (!title) return NextResponse.json({ error: 'Title is required.' }, { status: 400 })
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('parent_courses')
    .insert({
      school_id: ctx.schoolId,
      title,
      description: String(body.description || '').trim() || null,
      montessori_topics: Array.isArray(body.montessori_topics) ? body.montessori_topics : [],
      status: body.status === 'draft' ? 'draft' : 'published',
      created_by: ctx.user.id,
    })
    .select()
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ course: data })
}

export async function DELETE(req: NextRequest) {
  const ctx = await getOperatorSchool()
  if ('error' in ctx) return ctx.error
  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id.' }, { status: 400 })
  const admin = createAdminClient()
  const { error } = await admin
    .from('parent_courses')
    .delete()
    .eq('id', id)
    .eq('school_id', ctx.schoolId)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ success: true })
}
