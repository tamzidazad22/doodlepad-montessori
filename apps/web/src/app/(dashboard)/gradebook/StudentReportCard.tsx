'use client'

import { useId, useMemo, useState } from 'react'
import { ExternalLink, Printer } from 'lucide-react'
import { evidenceFileUrl, evidenceKind, type EvidenceItem, type MasteryLevel } from '@/lib/gradebook'
import type { GradebookGrid } from '@/lib/gradebook-grid'
import { REPORT_LEVEL_LABELS, attemptHistoryText, levelDistribution, overallMasteryPercent } from '@/lib/gradebook-report-card'

const LEVELS: MasteryLevel[] = [0, 1, 2, 3, 4]

const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--navy-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] focus-visible:ring-offset-2'
const btnSecondary =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 text-sm font-semibold text-[var(--navy)] transition-colors hover:bg-[var(--bg-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] focus-visible:ring-offset-2'
const field =
  'w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]'

// Level badges: text label always shown, colour only reinforces it.
const badgeTone: Record<MasteryLevel, string> = {
  0: 'border-[var(--line)] bg-white text-slate-700',
  1: 'border-slate-300 bg-[var(--bg-soft)] text-slate-700',
  2: 'border-amber-200 bg-amber-50 text-amber-900',
  3: 'border-emerald-200 bg-[var(--emerald-tint)] text-emerald-900',
  4: 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-emerald-900',
}
const barTone: Record<MasteryLevel, string> = {
  0: 'bg-slate-300',
  1: 'bg-slate-400',
  2: 'bg-amber-400',
  3: 'bg-emerald-400',
  4: 'bg-[var(--emerald)]',
}

// On paper only the report card shows: the sidebar, nav, copilot and action buttons are hidden.
const PRINT_CSS = `
@media print {
  body * { visibility: hidden !important; }
  #report-card-print, #report-card-print * { visibility: visible !important; }
  #report-card-print { position: absolute; left: 0; top: 0; width: 100%; padding: 0 6mm; background: #fff; }
  #report-card-print .report-no-print { display: none !important; }
  #report-card-print .report-print-only { display: block !important; }
  #report-card-print .report-skill, #report-card-print .report-summary { break-inside: avoid; }
  #report-card-print textarea { border: 1px solid #cbd5e1; }
  @page { size: auto; margin: 14mm; }
}
`

const fmt = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`)
  return Number.isNaN(d.getTime())
    ? iso
    : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d)
}

function EvidenceGallery({ items }: { items: EvidenceItem[] }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-2" aria-label="Attached work">
      {items.map((item, i) => {
        const title = item.title || (item.file_id ? 'Attached work' : item.url ?? 'Link')
        const kind = evidenceKind({ name: item.title, url: item.url, fileId: item.file_id })
        const href = item.file_id ? evidenceFileUrl(item.file_id) : item.url
        return (
          <li key={item.file_id ?? item.url ?? i} className="w-28">
            {kind === 'image' && item.file_id ? (
              <a href={href} target="_blank" rel="noreferrer" className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`${evidenceFileUrl(item.file_id)}?preview=1`}
                  alt={`Work sample: ${title}`}
                  loading="lazy"
                  className="h-24 w-28 rounded-lg border border-[var(--line)] object-cover"
                />
              </a>
            ) : null}
            {href && (
              <a href={href} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-1 text-xs font-semibold text-[var(--navy)] underline underline-offset-2">
                <span className="truncate">{title}</span>
                <ExternalLink className="h-3 w-3 shrink-0 report-no-print" aria-hidden="true" />
              </a>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function StudentReportCard({
  grid,
  className,
  schoolName,
  studentId,
  onStudentChange,
  onAssess,
}: {
  grid: GradebookGrid
  className: string
  schoolName: string
  studentId: string
  onStudentChange: (id: string) => void
  /** Opens the grading drawer for this student and skill. */
  onAssess: (studentId: string, skillId: string) => void
}) {
  const selectId = useId()
  const narrativeId = useId()
  // Narrative comments are kept in this browser session only; there is no stored field for them yet.
  const [narratives, setNarratives] = useState<Record<string, string>>({})
  const [today] = useState(() => new Date().toISOString().slice(0, 10))

  const row = grid.rows.find((r) => r.student.id === studentId) ?? grid.rows[0]
  const levels = useMemo(() => (row ? row.cells.map((c) => c.level) : []), [row])
  const dist = useMemo(() => levelDistribution(levels), [levels])
  const percent = overallMasteryPercent(levels)
  const narrative = row ? narratives[row.student.id] ?? '' : ''

  if (!row) return null

  return (
    <div className="space-y-5 p-4">
      <style>{PRINT_CSS}</style>
      <div className="report-no-print flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-[14rem] flex-1">
          <label htmlFor={selectId} className="text-sm font-semibold text-[var(--navy)]">
            Student
          </label>
          <select id={selectId} value={row.student.id} onChange={(e) => onStudentChange(e.target.value)} className={`${field} mt-1`}>
            {grid.rows.map((r) => (
              <option key={r.student.id} value={r.student.id}>
                {r.student.name}
              </option>
            ))}
          </select>
        </div>
        <button type="button" onClick={() => window.print()} className={btnPrimary}>
          <Printer className="h-4 w-4" aria-hidden="true" />
          Print Report Card
        </button>
      </div>

      <div id="report-card-print" className="space-y-5">
        <header className="report-print-only hidden border-b border-[var(--line)] pb-3">
          <p className="text-lg font-bold text-[var(--navy)]">{schoolName}</p>
          <p className="text-sm text-slate-700">Mastery report card, {fmt(today)}</p>
        </header>

        <section aria-label="Mastery summary" className="report-summary rounded-[12px] border border-[var(--line)] bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-[var(--navy)]">{row.student.name}</h2>
              <p className="text-sm text-[var(--slate)]">
                {className} &middot; {fmt(today)}
                {schoolName ? ` · ${schoolName}` : ''}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--slate)]">Overall Mastery</p>
              <p className="text-3xl font-bold text-[var(--navy)]">{percent}%</p>
              <p className="text-xs text-[var(--slate)]">of skills at Mastered or Extending</p>
            </div>
          </div>
          <div
            role="img"
            aria-label={`Mastery distribution: ${LEVELS.map((l) => `${dist[l]} ${REPORT_LEVEL_LABELS[l]}`).join(', ')}`}
            className="mt-4 flex h-3 overflow-hidden rounded-full bg-[var(--bg-soft)]"
          >
            {LEVELS.filter((l) => dist[l] > 0).map((l) => (
              <span key={l} className={barTone[l]} style={{ width: `${(dist[l] / levels.length) * 100}%` }} />
            ))}
          </div>
          <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {LEVELS.map((l) => (
              <li key={l} className={`rounded-lg border px-2 py-1.5 text-xs font-semibold ${badgeTone[l]}`}>
                <span className="block text-base">{dist[l]}</span>
                {l} {REPORT_LEVEL_LABELS[l]}
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="Skills breakdown" className="space-y-3">
          <h3 className="text-base font-bold text-[var(--navy)]">Skills</h3>
          {grid.skills.map((skill, i) => {
            const cell = row.cells[i]
            const level = cell.level
            const notes = cell.scores.filter((s) => s.note)
            const evidence = cell.scores.flatMap((s) => s.evidence ?? [])
            return (
              <article key={skill.id} className="report-skill rounded-[12px] border border-[var(--line)] bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="font-semibold text-[var(--navy)]">{skill.name}</h4>
                    {skill.subject && <p className="text-xs text-[var(--slate)]">{skill.subject}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${badgeTone[level ?? 0]}`}>
                      {level === null ? 'Not yet assessed' : `Level ${level}: ${REPORT_LEVEL_LABELS[level]}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => onAssess(row.student.id, skill.id)}
                      aria-label={`${level === null ? 'Assess' : 'Reassess'} ${row.student.name} on ${skill.name}`}
                      className={`${btnSecondary} report-no-print`}
                    >
                      {level === null ? 'Assess' : 'Reassess'}
                    </button>
                  </div>
                </div>
                {cell.scores.length > 0 && <p className="mt-2 text-sm text-slate-700">{attemptHistoryText(cell.scores, fmt)}</p>}
                {notes.length > 0 && (
                  <ul className="mt-2 space-y-1" aria-label="Notes">
                    {notes.map((s) => (
                      <li key={s.id} className="whitespace-pre-wrap rounded-lg bg-[var(--bg-soft)] px-3 py-2 text-sm text-slate-700">
                        <span className="text-xs font-semibold text-[var(--slate)]">Attempt {s.attempt}: </span>
                        {s.note}
                      </li>
                    ))}
                  </ul>
                )}
                {evidence.length > 0 && <EvidenceGallery items={evidence} />}
              </article>
            )
          })}
        </section>

        <section aria-label="Guardian term narrative" className="report-summary rounded-[12px] border border-[var(--line)] bg-white p-5">
          <label htmlFor={narrativeId} className="text-base font-bold text-[var(--navy)]">
            Guardian Term Narrative
          </label>
          <p className="report-no-print mt-1 text-xs text-[var(--slate)]">
            Overall comments for {row.student.name}&apos;s family. Not saved yet: this text stays on this page until you print it.
          </p>
          <textarea
            id={narrativeId}
            value={narrative}
            rows={5}
            onChange={(e) => setNarratives((n) => ({ ...n, [row.student.id]: e.target.value }))}
            className={`${field} mt-2`}
          />
        </section>
      </div>
    </div>
  )
}
