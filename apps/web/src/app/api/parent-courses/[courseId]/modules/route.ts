import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'

type Params = { params: Promise<{ courseId: string }> }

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

async function verifyCourseOwnership(admin: ReturnType<typeof createAdminClient>, courseId: string, schoolId: string) {
  const { data } = await admin
    .from('parent_courses')
    .select('id')
    .eq('id', courseId)
    .eq('school_id', schoolId)
    .maybeSingle()
  return Boolean(data)
}

export async function GET(_req: NextRequest, { params }: Params) {
  const { courseId } = await params
  const ctx = await getOperatorSchool()
  if ('error' in ctx) return ctx.error
  const admin = createAdminClient()
  const owns = await verifyCourseOwnership(admin, courseId, ctx.schoolId)
  if (!owns) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })
  const { data, error } = await admin
    .from('parent_modules')
    .select('*')
    .eq('course_id', courseId)
    .order('sort_order', { ascending: true })
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ modules: data || [] })
}

export async function POST(req: NextRequest, { params }: Params) {
  const { courseId } = await params
  const ctx = await getOperatorSchool()
  if ('error' in ctx) return ctx.error
  const admin = createAdminClient()
  const owns = await verifyCourseOwnership(admin, courseId, ctx.schoolId)
  if (!owns) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })
  const body = await req.json()
  const title = String(body.title || '').trim()
  if (!title) return NextResponse.json({ error: 'Title is required.' }, { status: 400 })
  const { data, error } = await admin
    .from('parent_modules')
    .insert({
      course_id: courseId,
      school_id: ctx.schoolId,
      title,
      description: String(body.description || '').trim() || null,
      sort_order: typeof body.sort_order === 'number' ? body.sort_order : 0,
    })
    .select()
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ module: data })
}

export async function DELETE(req: NextRequest, { params }: Params) {
  const { courseId } = await params
  const ctx = await getOperatorSchool()
  if ('error' in ctx) return ctx.error
  const admin = createAdminClient()
  const owns = await verifyCourseOwnership(admin, courseId, ctx.schoolId)
  if (!owns) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })
  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id.' }, { status: 400 })
  const { error } = await admin
    .from('parent_modules')
    .delete()
    .eq('id', id)
    .eq('course_id', courseId)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ success: true })
}
