import { notFound } from 'next/navigation'
import { PoweredByDoodlepad, SchoolBrand } from '@/components/brand/SchoolBrand'
import {
  hasCaregiverAttendanceCapability,
  requiresCaregiverAttendance,
} from '@/lib/program-caregiver'
import { createAdminClient } from '@/lib/supabase/admin'
import { getSchoolProfile } from '@/lib/school-profile'
import { normalizeProgramFormConfig } from '@/lib/program-form-builder'
import ProgramApplyForm from './ProgramApplyForm'

export const metadata = {
  title: 'Apply | Doodlepad',
  robots: { index: false, follow: false },
}

export default async function ProgramApplyPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const admin = createAdminClient()

  const { data: program } = await admin
    .from('programs')
    .select('id, school_id, name, age_band, description, meeting_location, form_config')
    .eq('id', id)
    .eq('archived', false)
    .maybeSingle()

  if (!program) notFound()

  const [school, schoolSettings] = await Promise.all([
    getSchoolProfile(admin, program.school_id),
    admin
      .from('schools')
      .select('module_visibility')
      .eq('id', program.school_id)
      .maybeSingle(),
  ])
  const caregiverAttendanceRequired = requiresCaregiverAttendance(
    program.name,
    program.age_band,
    hasCaregiverAttendanceCapability(schoolSettings.data?.module_visibility),
  )

  return (
    <main className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--navy)]">
      <header className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-5 py-4 sm:px-6">
          <SchoolBrand name={school.name} logoUrl={school.logoUrl} />
        </div>
      </header>

      <div className="mx-auto w-full max-w-2xl flex-1 px-5 py-10 sm:px-6">
        <ProgramApplyForm
          programId={program.id}
          programName={program.name}
          ageBand={program.age_band}
          meetingLocation={program.meeting_location}
          schoolName={school.name}
          caregiverAttendanceRequired={caregiverAttendanceRequired}
          formConfig={normalizeProgramFormConfig(program.form_config)}
        />
      </div>

      <footer className="py-5 text-center">
        <PoweredByDoodlepad />
      </footer>
    </main>
  )
}
