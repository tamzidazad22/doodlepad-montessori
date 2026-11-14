import ChatWorkspace from '@/components/messaging/ChatWorkspace'
import { EmptyNote } from '@/components/portal/PortalPage'
import { ChildFilter } from '@/components/portal/ChildFilter'
import { pickChild } from '@/lib/parent-view'
import { getParentBase, loadAnnouncements, loadUpdates } from '@/lib/parent-portal-server'
import { label } from '@/lib/learning-workflow'
import { visibleToClasses } from '@/lib/announcements'

export default async function ParentMessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string }>
}) {
  const { child: childParam } = await searchParams
  const base = await getParentBase()
  const selected = pickChild(childParam, base.children)
  const [allUpdates, allAnnouncements] = await Promise.all([
    loadUpdates(base),
    loadAnnouncements(base),
  ])
  // With a child chosen, class announcements show only for that child's classes.
  const className = new Map(base.classes.map((c) => [c.id, c.name]))
  const announcements = selected
    ? allAnnouncements.filter((a) =>
        visibleToClasses(
          a,
          base.classes.filter((c) => c.studentIds.includes(selected)).map((c) => c.id),
        ),
      )
    : allAnnouncements
  const updates = selected ? allUpdates.filter((u) => u.student_id === selected) : allUpdates
  const nameOf = (id: string) =>
    base.children.find((c) => c.id === id)?.first_name ?? 'Your learner'

  const announcementsSlot = (
    <div>
      <ChildFilter path="/parents/messages" kids={base.children} selected={selected} />
      <section aria-labelledby="school-heading">
        <h2 id="school-heading" className="mb-3 text-lg font-extrabold text-[var(--navy)]">
          From the school
        </h2>
        {selected && (
          <p className="-mt-1 mb-3 text-xs text-[var(--slate)]">
            Showing school announcements and those for this child’s class.
          </p>
        )}
        {announcements.length === 0 ? (
          <EmptyNote>No announcements yet.</EmptyNote>
        ) : (
          <div className="divide-y divide-[var(--line)] overflow-hidden rounded-[13px] border border-[var(--line)] bg-white">
            {announcements.map((a) => (
              <article key={a.id} className={`px-5 py-4 ${a.is_pinned ? 'bg-amber-50' : ''}`}>
                <h3 className="text-sm font-bold text-[var(--navy)]">
                  {a.title}
                  {a.class_id && className.get(a.class_id as string) && (
                    <span className="ml-2 rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-xs font-bold text-[var(--slate)]">
                      {className.get(a.class_id as string)}
                    </span>
                  )}
                  {a.is_pinned && (
                    <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                      Important
                    </span>
                  )}
                </h3>
                <p className="mt-1 whitespace-pre-line text-sm leading-6 text-[var(--slate)]">
                  {a.body}
                </p>
                <p className="mt-1.5 text-xs text-[var(--slate-light)]">
                  {new Date(a.created_at).toLocaleDateString('en-GB', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="teachers-heading" className="mt-10">
        <h2 id="teachers-heading" className="mb-3 text-lg font-extrabold text-[var(--navy)]">
          Learning updates
        </h2>
        {updates.length === 0 ? (
          <EmptyNote>
            {selected
              ? `No updates for ${nameOf(selected)} yet.`
              : 'Your teachers will share learning updates here.'}
          </EmptyNote>
        ) : (
          <div className="divide-y divide-[var(--line)] overflow-hidden rounded-[13px] border border-[var(--line)] bg-white">
            {updates.map((u) => (
              <article key={u.id} className="px-5 py-4">
                <p className="text-xs text-[var(--slate)]">
                  {nameOf(u.student_id)} ·{' '}
                  {new Date(u.published_at).toLocaleDateString('en-GB', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </p>
                <h3 className="mt-0.5 text-sm font-bold text-[var(--navy)]">{u.title}</h3>
                <p className="mt-1 whitespace-pre-line text-sm leading-6 text-[var(--slate)]">
                  {u.body}
                </p>
                <p className="mt-2 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-[var(--bg-soft)] px-2.5 py-0.5 font-semibold text-[var(--slate)]">
                    Activity {label(u.completion)}
                  </span>
                  {u.understanding !== 'not_observed' && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-semibold ${u.understanding === 'secure' ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'bg-amber-100 text-amber-900'}`}
                    >
                      Understanding {label(u.understanding)}
                    </span>
                  )}
                </p>
                {u.goals.length > 0 && (
                  <p className="mt-2 text-xs text-[var(--slate)]">Goals: {u.goals.join(' · ')}</p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )

  return (
    <ChatWorkspace
      role="parent"
      title="Messages"
      subtitle="Talk with your children’s guides and keep up with school news."
      announcementsSlot={announcementsSlot}
    />
  )
}
