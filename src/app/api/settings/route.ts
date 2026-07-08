import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { normalizeModuleVisibility } from '@/lib/modules'

function cleanSchoolPayload(body: Record<string, unknown>) {
  return {
    name: typeof body.name === 'string' ? body.name.trim() : '',
    philosophy: typeof body.philosophy === 'string' && body.philosophy.trim() ? body.philosophy.trim() : 'classical',
    grade_levels: Array.isArray(body.grade_levels) ? body.grade_levels.filter((grade) => typeof grade === 'string') : [],
    module_visibility: normalizeModuleVisibility(body.module_visibility),
  }
}

export async function PUT(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (getUserRole(user) !== 'operator') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await req.json()
  const payload = cleanSchoolPayload(body)
  if (!payload.name) return NextResponse.json({ error: 'School name is required' }, { status: 400 })

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('schools')
    .update(payload)
    .eq('operator_id', user.id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ school: data })
}
