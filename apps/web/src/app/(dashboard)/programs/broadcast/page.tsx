import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'
import { normalizeModuleVisibility } from '@/lib/modules'
import { getProgramsForSchool } from '@/lib/programs-server'
import ProgramsBroadcastClient from './ProgramsBroadcastClient'

export const metadata = {
  title: 'Program Broadcasts | Doodlepad',
}

export default async function ProgramsBroadcastPage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()

  if (!user) redirect('/login')

  const role = getUserRole(user)
  if (!isOperatorRole(role)) redirect('/dashboard')

  const schoolId = await getPrimarySchoolIdForUser(user, role)
  if (!schoolId) redirect('/dashboard')

  const admin = createAdminClient()
  const { data: school } = await admin
    .from('schools')
    .select('id, name, module_visibility, multi_program')
    .eq('id', schoolId)
    .maybeSingle()

  if (!school) redirect('/dashboard')

  const visibility = normalizeModuleVisibility(school.module_visibility)
  const isEnabled = Boolean(
    school.multi_program || visibility['multi_program.programs_catalog'],
  )

  if (!isEnabled) redirect('/programs')

  const programs = await getProgramsForSchool(schoolId)

  return (
    <ProgramsBroadcastClient
      schoolName={school.name}
      programs={programs}
    />
  )
}
