import { cache } from 'react'
import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import type { UserRole } from '@/lib/auth/roles'
import { isOperatorRole } from '@/lib/auth/roles'
import { normalizeModuleVisibility } from '@/lib/modules'
import { isMissingColumn } from '@/lib/admission-access'
import { schoolLogoUrl } from '@/lib/school-settings'
import { getSupportImpersonation } from '@/lib/support-impersonation'

// Support impersonation only applies to the platform admin who started it. A stale cookie
// must never trap a school operator who signs in, or an admin who has signed out/switched.
async function activeImpersonation(userId: string, role: UserRole) {
  if (role !== 'admin' && role !== 'super_admin') return null
  const impersonation = await getSupportImpersonation().catch(() => null)
  if (!impersonation || impersonation.adminId !== userId) return null
  return impersonation
}

// Cached per request and keyed by stable identity/context values, so the layout and the page
// don't each re-run the same school lookups even when callers obtain the user separately.
const schoolIdsForUserId = cache(async (
  userId: string,
  role: UserRole,
  email: string | null,
) => {
  const admin = createAdminClient()

  if (isOperatorRole(role)) {
    const impersonation = await activeImpersonation(userId, role)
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
    const [byUser, byEmail] = await Promise.all([
      admin
        .from('staff_members')
        .select('school_id')
        .eq('user_id', userId)
        .eq('role', 'teacher_guide')
        .eq('status', 'active'),
      email
        ? admin
            .from('staff_members')
            .select('school_id')
            .ilike('email', email.replace(/[\\%_]/g, '\\$&'))
            .eq('role', 'teacher_guide')
            .eq('status', 'active')
        : Promise.resolve({ data: [] }),
    ])
    return Array.from(new Set([
      ...(byUser.data ?? []).map((row) => row.school_id),
      ...(byEmail.data ?? []).map((row) => row.school_id),
    ].filter(Boolean)))
  }

  if (role === 'student') {
    const [accounts, legacyStudents] = await Promise.all([
      admin.from('student_accounts').select('school_id').eq('user_id', userId),
      email
        ? admin
            .from('students')
            .select('school_id')
            .ilike('student_email', email.replace(/[\\%_]/g, '\\$&'))
            .eq('status', 'active')
        : Promise.resolve({ data: [] }),
    ])
    return Array.from(new Set([
      ...(accounts.data ?? []).map((row) => row.school_id),
      ...(legacyStudents.data ?? []).map((row) => row.school_id),
    ].filter(Boolean)))
  }

  const [byUser, byEmail] = await Promise.all([
    admin
      .from('families')
      .select('school_id')
      .eq('user_id', userId)
      .eq('status', 'active'),
    email
      ? admin
          .from('families')
          .select('school_id')
          .ilike('email', email.replace(/[\\%_]/g, '\\$&'))
          .eq('status', 'active')
      : Promise.resolve({ data: [] }),
  ])
  return Array.from(new Set([
    ...(byUser.data ?? []).map((row) => row.school_id),
    ...(byEmail.data ?? []).map((row) => row.school_id),
  ].filter(Boolean)))
})

export async function getSchoolIdsForUser(user: User | null, role: UserRole) {
  if (!user) return []
  return schoolIdsForUserId(user.id, role, user.email?.trim().toLowerCase() || null)
}

export async function getPrimarySchoolIdForUser(user: User | null, role: UserRole) {
  const schoolIds = await getSchoolIdsForUser(user, role)
  const selectedSchoolId = user?.app_metadata?.school_id
  if (typeof selectedSchoolId === 'string' && schoolIds.includes(selectedSchoolId)) {
    return selectedSchoolId
  }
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

const primaryContextForUserId = cache(async (
  userId: string,
  role: UserRole,
  email: string | null,
  selectedSchoolId: string | null,
) => {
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
    const impersonation = await activeImpersonation(userId, role)
    if (impersonation?.schoolId) {
      const school = await findSchool('id', impersonation.schoolId)
      if (school) return toSchoolContext(school.id, school)
    }

    const schoolIds = await schoolIdsForUserId(userId, role, email)
    const effectiveSchoolId =
      selectedSchoolId && schoolIds.includes(selectedSchoolId) ? selectedSchoolId : schoolIds[0] || null
    if (!effectiveSchoolId) return toSchoolContext(null, null)

    const school = await findSchool('id', effectiveSchoolId)
    return toSchoolContext(school?.id || effectiveSchoolId, school)
  }

  const schoolIds = await schoolIdsForUserId(userId, role, email)
  const schoolId =
    selectedSchoolId && schoolIds.includes(selectedSchoolId) ? selectedSchoolId : schoolIds[0] || null
  if (!schoolId) return toSchoolContext(null, null)

  const school = await findSchool('id', schoolId)
  return toSchoolContext(schoolId, school)
})

export async function getPrimarySchoolContextForUser(user: User | null, role: UserRole) {
  if (!user) return toSchoolContext(null, null)
  const selectedSchoolId = user.app_metadata?.school_id
  return primaryContextForUserId(
    user.id,
    role,
    user.email?.trim().toLowerCase() || null,
    typeof selectedSchoolId === 'string' ? selectedSchoolId : null,
  )
}
