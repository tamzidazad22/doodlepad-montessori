import { notFound } from 'next/navigation'
import { PoweredByDoodlepad, SchoolBrand } from '@/components/brand/SchoolBrand'
import { createAdminClient } from '@/lib/supabase/admin'
import { getSchoolProfile } from '@/lib/school-profile'
import type { SchoolForm } from '@/lib/forms'
import { EoiPublicForm } from './EoiPublicForm'

export const metadata = {
  title: 'Inquiry form',
  robots: { index: false, follow: false },
}

export default async function EoiPublicPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const admin = createAdminClient()

  const { data: form } = await admin
    .from('forms')
    .select('id, school_id, title, description, fields, status')
    .eq('id', id)
    .eq('status', 'published')
    .maybeSingle()

  if (!form) notFound()

  const school = await getSchoolProfile(admin, form.school_id)

  return (
    <main className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--navy)]">
      <header className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-5 py-4 sm:px-6">
          <SchoolBrand name={school.name} logoUrl={school.logoUrl} />
        </div>
      </header>

      <div className="mx-auto w-full max-w-3xl flex-1 px-5 py-10 sm:px-6">
        <EoiPublicForm
          formId={form.id}
          form={form as SchoolForm}
          schoolName={school.name}
        />
      </div>

      <footer className="py-5 text-center">
        <PoweredByDoodlepad />
      </footer>
    </main>
  )
}
