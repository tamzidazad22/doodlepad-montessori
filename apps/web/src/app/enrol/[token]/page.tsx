import { notFound } from 'next/navigation'
import { PoweredByDoodlepad, SchoolBrand } from '@/components/brand/SchoolBrand'
import { createAdminClient } from '@/lib/supabase/admin'
import { formContent } from '@/lib/enrolment'
import { findFormByToken } from '@/lib/enrolment-server'
import { getSchoolProfile } from '@/lib/school-profile'
import { getSchoolEnrolmentSettings } from '@/lib/enrolment-settings-server'
import { EnrolmentForm } from './EnrolmentForm'
import { EoiForm } from './EoiForm'

export const metadata = {
  title: 'Enrollment application',
  // Application links are for the people the school shares them with, not for search results.
  robots: { index: false, follow: false },
}

export default async function EnrolPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const { token } = await params
  const { mode } = await searchParams
  const isEoi = mode === 'eoi'
  const admin = createAdminClient()
  const form = await findFormByToken(admin, token).catch(() => null)
  if (!form) notFound()
  const [school, settings] = await Promise.all([
    getSchoolProfile(admin, form.school_id),
    getSchoolEnrolmentSettings(admin, form.school_id),
  ])

  return (
    <main className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--navy)]">
      <header className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-5 py-4 sm:px-6">
          <SchoolBrand name={school.name} logoUrl={school.logoUrl} />
        </div>
      </header>

      <div className="mx-auto w-full max-w-3xl flex-1 px-5 py-10 sm:px-6">
        <p className="text-xs font-bold uppercase tracking-wide text-[#B45309]">
          {isEoi ? 'Expression of Interest' : 'Enrollment'}
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight">
          {isEoi ? 'Inquire about enrollment' : 'Apply to join'}
        </h1>

        {isEoi ? (
          <EoiForm token={token} schoolName={school.name} />
        ) : form.is_open ? (
          <EnrolmentForm
            token={token}
            schoolName={school.name}
            content={formContent(form)}
            customQuestions={settings.custom_questions}
            formBuilder={settings.form_builder}
          />
        ) : (
          <div className="mt-8 rounded-[13px] border border-[#E2E8F0] bg-white p-8">
            <h2 className="text-lg font-bold">Applications are closed right now</h2>
            <p className="mt-2 text-sm leading-6 text-[#64748B]">
              {school.name || 'The school'} is not taking new applications at the moment.
              {school.contactEmail
                ? ` Please contact ${school.contactEmail} to ask about a place.`
                : ' Please contact the school to ask about a place.'}
            </p>
          </div>
        )}
      </div>
      <footer className="py-5 text-center">
        <PoweredByDoodlepad />
      </footer>
    </main>
  )
}
