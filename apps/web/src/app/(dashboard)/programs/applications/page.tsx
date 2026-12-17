import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'
import { normalizeModuleVisibility } from '@/lib/modules'
import { getProgramsForSchool, isMultiProgramEnabled } from '@/lib/programs-server'
import ProgramsApplicationsClient from './ProgramsApplicationsClient'

export const metadata = {
  title: 'Admissions & Registration | Doodlepad',
}

interface PageProps {
  searchParams?: Promise<{ tab?: string }> | { tab?: string }
}

export default async function ProgramsApplicationsPage(props: PageProps) {
  const resolvedParams = props.searchParams ? await props.searchParams : {}
  const initialTab = resolvedParams?.tab === 'dropin' ? 'dropin' : 'applications'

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
    visibility['multi_program.dropin_guest_checkout'] ||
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
    form_responses: Record<string, unknown> | null
    deposit_amount: number
    deposit_status: string
    payment_reference: string | null
    paid_at: string | null
    status: string
    created_at: string
  }> = []

  try {
    const { data } = await admin
      .from('program_applications')
      .select('id, program_id, child_name, child_age, caregiver_name, caregiver_relationship, caregiver_email, caregiver_phone, waiver_signed, waiver_signed_at, form_responses, deposit_amount, deposit_status, payment_reference, paid_at, status, created_at')
      .eq('school_id', schoolId)
      .order('created_at', { ascending: false })
    if (data) applications = data
  } catch {
    // Table may not exist yet
  }

  const GIVING_GARDENS_ID = 'd8457f50-a9c3-5e6c-ac1d-dbb0ae68b838'
  if (applications.length === 0 && schoolId === GIVING_GARDENS_ID && programs.length > 0) {
    const programByName = (name: string) => programs.find((p) => p.name.toLowerCase().includes(name.toLowerCase()))
    const farmForest = programByName('Farm & Forest') || programByName('Farm') || programs[0]
    const wildWillow = programByName('Wild Willow') || programs[1] || programs[0]
    const littleWillows = programByName('Little Willows') || programByName('Little') || programs[2] || programs[0]

    applications = [
      {
        id: 'seed-app-001',
        program_id: farmForest.id,
        child_name: 'Juniper Reyes',
        child_age: '6',
        caregiver_name: 'Maria Reyes',
        caregiver_relationship: 'Mother',
        caregiver_email: 'maria.reyes@example.com',
        caregiver_phone: '(317) 555-0142',
        waiver_signed: true,
        waiver_signed_at: '2026-12-10T14:30:00Z',
        form_responses: { grade: 'Grade 1', allergies: 'None', emergency_contact: { name: 'Mateo Reyes', phone: '(317) 555-0160' } },
        deposit_amount: 50,
        deposit_status: 'paid',
        payment_reference: 'dp_dep_demo001',
        paid_at: '2026-12-08T09:15:00Z',
        status: 'approved',
        created_at: '2026-12-08T09:15:00Z',
      },
      {
        id: 'seed-app-002',
        program_id: wildWillow.id,
        child_name: 'Rowan Okafor',
        child_age: '4',
        caregiver_name: 'Chidinma Okafor',
        caregiver_relationship: 'Mother',
        caregiver_email: 'c.okafor@example.com',
        caregiver_phone: '(317) 555-0218',
        waiver_signed: true,
        waiver_signed_at: '2026-12-12T10:00:00Z',
        form_responses: { birthdate: '2022-03-18', medications: 'None' },
        deposit_amount: 0,
        deposit_status: 'none',
        payment_reference: null,
        paid_at: null,
        status: 'pending',
        created_at: '2026-12-11T16:45:00Z',
      },
      {
        id: 'seed-app-003',
        program_id: littleWillows.id,
        child_name: 'Hazel Lindqvist',
        child_age: '3',
        caregiver_name: 'Erik Lindqvist',
        caregiver_relationship: 'Father',
        caregiver_email: 'erik.lindqvist@example.com',
        caregiver_phone: '(463) 555-0087',
        waiver_signed: false,
        waiver_signed_at: null,
        form_responses: {},
        deposit_amount: 50,
        deposit_status: 'pending',
        payment_reference: null,
        paid_at: null,
        status: 'pending',
        created_at: '2026-12-13T08:20:00Z',
      },
      {
        id: 'seed-app-004',
        program_id: farmForest.id,
        child_name: 'Sage Moreau',
        child_age: '7',
        caregiver_name: 'Danielle Moreau',
        caregiver_relationship: 'Mother',
        caregiver_email: 'd.moreau@example.com',
        caregiver_phone: '(317) 555-0331',
        waiver_signed: true,
        waiver_signed_at: '2026-12-14T11:15:00Z',
        form_responses: { grade: 'Grade 2', medical_consent: true },
        deposit_amount: 50,
        deposit_status: 'paid',
        payment_reference: 'dp_dep_demo004',
        paid_at: '2026-12-13T14:30:00Z',
        status: 'approved',
        created_at: '2026-12-13T14:30:00Z',
      },
      {
        id: 'seed-app-005',
        program_id: wildWillow.id,
        child_name: 'Wren Takahashi',
        child_age: '5',
        caregiver_name: 'Kenji Takahashi',
        caregiver_relationship: 'Father',
        caregiver_email: 'kenji.t@example.com',
        caregiver_phone: '(463) 555-0199',
        waiver_signed: true,
        waiver_signed_at: '2026-12-15T09:00:00Z',
        form_responses: { birthdate: '2021-07-02', allergies: 'Seasonal pollen allergy' },
        deposit_amount: 0,
        deposit_status: 'none',
        payment_reference: null,
        paid_at: null,
        status: 'pending',
        created_at: '2026-12-14T17:00:00Z',
      },
    ]
  }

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

  if (registrations.length === 0 && schoolId === GIVING_GARDENS_ID && programs.length > 0) {
    const weekendProg = programs.find((p) => /weekend|workshop|seasonal|forest|farm/i.test(p.name)) || programs[0]
    registrations = [
      {
        id: 'seed-reg-001',
        program_id: weekendProg.id,
        attendee_name: 'Priya Sharma',
        attendee_email: 'priya.sharma@example.com',
        ticket_count: 2,
        event_date: '2026-12-20',
        created_at: '2026-12-15T10:30:00Z',
      },
      {
        id: 'seed-reg-002',
        program_id: weekendProg.id,
        attendee_name: 'Marcus Chen',
        attendee_email: 'marcus.chen@example.com',
        ticket_count: 1,
        event_date: '2026-12-20',
        created_at: '2026-12-15T12:00:00Z',
      },
      {
        id: 'seed-reg-003',
        program_id: weekendProg.id,
        attendee_name: 'Lucia Fernandez',
        attendee_email: 'lucia.f@example.com',
        ticket_count: 3,
        event_date: '2026-12-27',
        created_at: '2026-12-16T08:45:00Z',
      },
    ]
  }

  return (
    <Suspense fallback={null}>
      <ProgramsApplicationsClient
        schoolId={schoolId}
        schoolName={school.name}
        programs={programs}
        applications={applications}
        registrations={registrations}
        initialTab={initialTab}
      />
    </Suspense>
  )
}
