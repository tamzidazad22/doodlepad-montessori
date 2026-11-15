import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import {
  ARCHETYPE_PRESETS,
  DEFAULT_MODULE_VISIBILITY,
  normalizeModuleVisibility,
  type SchoolArchetype,
} from '@/lib/modules'
export async function POST(req: NextRequest) {
  const auth = await createClient()
  const {
    data: { user },
  } = await auth.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in to set up your school.' }, { status: 401 })
  if (getUserRole(user) !== 'operator')
    return NextResponse.json({ error: 'Only operators can set up a school.' }, { status: 403 })
  try {
    const body = await req.json()
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name || name.length > 120)
      return NextResponse.json(
        { error: 'Enter a school name of up to 120 characters.' },
        { status: 400 },
      )
    const db = createAdminClient()
    const { data: school, error: readError } = await db
      .from('schools')
      .select('id')
      .eq('operator_id', user.id)
      .maybeSingle()
    if (readError) throw readError
    const archetype =
      typeof body.archetype === 'string' && body.archetype in ARCHETYPE_PRESETS
        ? (body.archetype as SchoolArchetype)
        : undefined

    const initialVisibility =
      body.module_visibility !== undefined || body.moduleVisibility !== undefined
        ? normalizeModuleVisibility(body.module_visibility ?? body.moduleVisibility)
        : ARCHETYPE_PRESETS[(archetype || 'microschool') as Exclude<SchoolArchetype, 'custom'>] || DEFAULT_MODULE_VISIBILITY

    const query = school
      ? db.from('schools').update({ name }).eq('id', school.id).eq('operator_id', user.id)
      : db.from('schools').insert({
          name,
          operator_id: user.id,
          module_visibility: initialVisibility,
        })
    const { data, error } = await query.select('id,name').single()
    if (error) throw error
    return NextResponse.json({ school: data })
  } catch {
    return NextResponse.json(
      { error: 'Your school could not be saved. Please try again.' },
      { status: 503 },
    )
  }
}
