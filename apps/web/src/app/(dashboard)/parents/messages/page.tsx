import ChatWorkspace from '@/components/messaging/ChatWorkspace'
import { EmptyNote } from '@/components/portal/PortalPage'
import { ChildFilter } from '@/components/portal/ChildFilter'
import { pickChild } from '@/lib/parent-view'
import { getParentBase, loadAnnouncements } from '@/lib/parent-portal-server'
import { visibleToClasses } from '@/lib/announcements'
import { RichContentRenderer } from '@/components/ui/RichContentRenderer'

export default async function ParentMessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string }>
}) {
  const { child: childParam } = await searchParams
  const base = await getParentBase()
  const selected = pickChild(childParam, base.children)
  const allAnnouncements = await loadAnnouncements(base)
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
                <RichContentRenderer content={a.body} />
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
