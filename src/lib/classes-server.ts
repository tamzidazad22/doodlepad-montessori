import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { isSuperAdmin } from '@/lib/admin-access'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'

export async function getClassesContext() {
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return { error: 'Sign in to manage classes.', status: 401 } as const
  const role = getUserRole(user)
  if (!isOperatorRole(role) && role !== 'teacher_guide')
    return { error: 'Only school operators and teacher guides can view classes.', status: 403 } as const
  const schoolId = await getPrimarySchoolIdForUser(user, role)
  if (!schoolId)
    return { error: 'Set up your school in Settings before adding classes.', status: 403 } as const
  const admin = createAdminClient()
  const [schoolRes, staffRes] = await Promise.all([
    admin.from('schools').select('setup_class_count').eq('id', schoolId).maybeSingle(),
    admin.from('staff_members').select('id').eq('school_id', schoolId).eq('email', user.email!).maybeSingle(),
  ])
  if (schoolRes.error)
    return { error: 'We could not load your school. Try again.', status: 503 } as const
  const currentStaffId = staffRes.data?.id ?? null
  return {
    db: admin,
    admin,
    userClient: db,
    schoolId,
    setupClassCount: Number(schoolRes.data?.setup_class_count) || 1,
    isOperator: isOperatorRole(role),
    isSuperAdmin: isSuperAdmin(user),
    role,
    currentStaffId,
  } as const
}
