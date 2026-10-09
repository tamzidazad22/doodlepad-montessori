import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
export async function operatorPayments() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized', status: 401 } as const
  if (getUserRole(user) !== 'operator' || !user.email_confirmed_at)
    return { error: 'A verified school operator account is required.', status: 403 } as const
  const admin = createAdminClient()
  const { data: school, error } = await admin
    .from('schools')
    .select('id,name')
    .eq('operator_id', user.id)
    .maybeSingle()
  if (error) return { error: 'School could not be loaded.', status: 503 } as const
  if (!school) return { error: 'School not found.', status: 404 } as const
  return { admin, user, school }
}
