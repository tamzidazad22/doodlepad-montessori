import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import type { UserRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'
import { normalizeModuleVisibility } from '@/lib/modules'

export async function getSchoolIdsForUser(user: User | null, role: UserRole) {
  if (!user) return []

  const admin = createAdminClient()

  if (role === 'operator' || role === 'teacher_guide') {
    const schoolId = await getSchoolIdForTeachingUser(user, role)
    return schoolId ? [schoolId] : []
  }

  if (role === 'student') {
    const { data } = await admin
      .from('student_accounts')
      .select('school_id')
      .eq('user_id', user.id)
    return Array.from(new Set((data || []).map((row) => row.school_id).filter(Boolean)))
  }

  const { data } = await admin
    .from('student_guardians')
    .select('school_id, students!inner(status)')
    .eq('user_id', user.id)
    .eq('students.status', 'active')
  return Array.from(new Set((data || []).map((row) => row.school_id).filter(Boolean)))
}

export async function getPrimarySchoolIdForUser(user: User | null, role: UserRole) {
  const schoolIds = await getSchoolIdsForUser(user, role)
  return schoolIds[0] || null
}

export async function getPrimarySchoolContextForUser(user: User | null, role: UserRole) {
  if (!user) return { schoolId: null, moduleVisibility: normalizeModuleVisibility(null) }

  const admin = createAdminClient()

  if (role === 'operator') {
    const { data: school } = await admin
      .from('schools')
      .select('id, module_visibility')
      .eq('operator_id', user.id)
      .maybeSingle()

    return {
      schoolId: school?.id || null,
      moduleVisibility: normalizeModuleVisibility(school?.module_visibility),
    }
  }

  if (role === 'teacher_guide') {
    const schoolId = await getSchoolIdForTeachingUser(user, role)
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

  const schoolId = (await getSchoolIdsForUser(user, role))[0] || null
  if (!schoolId) return { schoolId: null, moduleVisibility: normalizeModuleVisibility(null) }

  const { data: school } = await admin
    .from('schools')
    .select('module_visibility')
    .eq('id', schoolId)
    .maybeSingle()

  return { schoolId, moduleVisibility: normalizeModuleVisibility(school?.module_visibility) }
}
