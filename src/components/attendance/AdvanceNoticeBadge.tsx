'use client'

import { formatAbsenceNoticeBadge, type AdvanceAbsence } from '@/lib/advance-absences'

const TONE_CLASS: Record<'amber' | 'blue' | 'gray', string> = {
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
  gray: 'bg-slate-50 text-slate-600 border-slate-200',
}

/** A compact roll-call badge for a child with an advance absence / late / early notice. */
export function AdvanceNoticeBadge({ notice }: { notice: AdvanceAbsence }) {
  const badge = formatAbsenceNoticeBadge(notice)
  const title = notice.note ? `${badge.label} — ${notice.note}` : badge.label
  return (
    <span
      title={title}
      className={`rounded border px-2 py-0.5 text-xs font-semibold ${TONE_CLASS[badge.tone]}`}
    >
      {badge.label}
    </span>
  )
}
