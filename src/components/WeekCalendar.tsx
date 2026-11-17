import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  clockLabel,
  formatRange,
  hourLabel,
  type CalendarWeek,
  type PlacedEvent,
} from '@/lib/week-calendar'
import { deriveSessionBadges } from '@/lib/virtual-classroom'

const HOUR_HEIGHT = 64
const MIN_EVENT_HEIGHT = 30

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
  today,
  prevHref,
  nextHref,
  todayHref,
  scheduleHref,
  sessionQuery,
  navigationOnly = false,
}: {
  week: CalendarWeek
  today: string
  prevHref: string
  nextHref: string
  todayHref: string
  /** Where to send the operator to add a session. Leave out on the page where sessions are added. */
  scheduleHref?: string
  sessionQuery?: string
  navigationOnly?: boolean
}) {
  const hours = Array.from(
    { length: week.endHour - week.startHour },
    (_, i) => week.startHour + i,
  )
  const gridHeight = hours.length * HOUR_HEIGHT
  const columns = `3.5rem repeat(${week.days.length}, minmax(0, 1fr))`
  const total = week.days.reduce((n, d) => n + d.events.length, 0)
  const showingToday = week.days.some((d) => d.date === today)
  const iconLink =
    'inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--slate)] transition-colors hover:bg-[var(--bg-soft)] hover:text-[var(--navy)]'

  return (
    <section
      aria-label="Weekly schedule"
      className="overflow-hidden rounded-[13px] border border-[var(--line)] bg-white"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3 sm:px-5">
        <h2 className="text-base font-semibold text-[var(--navy)]">
          {formatRange(week.start, week.end)}
        </h2>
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
          <Link href={prevHref} aria-label="Previous week" className={iconLink}>
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <Link href={nextHref} aria-label="Next week" className={iconLink}>
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {!navigationOnly && (
      <>
      {/* Week grid: tablet and desktop */}
      <div className="hidden md:block">
        <div className="grid border-b border-[var(--line)]" style={{ gridTemplateColumns: columns }}>
          <div />
          {week.days.map((d) => {
            const isToday = d.date === today
            return (
              <div key={d.date} className="px-2 py-2.5 text-center">
                <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--slate)]">
                  {d.weekday}
                </p>
                <p
                  aria-current={isToday ? 'date' : undefined}
                  className={`mx-auto mt-0.5 flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold ${isToday ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'text-[var(--navy)]'}`}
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
                className={`absolute right-2 text-[11px] text-[var(--slate-light)] ${i === 0 ? 'translate-y-1' : '-translate-y-1/2'}`}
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
                const tall = height >= 52
                const badges = eventBadges(e)
                return (
                  <Link
                    key={e.id}
                    href={`/sessions?${sessionQuery ? `${sessionQuery}&` : ''}session=${e.id}`}
                    aria-label={describe(e, d.weekday, d.day)}
                    title={describe(e, d.weekday, d.day)}
                    className={`absolute overflow-hidden rounded-md border border-[var(--line)] border-l-[3px] px-2 py-1 transition-colors hover:bg-white ${e.status === 'completed' ? 'border-l-[var(--slate-light)] bg-[var(--bg)] text-[var(--slate)]' : 'border-l-[var(--navy)] bg-[var(--bg-soft)] text-[var(--navy)]'}`}
                    style={{
                      top: top + 1,
                      height: height - 2,
                      left: `calc(${(e.lane / e.lanes) * 100}% + 2px)`,
                      width: `calc(${100 / e.lanes}% - 4px)`,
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
                      <p className="truncate text-xs font-semibold leading-tight">{e.className}</p>
                    </div>
                    {tall && (
                      <>
                        {badges.length > 0 && (
                          <div className="mt-0.5 flex flex-wrap gap-1">
                            {badges.map((b) => (
                              <span
                                key={b.label}
                                className="inline-flex items-center rounded-full px-1.5 py-px text-[9px] font-semibold leading-tight text-white"
                                style={{ backgroundColor: b.color }}
                              >
                                {b.label}
                              </span>
                            ))}
                          </div>
                        )}
                        <p className="truncate text-[11px] leading-tight text-[var(--slate)]">{e.title}</p>
                        <p className="mt-0.5 truncate text-[11px] leading-tight text-[var(--slate)]">
                          {e.lanes > 1
                            ? clockLabel(e.startMin)
                            : `${clockLabel(e.startMin)}–${clockLabel(e.endMin)}${teacherLabel(e.teachers) ? ` · ${teacherLabel(e.teachers)}` : ''}`}
                        </p>
                      </>
                    )}
                  </Link>
                )
              })}
            </div>
          ))}
          {total === 0 && (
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
        {total === 0 ? (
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
                    className={`text-xs font-semibold uppercase tracking-wide ${d.date === today ? 'text-[var(--emerald-dark)]' : 'text-[var(--slate)]'}`}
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
                            className={`block rounded-lg border border-[var(--line)] border-l-[3px] px-3 py-2 ${e.status === 'completed' ? 'border-l-[var(--slate-light)] bg-[var(--bg)] text-[var(--slate)]' : 'border-l-[var(--navy)] bg-[var(--bg-soft)] text-[var(--navy)]'}`}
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
    </section>
  )
}
