import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { isOperatorRole } from '@/lib/auth/roles'
import type { UserRole } from '@/lib/auth/roles'
import { findActiveOperatorSchoolId } from '@/lib/auth/operator'

export type StaffMember = {
  id: string
  school_id: string
  user_id: string | null
  name: string | null
  email: string
  role: 'teacher_guide'
  status: 'invited' | 'active' | 'inactive'
  created_at: string
  updated_at: string | null
}

export async function getSchoolIdForTeachingUser(user: User | null, role: UserRole) {
  if (!user) return null

  const admin = createAdminClient()

  if (isOperatorRole(role)) {
    const { schoolId } = await findActiveOperatorSchoolId(user.id, admin)
    return schoolId
  }

  if (role === 'teacher_guide') {
    const staffSelect = 'id,school_id,user_id,email,status'
    const selectedSchoolId =
      typeof user.app_metadata?.school_id === 'string' ? user.app_metadata.school_id : null

    let staffByUserQuery = admin
      .from('staff_members')
      .select(staffSelect)
      .eq('user_id', user.id)
      .eq('role', 'teacher_guide')
      .neq('status', 'inactive')
      .order('updated_at', { ascending: false })
      .limit(1)
    if (selectedSchoolId) staffByUserQuery = staffByUserQuery.eq('school_id', selectedSchoolId)
    const { data: staffByUser } = await staffByUserQuery.maybeSingle()

    let staff = staffByUser || null

    if (!staff && user.email) {
      let staffByEmailQuery = admin
        .from('staff_members')
        .select(staffSelect)
        .ilike('email', user.email.replace(/[\\%_]/g, '\\$&'))
        .eq('role', 'teacher_guide')
        .neq('status', 'inactive')
        .order('updated_at', { ascending: false })
        .limit(1)
      if (selectedSchoolId) staffByEmailQuery = staffByEmailQuery.eq('school_id', selectedSchoolId)
      const { data: staffByEmail } = await staffByEmailQuery.maybeSingle()

      staff = staffByEmail || null
    }

    // A stale selection should not lock the user out. Fall back to their first
    // valid staff membership, matching the legacy behavior before switching.
    if (!staff && selectedSchoolId) {
      const { data: fallbackByUser } = await admin
        .from('staff_members')
        .select(staffSelect)
        .eq('user_id', user.id)
        .eq('role', 'teacher_guide')
        .neq('status', 'inactive')
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      staff = fallbackByUser || null

      if (!staff && user.email) {
        const { data: fallbackByEmail } = await admin
          .from('staff_members')
          .select(staffSelect)
          .ilike('email', user.email.replace(/[\\%_]/g, '\\$&'))
          .eq('role', 'teacher_guide')
          .neq('status', 'inactive')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        staff = fallbackByEmail || null
      }
    }

    if (!staff) return null

    if (staff.user_id !== user.id || staff.status === 'invited') {
      const now = new Date().toISOString()

      await admin
        .from('staff_members')
        .update({ user_id: user.id, status: 'active', updated_at: now })
        .eq('id', staff.id)

      if (user.email) {
        await admin
          .from('invitations')
          .update({ accepted_at: now, accepted_user_id: user.id })
          .eq('school_id', staff.school_id)
          .ilike('email', user.email)
          .is('accepted_at', null)
          .is('revoked_at', null)
      }
    }

    return staff.school_id
  }

  return null
}

export async function findAuthUserByEmail(email: string) {
  const admin = createAdminClient()
  const normalizedEmail = email.trim().toLowerCase()

  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 })
    if (error) return null

    const match = data.users.find((user) => user.email?.toLowerCase() === normalizedEmail)
    if (match) return match
    if (data.users.length < 100) return null
  }

  return null
}
