'use client'

import { useId, useMemo, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import {
  LEVEL_LABELS,
  REVISIT_AFTER_DAYS_OPTIONS,
  REVISIT_BELOW_LEVEL_OPTIONS,
  groupRevisitBySkill,
  groupRevisitByStudent,
  revisitRuleText,
  type RevisitRow,
} from '@/lib/gradebook-grid'

const field =
  'rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]'
const btnSecondary =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 text-sm font-semibold text-[var(--navy)] transition-colors hover:bg-[var(--bg-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] focus-visible:ring-offset-2'

const formatDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`)
  return Number.isNaN(d.getTime())
    ? iso
    : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d)
}

const daysAgo = (n: number) => (n === 0 ? 'today' : n === 1 ? '1 day ago' : `${n} days ago`)

const trendText = { up: 'Improving', down: 'Dipped since last time', flat: 'Holding steady', new: 'First check' } as const

/** The "To revisit" list. Opening a row goes through `onAddAttempt`, the grid's own drawer handler. */
export function RevisitQueue({
  rows,
  afterDays,
  belowLevel,
  onChangeAfterDays,
  onChangeBelowLevel,
  onAddAttempt,
  registerButton,
}: {
  rows: RevisitRow[]
  afterDays: number
  belowLevel: number
  onChangeAfterDays: (n: number) => void
  onChangeBelowLevel: (n: number) => void
  onAddAttempt: (studentId: string, skillId: string) => void
  registerButton: (key: string, el: HTMLButtonElement | null) => void
}) {
  const [groupBy, setGroupBy] = useState<'skill' | 'student'>('skill')
  const afterId = useId()
  const belowId = useId()
  const groupId = useId()
  const groups = useMemo(() => (groupBy === 'skill' ? groupRevisitBySkill(rows) : groupRevisitByStudent(rows)), [rows, groupBy])

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor={afterId} className="block text-sm font-semibold text-[var(--navy)]">
            Not assessed in
          </label>
          <select id={afterId} value={afterDays} onChange={(e) => onChangeAfterDays(Number(e.target.value))} className={`${field} mt-1`}>
            {REVISIT_AFTER_DAYS_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n} days
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={belowId} className="block text-sm font-semibold text-[var(--navy)]">
            Level below
          </label>
          <select id={belowId} value={belowLevel} onChange={(e) => onChangeBelowLevel(Number(e.target.value))} className={`${field} mt-1`}>
            {REVISIT_BELOW_LEVEL_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n} ({LEVEL_LABELS[n]})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={groupId} className="block text-sm font-semibold text-[var(--navy)]">
            Group by
          </label>
          <select id={groupId} value={groupBy} onChange={(e) => setGroupBy(e.target.value as 'skill' | 'student')} className={`${field} mt-1`}>
            <option value="skill">Skill</option>
            <option value="student">Student</option>
          </select>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-[12px] border border-[var(--line)] bg-[var(--bg-soft)] p-4">
          <h2 className="text-base font-bold text-[var(--navy)]">Nothing to revisit</h2>
          <p className="mt-1 text-sm text-[var(--slate)]">Nothing to revisit. {revisitRuleText(afterDays, belowLevel)}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => (
            <section key={group.key} aria-label={group.title} className="rounded-[12px] border border-[var(--line)] bg-white">
              <h3 className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-sm font-bold text-[var(--navy)]">
                <span>
                  {group.title}
                  {group.subtitle && <span className="ml-2 text-xs font-normal text-[var(--slate)]">{group.subtitle}</span>}
                </span>
                <span className="text-xs font-semibold text-[var(--slate)]">{group.rows.length} to revisit</span>
              </h3>
              <ul className="divide-y divide-[var(--line)]">
                {group.rows.map((row) => (
                  <li key={`${row.studentId}:${row.skillId}`} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--navy)]">
                        {groupBy === 'skill' ? row.studentName : row.skillName}
                        {groupBy === 'student' && row.subject && <span className="ml-2 text-xs font-normal text-[var(--slate)]">{row.subject}</span>}
                      </p>
                      <p className="text-sm text-slate-700">
                        {row.latestLevel} {LEVEL_LABELS[row.latestLevel]}
                        <span className="text-[var(--slate)]">
                          {' '}
                          · {trendText[row.trend]} · {row.attempts} {row.attempts === 1 ? 'attempt' : 'attempts'}
                        </span>
                      </p>
                      <p className="text-xs text-[var(--slate)]">
                        Last assessed {formatDate(row.lastAssessedOn)} ({daysAgo(row.daysSince)})
                      </p>
                    </div>
                    <button
                      type="button"
                      ref={(el) => registerButton(`${row.studentId}:${row.skillId}`, el)}
                      onClick={() => onAddAttempt(row.studentId, row.skillId)}
                      aria-label={`Add another attempt for ${row.studentName} on ${row.skillName}`}
                      className={btnSecondary}
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Add another attempt
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
