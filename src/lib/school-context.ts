import { cache } from 'react'
import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import type { UserRole } from '@/lib/auth/roles'
import { isOperatorRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'
import { normalizeModuleVisibility } from '@/lib/modules'
import { isMissingColumn } from '@/lib/admission-access'
import { schoolLogoUrl } from '@/lib/school-settings'
import { getSupportImpersonation } from '@/lib/support-impersonation'

// Cached per request and keyed by user id + role, so the layout and the page don't each
// re-run the same school lookups. Keying by id (not the user object) means the dedupe works
// even when callers obtain the user separately. Behaviour is otherwise unchanged.
const schoolIdsForUserId = cache(async (userId: string, role: UserRole) => {
  const admin = createAdminClient()

  if (isOperatorRole(role)) {
    const impersonation = await getSupportImpersonation().catch(() => null)
    if (impersonation?.schoolId) {
      return [impersonation.schoolId]
    }
    const [ownedSchools, memberships] = await Promise.all([
      admin.from('schools').select('id').eq('operator_id', userId),
      admin
        .from('school_operators')
        .select('school_id')
        .eq('user_id', userId)
        .eq('status', 'active')
        .order('created_at', { ascending: true }),
    ])
    return Array.from(new Set([
      ...(ownedSchools.data ?? []).map((school) => school.id),
      ...(memberships.data ?? []).map((membership) => membership.school_id),
    ].filter(Boolean)))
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

function toSchoolContext(
  schoolId: string | null,
  school: { name: string | null; logo_path: string | null; module_visibility: unknown } | null,
) {
  return {
    schoolId,
    schoolName: school?.name ?? null,
    schoolLogoUrl: schoolLogoUrl(school?.logo_path),
    moduleVisibility: normalizeModuleVisibility(school?.module_visibility),
  }
}

const primaryContextForUserId = cache(async (userId: string, role: UserRole) => {
  const admin = createAdminClient()

  async function findSchool(column: 'id' | 'operator_id', value: string) {
    const { data, error } = await admin
      .from('schools')
      .select('id, name, logo_path, module_visibility')
      .eq(column, value)
      .maybeSingle()

    if (!isMissingColumn(error)) return data

    const { data: legacySchool } = await admin
      .from('schools')
      .select('id, name, module_visibility')
      .eq(column, value)
      .maybeSingle()
    return legacySchool && { ...legacySchool, logo_path: null }
  }

  if (isOperatorRole(role)) {
    const impersonation = await getSupportImpersonation().catch(() => null)
    if (impersonation?.schoolId) {
      const school = await findSchool('id', impersonation.schoolId)
      if (school) return toSchoolContext(school.id, school)
    }

    const ownedSchool = await findSchool('operator_id', userId)
    if (ownedSchool) return toSchoolContext(ownedSchool.id, ownedSchool)

    const { data: membership } = await admin
      .from('school_operators')
      .select('school_id')
      .eq('user_id', userId)
      .eq('status', 'active')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle()
    const school = membership ? await findSchool('id', membership.school_id) : null
    return toSchoolContext(school?.id || null, school)
  }

  const schoolId = (await schoolIdsForUserId(userId, role))[0] || null
  if (!schoolId) return toSchoolContext(null, null)

  const school = await findSchool('id', schoolId)
  return toSchoolContext(schoolId, school)
})

export async function getPrimarySchoolContextForUser(user: User | null, role: UserRole) {
  if (!user) return toSchoolContext(null, null)
  return primaryContextForUserId(user.id, role)
}
