'use client'

import { useId, useState, type ReactNode } from 'react'
import { bannerModel } from '@/lib/weekly-theme-view'
import type { WeeklyTheme } from '@/lib/weekly-theme'

const richClasses =
  'break-words text-sm leading-6 text-slate-600 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p+p]:mt-2 [&_a]:font-semibold [&_a]:text-[var(--emerald-dark)] [&_a]:underline [&_h2]:font-bold [&_h2]:text-[var(--navy)] [&_h3]:font-bold [&_h3]:text-[var(--navy)]'

/**
 * The weekly inquiry question with its thumbnail, description, attachments and subjects.
 * Presentational: the page loads the theme (see loadCurrentTheme) and passes it in. Renders
 * nothing without a theme. `children` is an optional row at the bottom (the theme page puts Edit there).
 */
export default function WeeklyThemeBanner({
  theme,
  compact = false,
  children,
}: {
  theme: WeeklyTheme | null | undefined
  compact?: boolean
  children?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const headingId = useId()
  const descriptionId = useId()
  const model = bannerModel(theme)
  if (!model) return null

  const clamp = model.summaryIsLong && !open
  return (
    <section
      aria-labelledby={headingId}
      className={`min-w-0 overflow-hidden rounded-[12px] border border-[var(--line)] bg-white shadow-sm`}
    >
      {model.thumbnailUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed storage URL
        <img
          src={model.thumbnailUrl}
          alt=""
          className={`w-full bg-[var(--bg-soft)] object-cover ${compact ? 'max-h-32' : 'max-h-56'}`}
        />
      )}
      <div className={compact ? 'p-4' : 'p-5'}>
        <p id={headingId} className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--slate)]">
          {model.title}
        </p>
        <h2 className={`mt-1 break-words font-extrabold text-[var(--navy)] ${compact ? 'text-base' : 'text-xl'}`}>
          {model.question}
        </h2>
        {model.descriptionHtml && (
          <div className="mt-2">
            <div
              id={descriptionId}
              className={`${richClasses} ${clamp ? 'line-clamp-3' : ''}`}
              // Sanitized by bannerModel (allowlist tags, safe links only).
              dangerouslySetInnerHTML={{ __html: model.descriptionHtml }}
            />
            {model.summaryIsLong && (
              <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                aria-controls={descriptionId}
                className="mt-1 rounded-[8px] px-1 py-1 text-sm font-semibold text-[var(--emerald-dark)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
              >
                {open ? 'Show less' : 'Read more'}
              </button>
            )}
          </div>
        )}
        {model.attachments.length > 0 && (
          <ul aria-label="Attachments" className="mt-3 flex flex-wrap gap-2">
            {model.attachments.map((file) => (
              <li key={file.url}>
                <a
                  href={file.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-full items-center gap-1 rounded-[8px] border border-[var(--line)] px-2.5 py-1.5 text-sm font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
                >
                  <span className="truncate">{file.name}</span>
                  {file.size && <span className="shrink-0 text-xs font-normal text-[var(--slate)]">{file.size}</span>}
                </a>
              </li>
            ))}
          </ul>
        )}
        {model.items.length > 0 && (
          <ul aria-label="Subjects" className="mt-3 flex flex-wrap gap-2">
            {model.items.map((item) => (
              <li
                key={item.subject}
                title={item.focus || undefined}
                className="rounded-full bg-[var(--bg-soft)] px-3 py-1 text-xs font-semibold text-[var(--navy)]"
              >
                {item.subject}
              </li>
            ))}
          </ul>
        )}
        {children}
      </div>
    </section>
  )
}
