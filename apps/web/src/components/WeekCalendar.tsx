import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  clockLabel,
  compactTimeLabel,
  formatRange,
  hourLabel,
  type CalendarWeek,
  type CalendarMonth,
  type PlacedEvent,
} from '@/lib/week-calendar'
import { deriveSessionBadges } from '@/lib/virtual-classroom'

const HOUR_HEIGHT = 38
const MIN_EVENT_HEIGHT = 20

// Subtle timetable pills derived purely from the session's existing title/class text.
function eventBadges(event: PlacedEvent) {
  return deriveSessionBadges(`${event.className} ${event.title}`)
}

function describe(event: PlacedEvent, weekday: string, day: string) {
  const teachers = event.teachers.length ? `, with ${event.teachers.join(', ')}` : ''
  return `${event.className}, ${event.title}, ${weekday} ${day}, ${clockLabel(event.startMin)} to ${clockLabel(event.endMin)}${teachers}`
}

function teacherLabel(teachers: string[]) {
  if (!teachers.length) return ''
  return teachers.length === 1 ? teachers[0] : `${teachers[0]} +${teachers.length - 1}`
}

export default function WeekCalendar({
  week,
  month,
  today,
  calView = 'week',
  prevHref,
  nextHref,
  todayHref,
  weekViewHref,
  monthViewHref,
  scheduleHref,
  sessionQuery,
  navigationOnly = false,
}: {
  week: CalendarWeek
  month?: CalendarMonth
  today: string
  calView?: 'week' | 'month'
  prevHref: string
  nextHref: string
  todayHref: string
  weekViewHref?: string
  monthViewHref?: string
  /** Where to send the operator to add a session. Leave out on the page where sessions are added. */
  scheduleHref?: string
  sessionQuery?: string
  navigationOnly?: boolean
}) {
  const isMonth = calView === 'month'
  const hours = Array.from(
    { length: week.endHour - week.startHour },
    (_, i) => week.startHour + i,
  )
  const gridHeight = hours.length * HOUR_HEIGHT
  const columns = `3rem repeat(${week.days.length}, minmax(0, 1fr))`
  const totalWeekEvents = week.days.reduce((n, d) => n + d.events.length, 0)
  const totalMonthEvents = month?.days.reduce((n, d) => n + d.sessions.length, 0) ?? 0
  const showingToday = isMonth
    ? month?.days.some((d) => d.date === today && d.isCurrentMonth)
    : week.days.some((d) => d.date === today)
  const iconLink =
    'inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--slate)] transition-colors hover:bg-[var(--bg-soft)] hover:text-[var(--navy)]'

  return (
    <section
      aria-label={isMonth ? 'Monthly schedule' : 'Weekly schedule'}
      className="overflow-hidden rounded-[13px] border border-[var(--line)] bg-white"
    >
      {/* Calendar Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-2.5 sm:px-5">
        <div className="flex items-center gap-3">
          <h2 className="text-sm sm:text-base font-semibold text-[var(--navy)]">
            {isMonth ? month?.title || 'Month view' : formatRange(week.start, week.end)}
          </h2>

          {/* Week | Month View Switcher */}
          <div className="flex items-center rounded-lg border border-[var(--line)] bg-slate-100 p-0.5 text-xs font-semibold">
            <Link
              href={weekViewHref || '#'}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                !isMonth
                  ? 'bg-white text-[var(--navy)] shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Week
            </Link>
            <Link
              href={monthViewHref || '#'}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                isMonth
                  ? 'bg-white text-[var(--navy)] shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Month
            </Link>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {showingToday ? (
            <span
              aria-disabled="true"
              className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-semibold text-[var(--slate-light)]"
            >
              Today
            </span>
          ) : (
            <Link
              href={todayHref}
              className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-semibold text-[var(--navy)] transition-colors hover:bg-[var(--bg-soft)]"
            >
              Today
            </Link>
          )}
          <Link
            href={prevHref}
            aria-label={isMonth ? 'Previous month' : 'Previous week'}
            title={isMonth ? 'Previous month' : 'Previous week'}
            className={iconLink}
          >
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <Link
            href={nextHref}
            aria-label={isMonth ? 'Next month' : 'Next week'}
            title={isMonth ? 'Next month' : 'Next week'}
            className={iconLink}
          >
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {!navigationOnly && (
        <>
          {/* MONTH VIEW */}
          {isMonth ? (
            <div>
              {/* Day headers */}
              <div className="grid grid-cols-7 border-b border-[var(--line)] bg-slate-50/80">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((dayName) => (
                  <div
                    key={dayName}
                    className="py-1.5 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500"
                  >
                    {dayName}
                  </div>
                ))}
              </div>

              {/* 7-column month grid */}
              <div className="grid grid-cols-7 gap-px bg-[var(--line)]">
                {month?.days.map((d) => (
                  <div
                    key={d.date}
                    className={`min-h-[66px] max-h-[76px] p-1.5 flex flex-col justify-between transition-colors overflow-hidden ${
                      d.isToday
                        ? 'bg-emerald-50/70'
                        : d.isCurrentMonth
                          ? 'bg-white'
                          : 'bg-slate-50/60 text-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold leading-none ${
                          d.isToday
                            ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)] font-bold ring-1 ring-emerald-500/30'
                            : d.isCurrentMonth
                              ? 'text-[var(--navy)]'
                              : 'text-slate-400'
                        }`}
                      >
                        {d.day}
                      </span>
                      {d.sessions.length > 0 && (
                        <span className="text-[9px] font-semibold text-slate-400 sm:hidden">
                          {d.sessions.length}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 space-y-0.5 flex-1 min-h-0 overflow-hidden">
                      {d.sessions.slice(0, 2).map((s) => (
                        <Link
                          key={s.id}
                          href={`/sessions?${sessionQuery ? `${sessionQuery}&` : ''}session=${s.id}`}
                          title={`${clockLabel(s.startMin)} ${s.className}: ${s.title}`}
                          className={`group flex items-center gap-1 rounded border px-1 py-0.5 text-[10px] leading-tight transition-colors truncate ${
                            s.status === 'completed'
                              ? 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                              : 'border-emerald-200/80 bg-emerald-50/80 text-emerald-950 hover:bg-emerald-100 hover:border-emerald-300'
                          }`}
                        >
                          <span className="shrink-0 font-bold text-[9px] text-emerald-700">
                            {compactTimeLabel(s.startMin)}
                          </span>
                          <span className="truncate font-medium">
                            {s.title || s.className}
                          </span>
                        </Link>
                      ))}
                      {d.sessions.length > 2 && (
                        <p className="text-[9px] font-bold text-slate-400 pl-0.5 leading-none">
                          +{d.sessions.length - 2} more
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {totalMonthEvents === 0 && (
                <div className="px-4 py-8 text-center bg-slate-50/50">
                  <p className="text-sm font-medium text-[var(--navy)]">No sessions scheduled for this month</p>
                  {scheduleHref && (
                    <Link
                      href={scheduleHref}
                      className="mt-1 inline-block text-xs font-semibold text-[var(--navy)] underline underline-offset-2"
                    >
                      Schedule a session
                    </Link>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* WEEK VIEW */
            <>
              {/* Week grid: tablet and desktop */}
              <div className="hidden md:block">
                <div className="grid border-b border-[var(--line)]" style={{ gridTemplateColumns: columns }}>
                  <div />
                  {week.days.map((d) => {
                    const isToday = d.date === today
                    return (
                      <div key={d.date} className="px-1.5 py-1.5 text-center">
                        <p className="text-[10px] font-medium uppercase tracking-wide text-[var(--slate)]">
                          {d.weekday}
                        </p>
                        <p
                          aria-current={isToday ? 'date' : undefined}
                          className={`mx-auto mt-0.5 flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                            isToday ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'text-[var(--navy)]'
                          }`}
                        >
                          {d.day}
                        </p>
                      </div>
                    )
                  })}
                </div>

                <div className="relative grid" style={{ gridTemplateColumns: columns, height: gridHeight }}>
                  <div className="relative">
                    {hours.map((h, i) => (
                      <span
                        key={h}
                        className={`absolute right-1.5 text-[10px] text-[var(--slate-light)] ${
                          i === 0 ? 'translate-y-1' : '-translate-y-1/2'
                        }`}
                        style={{ top: i * HOUR_HEIGHT }}
                      >
                        {hourLabel(h)}
                      </span>
                    ))}
                  </div>
                  {week.days.map((d) => (
                    <div
                      key={d.date}
                      className={`relative border-l border-[var(--line)] ${d.date === today ? 'bg-emerald-50/70' : ''}`}
                    >
                      {hours.map((h, i) => (
                        <div
                          key={h}
                          className="absolute inset-x-0 border-t border-[var(--bg-soft)]"
                          style={{ top: i * HOUR_HEIGHT }}
                          aria-hidden
                        />
                      ))}
                      {d.events.map((e) => {
                        const top = ((e.startMin - week.startHour * 60) / 60) * HOUR_HEIGHT
                        const height = Math.max(((e.endMin - e.startMin) / 60) * HOUR_HEIGHT, MIN_EVENT_HEIGHT)
                        const tall = height >= 32
                        const veryTall = height >= 46
                        const badges = eventBadges(e)
                        return (
                          <Link
                            key={e.id}
                            href={`/sessions?${sessionQuery ? `${sessionQuery}&` : ''}session=${e.id}`}
                            aria-label={describe(e, d.weekday, d.day)}
                            title={describe(e, d.weekday, d.day)}
                            className={`absolute overflow-hidden rounded border border-[var(--line)] border-l-[3px] px-1.5 py-0.5 transition-colors hover:bg-white ${
                              e.status === 'completed'
                                ? 'border-l-[var(--slate-light)] bg-[var(--bg)] text-[var(--slate)]'
                                : 'border-l-[var(--navy)] bg-[var(--bg-soft)] text-[var(--navy)]'
                            }`}
                            style={{
                              top: top + 1,
                              height: height - 2,
                              left: `calc(${(e.lane / e.lanes) * 100}% + 1px)`,
                              width: `calc(${100 / e.lanes}% - 2px)`,
                            }}
                          >
                            <div className="flex items-center gap-1">
                              {badges.map((b) => (
                                <span
                                  key={b.label}
                                  title={b.label}
                                  aria-hidden
                                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: b.color }}
                                />
                              ))}
                              <p className="truncate text-[11px] font-semibold leading-none">{e.className}</p>
                            </div>
                            {tall && (
                              <p className="mt-0.5 truncate text-[10px] leading-tight text-[var(--slate)]">{e.title}</p>
                            )}
                            {veryTall && (
                              <>
                                {badges.length > 0 && (
                                  <div className="mt-0.5 flex flex-wrap gap-0.5">
                                    {badges.map((b) => (
                                      <span
                                        key={b.label}
                                        className="inline-flex items-center rounded-full px-1 py-0 text-[8px] font-semibold leading-tight text-white"
                                        style={{ backgroundColor: b.color }}
                                      >
                                        {b.label}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                <p className="truncate text-[9px] leading-tight text-[var(--slate)]">
                                  {e.lanes > 1
                                    ? clockLabel(e.startMin)
                                    : `${clockLabel(e.startMin)}–${clockLabel(e.endMin)}${
                                        teacherLabel(e.teachers) ? ` · ${teacherLabel(e.teachers)}` : ''
                                      }`}
                                </p>
                              </>
                            )}
                          </Link>
                        )
                      })}
                    </div>
                  ))}
                  {totalWeekEvents === 0 && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="pointer-events-auto rounded-xl bg-white/90 px-5 py-4 text-center">
                        <p className="text-sm font-medium text-[var(--navy)]">No sessions this week</p>
                        {scheduleHref && (
                          <Link
                            href={scheduleHref}
                            className="mt-1 inline-block text-xs font-semibold text-[var(--navy)] underline underline-offset-2"
                          >
                            Schedule a session
                          </Link>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Day list: phones */}
              <div className="md:hidden">
                {totalWeekEvents === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <p className="text-sm font-medium text-[var(--navy)]">No sessions this week</p>
                    {scheduleHref && (
                      <Link
                        href={scheduleHref}
                        className="mt-1 inline-block text-xs font-semibold text-[var(--navy)] underline underline-offset-2"
                      >
                        Schedule a session
                      </Link>
                    )}
                  </div>
                ) : (
                  <ul className="divide-y divide-[var(--line)]">
                    {week.days
                      .filter((d) => d.events.length)
                      .map((d) => (
                        <li key={d.date} className="px-4 py-3">
                          <h3
                            className={`text-xs font-semibold uppercase tracking-wide ${
                              d.date === today ? 'text-[var(--emerald-dark)]' : 'text-[var(--slate)]'
                            }`}
                          >
                            {d.weekday} {d.day}
                            {d.date === today ? ' · Today' : ''}
                          </h3>
                          <ul className="mt-2 space-y-2">
                            {[...d.events]
                              .sort((a, b) => a.startMin - b.startMin)
                              .map((e) => (
                                <li key={e.id}>
                                  <Link
                                    href={`/sessions?${sessionQuery ? `${sessionQuery}&` : ''}session=${e.id}`}
                                    className={`block rounded-lg border border-[var(--line)] border-l-[3px] px-3 py-2 ${
                                      e.status === 'completed'
                                        ? 'border-l-[var(--slate-light)] bg-[var(--bg)] text-[var(--slate)]'
                                        : 'border-l-[var(--navy)] bg-[var(--bg-soft)] text-[var(--navy)]'
                                    }`}
                                  >
                                    <p className="text-sm font-semibold">{e.className}</p>
                                    <p className="text-xs text-[var(--slate)]">{e.title}</p>
                                    {eventBadges(e).length > 0 && (
                                      <div className="mt-1 flex flex-wrap gap-1">
                                        {eventBadges(e).map((b) => (
                                          <span
                                            key={b.label}
                                            className="inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold text-white"
                                            style={{ backgroundColor: b.color }}
                                          >
                                            {b.label}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                    <p className="mt-0.5 text-xs text-[var(--slate)]">
                                      {clockLabel(e.startMin)}–{clockLabel(e.endMin)}
                                      {teacherLabel(e.teachers) ? ` · ${teacherLabel(e.teachers)}` : ''}
                                    </p>
                                  </Link>
                                </li>
                              ))}
                          </ul>
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </>
      )}
    </section>
  )
}
