import type { User } from '@supabase/supabase-js'
import { literalEmail } from '@/lib/payments'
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

  if (!user.email || !user.email_confirmed_at) return []

  const emailColumn = role === 'student' ? 'student_email' : 'parent_email'
  const { data } = await admin
    .from('students')
    .select('school_id')
    .ilike(emailColumn, literalEmail(user.email))
    .eq('status', 'active')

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

  if (!user.email || !user.email_confirmed_at)
    return { schoolId: null, moduleVisibility: normalizeModuleVisibility(null) }

  const emailColumn = role === 'student' ? 'student_email' : 'parent_email'
  const { data: student } = await admin
    .from('students')
    .select('school_id, schools(module_visibility)')
    .ilike(emailColumn, literalEmail(user.email))
    .eq('status', 'active')
    .limit(1)
    .maybeSingle()

  const school = Array.isArray(student?.schools) ? student?.schools[0] : student?.schools

  return {
    schoolId: student?.school_id || null,
    moduleVisibility: normalizeModuleVisibility(school?.module_visibility),
  }
}
