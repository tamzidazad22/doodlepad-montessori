import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'
import { normalizeModuleVisibility } from '@/lib/modules'
import { getProgramsForSchool, isMultiProgramEnabled } from '@/lib/programs-server'
import ProgramsApplicationsClient from './ProgramsApplicationsClient'

export const metadata = {
  title: 'Applications & Links | Doodlepad',
}

export default async function ProgramsApplicationsPage() {
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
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
    school.multi_program ||
    visibility['multi_program.program_applications'] ||
    isMultiProgramEnabled(school.module_visibility)
  )
  if (!isEnabled) redirect('/programs')

  const programs = await getProgramsForSchool(schoolId)

  let applications: Array<{
    id: string
    program_id: string
    child_name: string
    child_age: string
    caregiver_name: string
    caregiver_relationship: string | null
    caregiver_email: string
    caregiver_phone: string | null
    waiver_signed: boolean
    waiver_signed_at: string | null
    status: string
    created_at: string
  }> = []

  try {
    const { data } = await admin
      .from('program_applications')
      .select('id, program_id, child_name, child_age, caregiver_name, caregiver_relationship, caregiver_email, caregiver_phone, waiver_signed, waiver_signed_at, status, created_at')
      .eq('school_id', schoolId)
      .order('created_at', { ascending: false })
    if (data) applications = data
  } catch {
    // Table may not exist yet
  }

  return (
    <ProgramsApplicationsClient
      schoolId={schoolId}
      schoolName={school.name}
      programs={programs}
      applications={applications}
    />
  )
}
