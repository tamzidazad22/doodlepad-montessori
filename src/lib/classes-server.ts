import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'

export async function getClassesContext() {
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return { error: 'Sign in to manage classes.', status: 401 } as const
  const role = getUserRole(user)
  if (!isOperatorRole(role))
    return { error: 'Only school operators can manage classes.', status: 403 } as const
  const schoolId = await getPrimarySchoolIdForUser(user, role)
  if (!schoolId)
    return { error: 'Set up your school in Settings before adding classes.', status: 403 } as const
  const admin = createAdminClient()
  const { data: school, error } = await admin
    .from('schools')
    .select('setup_class_count')
    .eq('id', schoolId)
    .maybeSingle()
  if (error)
    return { error: 'We could not load your school. Try again.', status: 503 } as const
  return {
    db: admin,
    admin,
    userClient: db,
    schoolId,
    setupClassCount: Number(school?.setup_class_count) || 1,
  } as const
}
