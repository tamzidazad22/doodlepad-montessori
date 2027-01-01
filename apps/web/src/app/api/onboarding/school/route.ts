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
    let { data: school, error: readError } = await db
      .from('schools')
      .select('id,module_visibility')
      .eq('operator_id', user.id)
      .maybeSingle()
    if (readError) throw readError

    // Fall back to school_operators membership
    if (!school) {
      const { data: membership, error: membershipError } = await db
        .from('school_operators')
        .select('school_id')
        .eq('user_id', user.id)
        .eq('status', 'active')
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle()
      if (membershipError) throw membershipError
      if (membership?.school_id) {
        const { data: memberSchool, error: schoolError } = await db
          .from('schools')
          .select('id,module_visibility')
          .eq('id', membership.school_id)
          .maybeSingle()
        if (schoolError) throw schoolError
        school = memberSchool
      }
    }

    if (!school) {
      return NextResponse.json(
        { error: 'Schools can only be provisioned by a Doodlepad administrator. Please contact support or your administrator.' },
        { status: 403 },
      )
    }

    const requestedModel: unknown = body.archetype
    const archetype = isSchoolArchetype(requestedModel)
      ? requestedModel
      : (school.module_visibility ? undefined : 'microschool')
    const rawVisibility = body.module_visibility ?? body.moduleVisibility
    const currentVisibility = normalizeModuleVisibility(school.module_visibility)
    const retainCurrentFeatures = archetype === detectArchetype(currentVisibility)
    const initialFlags = rawVisibility !== undefined
      ? normalizeModuleVisibility(rawVisibility)
      : retainCurrentFeatures
        ? currentVisibility
        : ARCHETYPE_PRESETS[archetype && archetype !== 'custom' ? archetype : 'microschool']
    const initialVisibility = archetype ? { ...initialFlags, school_model: archetype } : initialFlags
    delete initialVisibility.onboarding_completed_at
    // Environments are set by the platform admin; a model change here never clears them.
    if (!initialVisibility.environments && currentVisibility.environments) initialVisibility.environments = currentVisibility.environments

    const details = { name, ...(body.time_zone ? { time_zone: body.time_zone } : {}), ...(archetype ? { module_visibility: { ...initialVisibility, ...(normalizeModuleVisibility(school.module_visibility).onboarding_completed_at ? { onboarding_completed_at: normalizeModuleVisibility(school.module_visibility).onboarding_completed_at } : {}) } } : {}) }
    let query = db.from('schools').update(details).eq('id', school.id)
    if (archetype) {
      query = school.module_visibility === null || school.module_visibility === undefined
        ? query.is('module_visibility', null)
        : query.filter('module_visibility', 'eq', JSON.stringify(school.module_visibility))
    }
    const result = query.select('id,name')
    const { data, error } = await result.maybeSingle()
    if (!error && !data) {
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
