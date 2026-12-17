import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PortalPage } from '@/components/portal/PortalPage'
import { getParentBase } from '@/lib/parent-portal-server'
import { loadParentNewsletter } from '@/lib/parent-newsletters-server'
import { formatRange } from '@/lib/week-calendar'
import { RichContentRenderer } from '@/components/ui/RichContentRenderer'

// Sections are shown as plain text (white-space: pre-wrap). Nothing from a newsletter is ever injected as HTML.
export default async function ParentNewsletterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const base = await getParentBase()
  if (!base.moduleVisibility.communication) notFound()
  const newsletter = await loadParentNewsletter(base, id)
  if (!newsletter) notFound()
  const audience = newsletter.class_id ? (base.classes.find((c) => c.id === newsletter.class_id)?.name ?? 'Your class') : 'Whole school'

  return (
    <PortalPage title={newsletter.title} subtitle={`${formatRange(newsletter.date_from, newsletter.date_to)} · ${audience}`}>
      <Link
        href="/parents/newsletters"
        className="mb-5 inline-flex rounded-lg text-sm font-semibold text-[var(--navy)] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]"
      >
        Back to newsletters
      </Link>
      <article className="space-y-6 rounded-[12px] border border-[var(--line)] bg-white p-4 sm:p-6">
        {newsletter.sections
          .filter((s) => s.heading.trim() || s.body.trim() || s.imageUrl || (s.kind === 'cta' && s.button_text?.trim() && s.button_url?.trim()))
          .map((s) => (
            <section key={s.id}>
              {s.heading.trim() && <h2 className="break-words text-lg font-bold text-[var(--navy)]">{s.heading}</h2>}
              {s.imageUrl && (
                <figure className="mt-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={s.imageUrl}
                    alt={s.imageCaption || s.heading || 'Newsletter photo'}
                    className="max-h-96 w-full rounded-lg border border-[var(--line)] object-cover"
                  />
                  {s.imageCaption && (
                    <figcaption className="mt-1.5 text-xs italic text-[var(--slate)]">
                      {s.imageCaption}
                    </figcaption>
                  )}
                </figure>
              )}
              {s.body.trim() && (
                <div className="mt-2">
                  <RichContentRenderer content={s.body} className="whitespace-pre-wrap" />
                </div>
              )}
              {s.kind === 'cta' && s.button_text?.trim() && s.button_url?.trim() && /^(https?:\/\/\S+|\/\S*)$/i.test(s.button_url.trim()) && (
                <div className="mt-3">
                  <a
                    href={s.button_url.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center rounded-lg bg-[var(--emerald)] px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                  >
                    {s.button_text.trim()}
                  </a>
                </div>
              )}
            </section>
          ))}
      </article>
    </PortalPage>
  )
}
