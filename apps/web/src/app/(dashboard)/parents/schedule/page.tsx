import Link from 'next/link'
import { ExternalLink, FileText } from 'lucide-react'
import { PortalPage, EmptyNote, childColor } from '@/components/portal/PortalPage'
import { ChildFilter } from '@/components/portal/ChildFilter'
import { ResourceLinks } from '@/components/LearningResources'
import { getParentBase, loadSessions } from '@/lib/parent-portal-server'
import { pickChild, timeRange } from '@/lib/parent-view'

const dayKey = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(iso))

export default async function ParentSchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string }>
}) {
  const { child: childParam } = await searchParams
  const base = await getParentBase()
  const selected = pickChild(childParam, base.children)
  const now = new Date()
  const sessions = await loadSessions(base, {
    from: now,
    to: new Date(now.getTime() + 14 * 86_400_000),
  })
  const days = new Map<string, typeof sessions>()
  for (const session of sessions) {
    if (selected && !session.student_ids.includes(selected)) continue
    const key = dayKey(session.starts_at, session.timezone)
    days.set(key, [...(days.get(key) ?? []), session])
  }
  const boardOn =
    base.moduleVisibility.curriculum !== false && base.moduleVisibility['curriculum.whiteboard_studio'] !== false
  const todayKey = new Intl.DateTimeFormat('en-CA').format(now)

  return (
    <PortalPage title="Schedule" subtitle="Your children’s sessions for the next two weeks.">
      <ChildFilter path="/parents/schedule" kids={base.children} selected={selected} />
      {days.size === 0 ? (
        <EmptyNote>
          {base.children.length === 0
            ? 'Add your children to see their sessions here.'
            : 'No sessions are scheduled in the next two weeks.'}
        </EmptyNote>
      ) : (
        <div className="divide-y divide-[var(--line)] overflow-hidden rounded-[13px] border border-[var(--line)] bg-white">
          {[...days.entries()].map(([key, items]) => {
            const date = new Date(`${key}T12:00:00`)
            return (
              <section key={key} className="flex gap-3 px-4 py-4 sm:gap-4 sm:px-5">
                <div className="w-12 shrink-0 text-center">
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--slate-light)]">
                    {date.toLocaleDateString('en-GB', { weekday: 'short' })}
                  </p>
                  <p
                    className={`text-xl font-extrabold leading-tight ${key === todayKey ? 'text-amber-800' : 'text-[var(--navy)]'}`}
                  >
                    {date.getDate()}
                  </p>
                </div>
                <ul className="min-w-0 flex-1 space-y-3">
                  {items.map((session) =>
                    session.student_ids
                      .filter((id) => !selected || id === selected)
                      .map((id) => {
                        const index = base.children.findIndex((c) => c.id === id)
                        const child = base.children[index]
                        if (!child) return null
                        const cancelled = session.status === 'cancelled'
                        return (
                          <li key={`${session.id}-${id}`} className="flex gap-3">
                            <span
                              className="w-1 shrink-0 self-stretch rounded"
                              style={{ background: childColor(index) }}
                            />
                            <div className={`min-w-0 flex-1 break-words ${cancelled ? 'opacity-60' : ''}`}>
                              <p className="text-sm font-semibold text-[var(--navy)]">
                                {session.title}
                                {cancelled && (
                                  <span className="ml-2 rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-xs font-bold text-[var(--slate)]">
                                    Cancelled
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-[var(--slate)]">
                                {child.first_name} ·{' '}
                                {timeRange(session.starts_at, session.ends_at, session.timezone)}
                                {session.class_name ? ` · ${session.class_name}` : ''}
                              </p>
                              {boardOn && !cancelled && session.class_id && (
                                <Link
                                  href={`/parents/whiteboard?class=${session.class_id}&session=${session.id}`}
                                  className="mt-2 inline-flex h-11 items-center sm:h-8 rounded-lg border border-[var(--line)] bg-white px-3 text-xs font-bold text-[var(--navy)] hover:bg-[var(--bg-soft)]"
                                >
                                  Join whiteboard
                                </Link>
                              )}
                              {session.assignments?.map((a) => (
                                <Link
                                  key={a.id}
                                  href={`/parents/assignments?child=${child.id}#assignment-${a.id}`}
                                  className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50/80 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors"
                                >
                                  <FileText className="h-3 w-3" />
                                  Assignment: {a.title}
                                </Link>
                              ))}
                              {session.meet_url && !cancelled && (
                                <a
                                  href={session.meet_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-2 inline-flex h-11 items-center gap-2 sm:h-8 rounded-lg bg-emerald-500 px-3 text-xs font-bold text-white shadow-sm hover:bg-emerald-600 transition-colors"
                                >
                                  <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                                  Join Google Meet
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                              {session.resources && session.resources.length > 0 && (
                                <div className="mt-2 w-full">
                                  <ResourceLinks items={session.resources} />
                                </div>
                              )}
                            </div>
                          </li>
                        )
                      }),
                  )}
                </ul>
              </section>
            )
          })}
        </div>
      )}
    </PortalPage>
  )
}
