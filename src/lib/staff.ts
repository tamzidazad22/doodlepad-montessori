import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import type { UserRole } from '@/lib/auth/roles'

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

  if (role === 'operator') {
    const { data: school } = await admin.from('schools').select('id').eq('operator_id', user.id).maybeSingle()
    return school?.id || null
  }

  if (role === 'teacher_guide') {
    const { data: staffByUser } = await admin
      .from('staff_members')
      .select('school_id')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .eq('role', 'teacher_guide')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (staffByUser?.school_id) return staffByUser.school_id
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
