import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { getSchoolIdsForUser } from '@/lib/school-context'

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const role = getUserRole(user)
  if (role !== 'parent') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  if (!user.email) return NextResponse.json({ error: 'No email on account.' }, { status: 400 })
  const schoolIds = await getSchoolIdsForUser(user, role)
  if (!schoolIds.length) return NextResponse.json({ progress: [] })
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('parent_progress')
    .select('*')
    .eq('parent_email', user.email)
    .in('school_id', schoolIds)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ progress: data || [] })
}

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
  const moduleId = String(body.moduleId || '').trim()
  if (!moduleId) return NextResponse.json({ error: 'moduleId is required.' }, { status: 400 })

  const schoolIds = await getSchoolIdsForUser(user, role)
  if (!schoolIds.length) return NextResponse.json({ error: 'School not linked.' }, { status: 400 })

  const admin = createAdminClient()
  const { data: mod } = await admin
    .from('parent_modules')
    .select('id, school_id')
    .eq('id', moduleId)
    .in('school_id', schoolIds)
    .maybeSingle()
  if (!mod) return NextResponse.json({ error: 'Module not found.' }, { status: 404 })

  const { error } = await admin
    .from('parent_progress')
    .upsert(
      {
        parent_email: user.email,
        module_id: moduleId,
        school_id: mod.school_id,
        completed_at: new Date().toISOString(),
      },
      { onConflict: 'parent_email,module_id' },
    )
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ ok: true })
}
