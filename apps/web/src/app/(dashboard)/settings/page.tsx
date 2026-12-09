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

  type ConsentFamily = {
    id: string
    name: string
    email: string
    children_names: string
    policies_consented_at: string | null
    policies_consented_by: string | null
  }
  let consentFamilies: ConsentFamily[] = []
  if (school?.id) {
    const { data: fams } = await admin
      .from('families')
      .select('id,name,email,policies_consented_at,policies_consented_by')
      .eq('school_id', school.id)
      .eq('status', 'active')
      .order('name')
      .limit(500)
    if (fams && fams.length) {
      const famIds = (fams as Array<Record<string, unknown>>).map((f) => f.id as string)
      const { data: kids } = await admin
        .from('students')
        .select('family_id,first_name')
        .in('family_id', famIds)
        .eq('status', 'active')
      const kidsByFamily = new Map<string, string[]>()
      for (const k of (kids || []) as Array<Record<string, unknown>>) {
        const fid = k.family_id as string
        const list = kidsByFamily.get(fid) ?? []
        list.push(k.first_name as string)
        kidsByFamily.set(fid, list)
      }
      consentFamilies = (fams as Array<Record<string, unknown>>).map((f) => ({
        id: f.id as string,
        name: f.name as string,
        email: f.email as string,
        children_names: (kidsByFamily.get(f.id as string) ?? []).join(', '),
        policies_consented_at: (f.policies_consented_at as string | null) ?? null,
        policies_consented_by: (f.policies_consented_by as string | null) ?? null,
      }))
    }
  }

  return <SettingsClient initialSchool={school} email={user!.email ?? ''} consentFamilies={consentFamilies} />
}
