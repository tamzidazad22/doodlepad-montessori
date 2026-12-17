import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'
import { normalizeModuleVisibility } from '@/lib/modules'
import { getProgramsForSchool, isMultiProgramEnabled } from '@/lib/programs-server'
import ProgramsDropinClient from './ProgramsDropinClient'

export const metadata = {
  title: 'Drop-In & Guest Passes | Doodlepad',
}

export default async function ProgramsDropinPage() {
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
    visibility['multi_program.dropin_guest_checkout'] ||
    isMultiProgramEnabled(school.module_visibility)
  )
  if (!isEnabled) redirect('/programs')

  const programs = await getProgramsForSchool(schoolId)

  let registrations: Array<{
    id: string
    program_id: string
    attendee_name: string
    attendee_email: string
    ticket_count: number
    event_date: string | null
    created_at: string
  }> = []

  try {
    const { data } = await admin
      .from('program_dropin_registrations')
      .select('id, program_id, attendee_name, attendee_email, ticket_count, event_date, created_at')
      .eq('school_id', schoolId)
      .order('created_at', { ascending: false })
    if (data) registrations = data
  } catch {
    // Table may not exist yet
  }

  return (
    <ProgramsDropinClient
      schoolId={schoolId}
      schoolName={school.name}
      programs={programs}
      registrations={registrations}
    />
  )
}
