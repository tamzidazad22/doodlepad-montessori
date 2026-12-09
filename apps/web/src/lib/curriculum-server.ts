import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'

export async function getCurriculumContext() {
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return { error: 'Sign in to manage curriculum.', status: 401 } as const
  const role = getUserRole(user)
  if (!isOperatorRole(role)) return { error: 'Only school operators can manage curriculum.', status: 403 } as const
  const schoolId = await getPrimarySchoolIdForUser(user, role)
  if (!schoolId) return { error: 'Set up your school in Settings before adding curriculum.', status: 403 } as const
  return { db, schoolId } as const
}
export function curriculumDatabaseError(error: { code?: string }) {
  if (error.code === '23505') return { error: 'A subject with that name already exists. Choose another name.', status: 409 }
  if (['42P01', 'PGRST205'].includes(error.code || '')) return { error: 'Curriculum is not available yet. Please contact your school administrator.', status: 503 }
  return { error: 'Your changes could not be saved. Please try again.', status: 500 }
}
