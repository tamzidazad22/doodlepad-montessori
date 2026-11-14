import { notFound } from 'next/navigation'
import { Logo } from '@/components/brand/Logo'
import { createAdminClient } from '@/lib/supabase/admin'
import { formContent } from '@/lib/enrolment'
import { findFormByToken } from '@/lib/enrolment-server'
import { getSchoolProfile } from '@/lib/school-profile'
import { getSchoolEnrolmentSettings } from '@/lib/enrolment-settings-server'
import { EnrolmentForm } from './EnrolmentForm'

export const metadata = {
  title: 'Apply to enrol · Doodlepad Microschools',
  // Application links are for the people the school shares them with, not for search results.
  robots: { index: false, follow: false },
}

export default async function EnrolPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const admin = createAdminClient()
  const form = await findFormByToken(admin, token).catch(() => null)
  if (!form) notFound()
  const [school, settings] = await Promise.all([
    getSchoolProfile(admin, form.school_id),
    getSchoolEnrolmentSettings(admin, form.school_id),
  ])

  return (
    <main className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-5 py-4 sm:px-6">
          {school.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={school.logoUrl} alt="" className="h-9 w-auto max-w-[160px]" />
          ) : (
            <Logo height={32} />
          )}
          <span className="text-sm font-semibold text-[#64748B]">{school.name}</span>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-5 py-10 sm:px-6">
        <p className="text-xs font-bold uppercase tracking-wide text-[#B45309]">Enrolment</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight">
          Apply to join {school.name || 'our school'}
        </h1>

        {form.is_open ? (
          <EnrolmentForm
            token={token}
            schoolName={school.name}
            content={formContent(form)}
            customQuestions={settings.custom_questions}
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
    </main>
  )
}
