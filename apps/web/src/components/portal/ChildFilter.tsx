'use client'

import { useRouter } from 'next/navigation'

/**
 * Child selector dropdown. Shown only for families with more than one child.
 * When changed, navigates to `path` or `${path}?child=${id}` via Next.js `useRouter`.
 * The page reads the choice with `pickChild` from parent-view.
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
  const router = useRouter()

  if (kids.length < 2) return null

  function handleChange(id: string) {
    if (!id) {
      router.push(path)
    } else {
      router.push(`${path}?child=${encodeURIComponent(id)}`)
    }
  }

  return (
    <div className="mb-6 flex items-center gap-2">
      <label htmlFor="portal-child-filter" className="text-sm font-medium text-[var(--navy)]">
        Child:
      </label>
      <select
        id="portal-child-filter"
        aria-label="Filter by child"
        value={selected ?? ''}
        onChange={(e) => handleChange(e.target.value)}
        className="h-9 rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-medium text-[var(--navy)] shadow-xs transition hover:border-[var(--navy)] focus:border-[var(--navy)] focus:outline-hidden focus:ring-1 focus:ring-[var(--navy)]"
      >
        <option value="">All children</option>
        {kids.map((child) => (
          <option key={child.id} value={child.id}>
            {child.first_name}
          </option>
        ))}
      </select>
    </div>
  )
}
