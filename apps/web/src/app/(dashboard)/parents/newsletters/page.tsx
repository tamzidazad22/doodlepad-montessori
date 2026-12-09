import Link from 'next/link'
import { PortalPage } from '@/components/portal/PortalPage'
import { getParentBase } from '@/lib/parent-portal-server'
import { loadParentNewsletters } from '@/lib/parent-newsletters-server'
import { formatRange } from '@/lib/week-calendar'

export default async function ParentNewslettersPage() {
  const base = await getParentBase()
  const names = new Map(base.classes.map((c) => [c.id, c.name]))
  const newsletters = base.moduleVisibility.communication ? await loadParentNewsletters(base) : []

  return (
    <PortalPage title="Newsletters" subtitle="Updates from your child's school about what we have been learning.">
      {!base.moduleVisibility.communication ? (
        <p className="rounded-[12px] border border-[var(--line)] bg-white p-5 text-sm text-[var(--slate)]">
          Newsletters are not turned on for your school.
        </p>
      ) : newsletters.length === 0 ? (
        <p className="rounded-[12px] border border-[var(--line)] bg-white p-5 text-sm text-[var(--slate)]">
          No newsletters yet. When your school sends one, you will find it here.
        </p>
      ) : (
        <ul className="space-y-3">
          {newsletters.map((n) => (
            <li key={n.id}>
              <Link
                href={`/parents/newsletters/${n.id}`}
                className="block rounded-[12px] border border-[var(--line)] bg-white p-4 hover:bg-[var(--bg-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] sm:p-5"
              >
                <span className="block break-words text-base font-bold text-[var(--navy)]">{n.title}</span>
                <span className="mt-1 block text-sm text-[var(--slate)]">
                  {formatRange(n.date_from, n.date_to)} · {n.class_id ? (names.get(n.class_id) ?? 'Your class') : 'Whole school'}
                </span>
                {n.sent_at && (
                  <span className="mt-1 block text-xs text-[var(--slate)]">
                    Sent {new Date(n.sent_at).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </PortalPage>
  )
}
