import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidTimeZone } from '@/lib/school-settings'
import { getUserRole } from '@/lib/auth/roles'
import {
  ARCHETYPE_PRESETS,
  normalizeModuleVisibility,
  isSchoolArchetype,
  detectArchetype,
} from '@/lib/modules'
export async function POST(req: NextRequest) {
  const auth = await createClient()
  const {
    data: { user },
  } = await auth.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in to set up your school.' }, { status: 401 })
  if (getUserRole(user) !== 'operator')
    return NextResponse.json({ error: 'Only school owners can set up a school.' }, { status: 403 })
  try {
    const body = await req.json()
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name || name.length > 120)
      return NextResponse.json(
        { error: 'Enter a school name of up to 120 characters.' },
        { status: 400 },
      )
    if (body.time_zone !== undefined && !isValidTimeZone(body.time_zone)) return NextResponse.json({ error: 'Choose a valid time zone.' }, { status: 400 })
    const db = createAdminClient()
    const { data: school, error: readError } = await db
      .from('schools')
      .select('id,module_visibility')
      .eq('operator_id', user.id)
      .maybeSingle()
    if (readError) throw readError
    const requestedModel: unknown = body.archetype
    const archetype = isSchoolArchetype(requestedModel) ? requestedModel : undefined
    const rawVisibility = body.module_visibility ?? body.moduleVisibility
    const currentVisibility = normalizeModuleVisibility(school?.module_visibility)
    const retainCurrentFeatures = school && archetype === detectArchetype(currentVisibility)
    const initialFlags = rawVisibility !== undefined
      ? normalizeModuleVisibility(rawVisibility)
      : retainCurrentFeatures
        ? currentVisibility
        : ARCHETYPE_PRESETS[archetype && archetype !== 'custom' ? archetype : 'microschool']
    const initialVisibility = archetype ? { ...initialFlags, school_model: archetype } : initialFlags
    delete initialVisibility.onboarding_completed_at

    const details = { name, ...(body.time_zone ? { time_zone: body.time_zone } : {}), ...(archetype ? { module_visibility: { ...initialVisibility, ...(normalizeModuleVisibility(school?.module_visibility).onboarding_completed_at ? { onboarding_completed_at: normalizeModuleVisibility(school?.module_visibility).onboarding_completed_at } : {}) } } : {}) }
    let query = school
      ? db.from('schools').update(details).eq('id', school.id).eq('operator_id', user.id)
      : db.from('schools').insert({
          ...details,
          operator_id: user.id,
          module_visibility: initialVisibility,
        })
    if (school && archetype) {
      query = school.module_visibility === null || school.module_visibility === undefined
        ? query.is('module_visibility', null)
        : query.filter('module_visibility', 'eq', JSON.stringify(school.module_visibility))
    }
    const result = query.select('id,name')
    const { data, error } = school ? await result.maybeSingle() : await result.single()
    if (school && !error && !data) {
      return NextResponse.json({ error: 'School settings changed. Refresh and save again.' }, { status: 409 })
    }
    if (error) throw error
    return NextResponse.json({ school: data })
  } catch {
    return NextResponse.json(
      { error: 'Your school could not be saved. Please try again.' },
      { status: 503 },
    )
  }
}
