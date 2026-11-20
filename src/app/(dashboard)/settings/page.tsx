import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import SettingsClient from './SettingsClient'
import { getRequestUser } from '@/lib/auth/request-user'

export default async function SettingsPage() {
  const user = await getRequestUser()
  const role = getUserRole(user)

  if (!isOperatorRole(role)) {
    redirect(getRoleHomePath(role))
  }

  const admin = createAdminClient()
  const { data: school } = await admin.from('schools').select('*').eq('operator_id', user!.id).maybeSingle()

  return <SettingsClient initialSchool={school} email={user!.email ?? ''} />
}
