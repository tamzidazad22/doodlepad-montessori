import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { loadOperatorOnboarding } from '@/lib/operator-onboarding'
import { normalizeModuleVisibility, isSchoolArchetype } from '@/lib/modules'
import { isValidTimeZone } from '@/lib/school-settings'
export async function POST() {
  const auth = await createClient()
  const { data: { user } } = await auth.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in to finish setup.' }, { status: 401 })
  if (getUserRole(user) !== 'operator') return NextResponse.json({ error: 'Only operators can finish setup.' }, { status: 403 })
  try {
    const state = await loadOperatorOnboarding(user.id)
    const visibility = normalizeModuleVisibility(state.school?.module_visibility)
    if (!state.school || !state.guidedProgress.ready || !isSchoolArchetype(visibility.school_model) || !isValidTimeZone(state.school.time_zone)) {
      return NextResponse.json({ error: 'Complete school details, staff and class setup first.' }, { status: 400 })
    }
    const db = createAdminClient()
    let update = db.from('schools').update({ module_visibility: { ...visibility, onboarding_completed_at: new Date().toISOString() } })
      .eq('id', state.school.id).eq('operator_id', user.id)
    update = state.school.module_visibility === null
      ? update.is('module_visibility', null)
      : update.filter('module_visibility', 'eq', JSON.stringify(state.school.module_visibility))
    const { data, error } = await update.select('id').maybeSingle()
    if (error) throw new Error('Setup could not be completed.')
    if (!data) return NextResponse.json({ error: 'School settings changed. Refresh setup and finish again.' }, { status: 409 })
    return NextResponse.json({ ok: true })
  } catch { return NextResponse.json({ error: 'Setup could not be completed. Try again.' }, { status: 503 }) }
}
