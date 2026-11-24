'use client'

import { useState } from 'react'
import { Check, ChevronRight, Pencil } from 'lucide-react'
import type { StaffTimesheet, TimeEntry } from '@/lib/timesheets'
import {
  formatHours,
  formatMoney,
  getStatusView,
  type TimesheetFlag,
} from '@/lib/timesheet-view'

interface TimesheetRowProps {
  timesheet: StaffTimesheet
  flags: TimesheetFlag[]
  entries: TimeEntry[]
  rate: number
  expanded: boolean
  onToggle: () => void
  onRateChange: (rate: number) => void
  onToggleApprove: () => void
  onFix?: () => void
}

const toneDot = {
  amber: 'bg-amber-500',
  emerald: 'bg-[var(--emerald)]',
  slate: 'bg-slate-400',
} as const

const categoryLabel: Record<string, string> = {
  teaching: 'Teaching',
  prep: 'Prep',
  meeting: 'Meeting',
  field_trip: 'Field trip',
}

function formatEntryDate(date: string) {
  const parsed = new Date(`${date}T00:00:00`)
  if (isNaN(parsed.getTime())) return date
  return parsed.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

export default function TimesheetRow({
  timesheet,
  flags,
  entries,
  rate,
  expanded,
  onToggle,
  onRateChange,
  onToggleApprove,
  onFix,
}: TimesheetRowProps) {
  const [editingRate, setEditingRate] = useState(false)
  const [rateDraft, setRateDraft] = useState(String(rate))
  const status = getStatusView(timesheet.status)
  const isApproved = timesheet.status === 'approved'
  const isExported = timesheet.status === 'exported'
  const panelId = `timesheet-detail-${timesheet.staffId}`
  const otherHours = (timesheet.prepHours || 0) + (timesheet.meetingHours || 0) + (timesheet.fieldTripHours || 0)

  const commitRate = () => {
    const next = parseFloat(rateDraft)
    if (!isNaN(next) && next > 0) onRateChange(next)
    else setRateDraft(String(rate))
    setEditingRate(false)
  }

  return (
    <li className="border-b border-[var(--line)] last:border-b-0">
      <div className="flex items-start">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={panelId}
          className="grid min-w-0 flex-1 grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--emerald)] sm:grid-cols-[1fr_11rem_8rem]"
        >
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <ChevronRight
              aria-hidden="true"
              className={`h-4 w-4 shrink-0 text-[var(--slate-light)] transition-transform ${expanded ? 'rotate-90' : ''}`}
            />
            <span className="truncate font-semibold text-[var(--navy)]">{timesheet.staffName}</span>
            {flags.map((flag) => (
              <span
                key={flag.key}
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                  flag.key === 'clocked_in' ? 'bg-slate-100 text-slate-700' : 'bg-amber-50 text-amber-800'
                }`}
              >
                {flag.label}
              </span>
            ))}
          </span>
          <span className="inline-flex items-center gap-2 text-sm text-[var(--navy)] sm:order-3">
            <span aria-hidden="true" className={`h-2 w-2 rounded-full ${toneDot[status.tone]}`} />
            {status.label}
          </span>
          <span className="col-span-2 pl-6 text-sm text-[var(--slate)] sm:order-2 sm:col-span-1 sm:pl-0 sm:text-[var(--navy)]">
            {formatHours(timesheet.totalHours)} · {formatMoney(timesheet.grossPay)}
          </span>
        </button>
        {onFix && (
          <button
            type="button"
            onClick={onFix}
            className="mr-4 mt-3.5 shrink-0 text-sm font-medium text-[var(--navy)] underline underline-offset-2 hover:text-[var(--emerald-dark)]"
            aria-label={`Fix missing clock-out for ${timesheet.staffName}`}
          >
            Fix
          </button>
        )}
      </div>

      {expanded && (
        <div id={panelId} className="space-y-4 bg-[var(--bg-soft)] px-4 py-4 sm:pl-10">
          <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <div>
              <dt className="text-xs text-[var(--slate)]">Teaching</dt>
              <dd className="font-medium text-[var(--navy)]">{formatHours(timesheet.teachingHours || 0)}</dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--slate)]">Prep and other</dt>
              <dd className="font-medium text-[var(--navy)]">{formatHours(otherHours)}</dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--slate)]">Overtime</dt>
              <dd className="font-medium text-[var(--navy)]">{formatHours(timesheet.overtimeHours || 0)}</dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--slate)]">Hourly rate</dt>
              <dd className="font-medium text-[var(--navy)]">
                {editingRate ? (
                  <span className="inline-flex items-center gap-1">
                    $
                    <input
                      type="number"
                      min="1"
                      step="0.5"
                      autoFocus
                      value={rateDraft}
                      onChange={(e) => setRateDraft(e.target.value)}
                      onBlur={commitRate}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRate()
                        if (e.key === 'Escape') {
                          setRateDraft(String(rate))
                          setEditingRate(false)
                        }
                      }}
                      className="w-20 rounded border border-[var(--line)] bg-white px-1.5 py-0.5 text-sm"
                      aria-label={`Hourly rate for ${timesheet.staffName}`}
                    />
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    {formatMoney(rate)}/hr
                    <button
                      type="button"
                      onClick={() => {
                        setRateDraft(String(rate))
                        setEditingRate(true)
                      }}
                      className="rounded p-1 text-[var(--slate)] hover:bg-white hover:text-[var(--navy)]"
                      aria-label={`Edit hourly rate for ${timesheet.staffName}`}
                    >
                      <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                    </button>
                  </span>
                )}
              </dd>
            </div>
          </dl>

          {entries.length > 0 ? (
            <ul className="divide-y divide-[var(--line)] rounded-lg border border-[var(--line)] bg-white text-sm">
              {entries.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-3 py-2">
                  <span className="text-[var(--navy)]">
                    {formatEntryDate(entry.date)} · {categoryLabel[entry.category] || entry.category}
                    {entry.notes ? <span className="text-[var(--slate)]"> · {entry.notes}</span> : null}
                  </span>
                  <span className="font-medium text-[var(--navy)]">{formatHours(entry.hours)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[var(--slate)]">No hours logged in this period.</p>
          )}

          {!isExported && (
            <div>
              {isApproved ? (
                <button
                  type="button"
                  onClick={onToggleApprove}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--emerald-dark)] hover:underline"
                >
                  <Check aria-hidden="true" className="h-4 w-4" />
                  Approved. Reopen
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onToggleApprove}
                  className="rounded-md bg-[var(--navy)] px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-[var(--navy)]/90"
                >
                  Approve
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  )
}
