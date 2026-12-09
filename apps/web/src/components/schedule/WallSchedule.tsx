'use client'

import { useMemo, useState } from 'react'
import { CalendarDays, Printer, Users, X } from 'lucide-react'
import {
  buildWallSchedule,
  type WallScheduleView,
  type WallSession,
} from '@/lib/wall-schedule'

// A dedicated, high-contrast wall timetable for posting on classroom walls and staff
// noticeboards. On print we hide every piece of UI chrome and lay the daily blocks
// (Arrival -> Dismissal) across a landscape letter page with strong borders and dark
// text on white — no decorative background colour survives to the printer.
const PRINT_CSS = `
@media print {
  body * { visibility: hidden !important; }
  #wall-schedule-print, #wall-schedule-print * { visibility: visible !important; }
  #wall-schedule-print {
    position: absolute;
    left: 0;
    top: 0;
    width: 100%;
    color: #000 !important;
  }
  #wall-schedule-print .wall-cell,
  #wall-schedule-print .wall-head,
  #wall-schedule-print .wall-rail {
    background: #fff !important;
    border-color: #000 !important;
    color: #000 !important;
  }
  .wall-block { break-inside: avoid; }
  @page { size: letter landscape; margin: 12mm; }
}
`

export type WallScheduleDay = {
  date: string
  /** e.g. "Mon" */
  weekday: string
  /** e.g. "Monday, November 16" */
  label: string
}

export default function WallSchedule({
  sessions,
  days,
  schoolName,
  weekLabel,
}: {
  sessions: WallSession[]
  days: WallScheduleDay[]
  schoolName?: string
  weekLabel?: string
}) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<WallScheduleView>('classroom')
  const firstWithSessions = days.find((d) => sessions.some((s) => s.date === d.date))
  const [date, setDate] = useState<string>(firstWithSessions?.date ?? days[0]?.date ?? '')

  const selectedDay = days.find((d) => d.date === date) ?? days[0]
  const schedule = useMemo(
    () => buildWallSchedule(sessions, { view, date: date || undefined }),
    [sessions, view, date],
  )

  const printedOn = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const viewLabel = view === 'classroom' ? 'Classroom' : 'Staff'
  const columnHeading = view === 'classroom' ? 'Classroom' : 'Staff member'

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3.5 py-2 text-sm font-semibold text-[var(--navy)] shadow-sm transition-colors hover:bg-[var(--bg-soft)]"
      >
        <Printer className="h-4 w-4 text-[var(--emerald-dark)]" />
        Print wall schedule
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Printable wall schedule"
          className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-slate-900/50 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="relative my-6 w-full max-w-6xl rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <style>{PRINT_CSS}</style>

            {/* Chrome — hidden on print */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
              <h2 className="text-lg font-bold text-[var(--navy)]">Wall schedule</h2>
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Schedule type"
                  className="inline-flex overflow-hidden rounded-lg border border-[var(--line)]"
                >
                  {(['classroom', 'staff'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setView(option)}
                      aria-pressed={view === option}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold capitalize transition-colors ${
                        view === option
                          ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'
                          : 'text-[var(--slate)] hover:bg-[var(--bg-soft)]'
                      }`}
                    >
                      {option === 'classroom' ? (
                        <CalendarDays className="h-4 w-4" />
                      ) : (
                        <Users className="h-4 w-4" />
                      )}
                      {option}
                    </button>
                  ))}
                </div>

                <label className="text-sm font-medium">
                  <span className="sr-only">Day</span>
                  <select
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-semibold text-[var(--navy)]"
                  >
                    {days.map((d) => (
                      <option key={d.date} value={d.date}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  onClick={() => window.print()}
                  disabled={schedule.columns.length === 0}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--navy-hover)] disabled:opacity-40"
                >
                  <Printer className="h-4 w-4" />
                  Print wall schedule
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close"
                  className="rounded-md p-1.5 text-[var(--slate)] hover:bg-[var(--bg-soft)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Printable timetable */}
            <div id="wall-schedule-print" className="text-[var(--navy)]">
              <div className="mb-4 border-b-4 border-[var(--navy)] pb-3">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--slate)]">
                  {viewLabel} wall schedule
                </p>
                <h1 className="mt-1 text-3xl font-black leading-tight text-[var(--navy)]">
                  {selectedDay ? selectedDay.label : 'Daily schedule'}
                </h1>
                <p className="mt-1 text-sm font-semibold text-[var(--slate)]">
                  {schoolName ? `${schoolName} · ` : ''}
                  {weekLabel ? `${weekLabel} · ` : ''}Printed {printedOn}
                </p>
              </div>

              {schedule.columns.length === 0 ? (
                <p className="py-10 text-center text-base font-semibold text-[var(--slate)]">
                  No sessions scheduled for this day.
                </p>
              ) : (
                <div className="space-y-5">
                  {schedule.columns.map((column) => (
                    <section
                      key={column.key}
                      className="wall-block overflow-hidden rounded-[13px] border-2 border-[var(--navy)]"
                    >
                      <div className="wall-head flex items-baseline justify-between gap-3 border-b-2 border-[var(--navy)] bg-[var(--bg-soft)] px-4 py-2">
                        <h2 className="text-xl font-black text-[var(--navy)]">{column.label}</h2>
                        <span className="text-xs font-bold uppercase tracking-wide text-[var(--slate)]">
                          {columnHeading}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 divide-y-2 divide-[var(--navy)] sm:grid-cols-5 sm:divide-x-2 sm:divide-y-0">
                        {column.blocks.map((block) => (
                          <div
                            key={block.name}
                            className="wall-cell flex flex-col gap-1 px-3 py-3"
                          >
                            <p className="text-sm font-black uppercase tracking-wide text-[var(--navy)]">
                              {block.name}
                            </p>
                            <p className="text-base font-bold text-[var(--navy)]">
                              {block.timeRange}
                            </p>
                            <p
                              className={`text-sm font-semibold ${
                                block.staff.length
                                  ? 'text-[var(--emerald-dark)]'
                                  : 'text-[var(--slate)]'
                              }`}
                            >
                              {block.staffLabel}
                            </p>
                            {block.empty ? (
                              <p className="text-xs font-medium text-[var(--slate)]">—</p>
                            ) : (
                              <ul className="mt-0.5 space-y-0.5 text-xs font-medium text-[var(--slate)]">
                                {block.sessions.map((session) => (
                                  <li key={session.id} className="leading-snug">
                                    {session.title}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )}

              <p className="mt-5 border-t-2 border-[var(--navy)] pt-2 text-xs font-semibold text-[var(--slate)]">
                Doodlepad · Post by the classroom door. Times follow the school day.
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
