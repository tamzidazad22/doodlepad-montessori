import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import type { UserRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'

export async function getSchoolIdsForUser(user: User | null, role: UserRole) {
  if (!user) return []

  const admin = createAdminClient()

  if (role === 'operator' || role === 'teacher_guide') {
    const schoolId = await getSchoolIdForTeachingUser(user, role)
    return schoolId ? [schoolId] : []
  }

  if (!user.email) return []

  const emailColumn = role === 'student' ? 'student_email' : 'parent_email'
  const { data } = await admin
    .from('students')
    .select('school_id')
    .ilike(emailColumn, user.email)

  return Array.from(new Set((data || []).map((row) => row.school_id).filter(Boolean)))
}

export async function getPrimarySchoolIdForUser(user: User | null, role: UserRole) {
  const schoolIds = await getSchoolIdsForUser(user, role)
  return schoolIds[0] || null
}
