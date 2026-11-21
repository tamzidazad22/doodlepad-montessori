'use client'

import { useId, useState } from 'react'
import { bannerModel } from '@/lib/weekly-theme-view'
import type { WeeklyTheme } from '@/lib/weekly-theme'

/**
 * The school's weekly inquiry question, with its summary and per-subject focus. Presentational:
 * the page loads the theme (see loadCurrentTheme) and passes it in. Renders nothing without a theme.
 */
export default function WeeklyThemeBanner({
  theme,
  compact = false,
}: {
  theme: WeeklyTheme | null | undefined
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const headingId = useId()
  const summaryId = useId()
  const model = bannerModel(theme)
  if (!model) return null

  const clamp = model.summaryIsLong && !open
  return (
    <section
      aria-labelledby={headingId}
      className={`min-w-0 rounded-[12px] border border-[var(--line)] bg-white shadow-sm ${compact ? 'p-4' : 'p-5'}`}
    >
      <p id={headingId} className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--slate)]">
        {model.title}
      </p>
      <h2 className={`mt-1 break-words font-extrabold text-[var(--navy)] ${compact ? 'text-base' : 'text-xl'}`}>
        {model.question}
      </h2>
      {model.summary && (
        <div className="mt-2">
          <p
            id={summaryId}
            className={`whitespace-pre-line break-words text-sm leading-6 text-slate-600 ${clamp ? 'line-clamp-3' : ''}`}
          >
            {model.summary}
          </p>
          {model.summaryIsLong && (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-controls={summaryId}
              className="mt-1 rounded-[8px] px-1 py-1 text-sm font-semibold text-[var(--emerald-dark)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
            >
              {open ? 'Show less' : 'Read more'}
            </button>
          )}
        </div>
      )}
      {model.items.length > 0 && (
        <ul aria-label="Focus by subject" className={`mt-3 grid gap-2 ${compact ? '' : 'sm:grid-cols-2'}`}>
          {model.items.map((item) => (
            <li key={item.subject} className="min-w-0 rounded-[10px] bg-[var(--bg-soft)] px-3 py-2">
              <span className="block text-xs font-bold text-[var(--navy)]">{item.subject}</span>
              {item.focus && <span className="block break-words text-sm text-slate-600">{item.focus}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
