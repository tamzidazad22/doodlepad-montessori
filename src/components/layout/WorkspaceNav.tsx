'use client'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import type { UserRole } from '@/lib/auth/roles'
import type { ModuleVisibility } from '@/lib/modules'
import { workspaceNavigation, workspaceLinkActive } from '@/lib/navigation'
export function WorkspaceNav({
  role,
  moduleVisibility,
}: {
  role: UserRole
  moduleVisibility: ModuleVisibility
}) {
  const path = usePathname(),
    tab = useSearchParams().get('tab') || ''
  const { links, secondary } = workspaceNavigation(role, path, tab, moduleVisibility)
  if (!links.length) return null
  return (
    <div className="border-b border-[var(--line)] bg-white px-4 md:px-8">
      <nav aria-label="Section navigation" className="flex gap-6 overflow-x-auto">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={workspaceLinkActive(l.href, path, tab) ? 'page' : undefined}
            className={`whitespace-nowrap border-b-2 py-4 text-sm font-medium ${workspaceLinkActive(l.href, path, tab) ? 'border-[var(--emerald)] text-[var(--emerald-dark)]' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
          >
            {l.label}
          </Link>
        ))}
      </nav>
      {secondary.length > 0 && (
        <nav
          aria-label="Planning tools"
          className="flex gap-5 overflow-x-auto border-t border-slate-100"
        >
          {secondary.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={path === l.href ? 'page' : undefined}
              className={`whitespace-nowrap py-3 text-sm ${path === l.href ? 'font-semibold text-[var(--emerald-dark)]' : 'text-slate-500 hover:text-slate-900'}`}
            >
              {l.label}
            </Link>
          ))}
        </nav>
      )}
    </div>
  )
}
