import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getUserRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { createAdminClient } from '@/lib/supabase/admin'
import { detectArchetype } from '@/lib/modules'
import ProfileClient from './ProfileClient'

export default async function ProfilePage() {
  const user = await getRequestUser()
  if (!user) redirect('/login')

  const role = getUserRole(user)
  const { schoolId, moduleVisibility } = await getPrimarySchoolContextForUser(user, role)

  let schoolName: string | null = null
  if (schoolId) {
    const admin = createAdminClient()
    const { data } = await admin.from('schools').select('name').eq('id', schoolId).maybeSingle()
    schoolName = data?.name ?? null
  }

  const schoolArchetype = schoolId ? detectArchetype(moduleVisibility) : null

  const meta = (user.user_metadata || {}) as Record<string, unknown>
  const displayName =
    (meta.full_name as string) ||
    (meta.name as string) ||
    (meta.display_name as string) ||
    user.email?.split('@')[0] ||
    'User'

  const roleLabels: Record<string, string> = {
    operator: 'School Operator',
    super_admin: 'Super Administrator',
    admin: 'Platform Administrator',
    teacher_guide: 'Teacher & Guide',
    parent: 'Parent / Guardian',
    student: 'Student',
  }
  const roleLabel = roleLabels[role] || 'Member'

  return (
    <ProfileClient
      user={{
        id: user.id,
        email: user.email ?? '',
        displayName,
        role,
        roleLabel,
        schoolName,
        schoolArchetype,
        createdAt: user.created_at ?? null,
        lastSignInAt: user.last_sign_in_at ?? null,
      }}
    />
  )
}
