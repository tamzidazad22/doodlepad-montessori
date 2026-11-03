import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import SettingsClient from './SettingsClient'

export default async function SettingsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'operator') {
    redirect(getRoleHomePath(role))
  }

  const admin = createAdminClient()
  const { data: school } = await admin.from('schools').select('*').eq('operator_id', user!.id).maybeSingle()

  return <SettingsClient initialSchool={school} email={user!.email ?? ''} />
}
