import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import SettingsClient from './SettingsClient'
import { getRequestUser } from '@/lib/auth/request-user'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'

export default async function SettingsPage() {
  const user = await getRequestUser()
  const role = getUserRole(user)

  if (!isOperatorRole(role)) {
    redirect(getRoleHomePath(role))
  }

  const admin = createAdminClient()
  const { schoolId } = await getPrimarySchoolContextForUser(user, role)
  let school = null
  if (schoolId) {
    const { data } = await admin.from('schools').select('*').eq('id', schoolId).maybeSingle()
    school = data
  }
  if (!school) {
    const { data } = await admin.from('schools').select('*').eq('operator_id', user!.id).maybeSingle()
    school = data
  }

  return <SettingsClient initialSchool={school} email={user!.email ?? ''} />
}
