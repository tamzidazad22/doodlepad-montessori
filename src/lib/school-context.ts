import { cache } from 'react'
import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import type { UserRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'
import { normalizeModuleVisibility } from '@/lib/modules'
import { getSupportImpersonation } from '@/lib/support-impersonation'

// Cached per request and keyed by user id + role, so the layout and the page don't each
// re-run the same school lookups. Keying by id (not the user object) means the dedupe works
// even when callers obtain the user separately. Behaviour is otherwise unchanged.
const schoolIdsForUserId = cache(async (userId: string, role: UserRole) => {
  const admin = createAdminClient()

  if (role === 'operator') {
    const impersonation = await getSupportImpersonation().catch(() => null)
    if (impersonation?.schoolId) {
      return [impersonation.schoolId]
    }
    const schoolId = await getSchoolIdForTeachingUser({ id: userId } as User, role)
    return schoolId ? [schoolId] : []
  }

  if (role === 'teacher_guide') {
    const schoolId = await getSchoolIdForTeachingUser({ id: userId } as User, role)
    return schoolId ? [schoolId] : []
  }

  if (role === 'student') {
    const { data } = await admin
      .from('student_accounts')
      .select('school_id')
      .eq('user_id', userId)
    return Array.from(new Set((data || []).map((row) => row.school_id).filter(Boolean)))
  }

  const { data } = await admin
    .from('families')
    .select('school_id')
    .eq('user_id', userId)
    .eq('status', 'active')
  return Array.from(new Set((data || []).map((row) => row.school_id).filter(Boolean)))
})

export async function getSchoolIdsForUser(user: User | null, role: UserRole) {
  if (!user) return []
  return schoolIdsForUserId(user.id, role)
}

export async function getPrimarySchoolIdForUser(user: User | null, role: UserRole) {
  const schoolIds = await getSchoolIdsForUser(user, role)
  return schoolIds[0] || null
}

const primaryContextForUserId = cache(async (userId: string, role: UserRole) => {
  const admin = createAdminClient()

  if (role === 'operator') {
    const impersonation = await getSupportImpersonation().catch(() => null)
    if (impersonation?.schoolId) {
      const { data: school } = await admin
        .from('schools')
        .select('id, module_visibility')
        .eq('id', impersonation.schoolId)
        .maybeSingle()

      if (school) {
        return {
          schoolId: school.id,
          moduleVisibility: normalizeModuleVisibility(school.module_visibility),
        }
      }
    }

    const { data: school } = await admin
      .from('schools')
      .select('id, module_visibility')
      .eq('operator_id', userId)
      .maybeSingle()

    return {
      schoolId: school?.id || null,
      moduleVisibility: normalizeModuleVisibility(school?.module_visibility),
    }
  }

  if (role === 'teacher_guide') {
    const schoolId = await getSchoolIdForTeachingUser({ id: userId } as User, role)
    if (!schoolId) return { schoolId: null, moduleVisibility: normalizeModuleVisibility(null) }

    const { data: school } = await admin
      .from('schools')
      .select('module_visibility')
      .eq('id', schoolId)
      .maybeSingle()

    return {
      schoolId,
      moduleVisibility: normalizeModuleVisibility(school?.module_visibility),
    }
  }

  const schoolId = (await schoolIdsForUserId(userId, role))[0] || null
  if (!schoolId) return { schoolId: null, moduleVisibility: normalizeModuleVisibility(null) }

  const { data: school } = await admin
    .from('schools')
    .select('module_visibility')
    .eq('id', schoolId)
    .maybeSingle()

  return { schoolId, moduleVisibility: normalizeModuleVisibility(school?.module_visibility) }
})

export async function getPrimarySchoolContextForUser(user: User | null, role: UserRole) {
  if (!user) return { schoolId: null, moduleVisibility: normalizeModuleVisibility(null) }
  return primaryContextForUserId(user.id, role)
}
