import 'server-only'
import { cache } from 'react'
import type { User } from '@supabase/supabase-js'
import { loadSetup } from './onboarding-server'
import { normalizeModuleVisibility } from './modules'
import { getUserRole } from './auth/roles'
import { isPlatformAdmin } from './admin-access'
import type { SupportImpersonation } from './support-impersonation'

export const loadOperatorOnboarding = cache(async (operatorId: string) => {
  const state = await loadSetup(operatorId)
  const completed = Boolean(normalizeModuleVisibility(state.school?.module_visibility).onboarding_completed_at)
  // Established schools that completed the original roster-based checklist keep their portal access.
  return { ...state, portalReady: completed || state.progress.ready }
})

export async function canOpenSchoolPortal(user: User, support: SupportImpersonation | null) {
  if (getUserRole(user) !== 'operator') return true
  if (support && support.adminId === user.id && user.email_confirmed_at && isPlatformAdmin(user)) return true
  return (await loadOperatorOnboarding(user.id)).portalReady
}
