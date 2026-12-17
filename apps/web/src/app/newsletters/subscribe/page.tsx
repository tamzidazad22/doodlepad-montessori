import type { Metadata } from 'next'
import { resolvePublicSchool } from '@/lib/newsletter-subscribers-server'
import SubscribeForm from './SubscribeForm'

export const metadata: Metadata = {
  title: 'Subscribe to School Broadcasts | Doodlepad',
  description: 'Join our microschool broadcasts for campus updates, open house invitations, and community stories.',
}

export const dynamic = 'force-dynamic'

export default async function PublicNewsletterSubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ school?: string }>
}) {
  const params = await searchParams
  const school = await resolvePublicSchool(params.school ?? null)
  const schoolName = school?.name ?? 'Our Microschool'

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#fbfaf7] px-4 py-12 text-slate-900">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <header className="mb-6 text-center">
          {school?.logoUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={school.logoUrl}
              alt={schoolName}
              className="mx-auto mb-4 h-12 w-auto max-w-[180px] object-contain"
            />
          )}
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
            Subscribe to School Broadcasts
          </p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">{schoolName}</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Receive seasonal camp announcements, open house invitations, and impact updates directly in your inbox.
          </p>
        </header>

        <SubscribeForm schoolId={school?.id ?? null} schoolName={schoolName} />

        <p className="mt-6 text-center text-xs text-slate-400">
          Powered by Doodlepad · You can unsubscribe at any time.
        </p>
      </div>
    </main>
  )
}
