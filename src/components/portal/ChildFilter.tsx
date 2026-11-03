import Link from 'next/link'
import { childColor } from '@/components/portal/PortalPage'

/**
 * "All children" plus one chip per child, as plain links to `?child=<id>`. Shown only for
 * families with more than one child. The page reads the choice with `pickChild` from parent-view.
 */
export function ChildFilter({
  path,
  kids,
  selected,
}: {
  path: string
  kids: { id: string; first_name: string }[]
  selected: string | null
}) {
  if (kids.length < 2) return null
  const chip = (active: boolean) =>
    `inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-semibold ${
      active
        ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
        : 'border-[var(--line)] bg-white text-[var(--slate)] hover:bg-[var(--bg-soft)]'
    }`
  return (
    <nav aria-label="Show" className="mb-6 flex flex-wrap gap-2">
      <Link
        href={path}
        aria-current={selected === null ? 'page' : undefined}
        className={chip(selected === null)}
      >
        All children
      </Link>
      {kids.map((child, index) => (
        <Link
          key={child.id}
          href={`${path}?child=${child.id}`}
          aria-current={selected === child.id ? 'page' : undefined}
          className={chip(selected === child.id)}
        >
          <span
            aria-hidden
            className="h-2 w-2 rounded-full"
            style={{ background: childColor(index) }}
          />
          {child.first_name}
        </Link>
      ))}
    </nav>
  )
}
