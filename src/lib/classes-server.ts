import 'server-only'
import { createClient } from '@/lib/supabase/server'
export async function getClassesContext() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) return { error: 'Sign in to manage classes.', status: 401 } as const
  if ((user.app_metadata?.role || user.user_metadata?.role) !== 'operator')
    return {
      error: 'Only school operators can manage classes.',
      status: 403,
    } as const
  const { data: school, error } = await db
    .from('schools')
    .select('id,setup_class_count')
    .eq('operator_id', user.id)
    .maybeSingle()
  if (error)
    return {
      error: 'We could not load your school. Try again.',
      status: 503,
    } as const
  if (!school)
    return {
      error: 'Set up your school in Settings before adding classes.',
      status: 403,
    } as const
  return {
    db,
    schoolId: school.id as string,
    setupClassCount: Number(school.setup_class_count) || 1,
  } as const
}
