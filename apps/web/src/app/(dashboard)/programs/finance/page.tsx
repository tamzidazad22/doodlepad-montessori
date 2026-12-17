import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'
import { normalizeModuleVisibility } from '@/lib/modules'
import { getProgramsForSchool } from '@/lib/programs-server'
import ProgramsFinanceClient from './ProgramsFinanceClient'

export const metadata = {
  title: 'Tuition, Aid & Grants | Doodlepad',
}

export default async function ProgramsFinancePage() {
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
    .select('id, name, module_visibility')
    .eq('id', schoolId)
    .maybeSingle()

  if (!school) redirect('/dashboard')

  const visibility = normalizeModuleVisibility(school.module_visibility)
  const canManageDeposits = Boolean(visibility['multi_program.camp_deposits'])
  const canManageAid = Boolean(visibility['multi_program.work_trade_credits'])

  if (!canManageDeposits && !canManageAid) redirect('/programs')

  const programs = await getProgramsForSchool(schoolId)

  return (
    <ProgramsFinanceClient
      schoolId={schoolId}
      schoolName={school.name}
      programs={programs}
      canManageDeposits={canManageDeposits}
      canManageAid={canManageAid}
    />
  )
}
