'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams, useRouter } from 'next/navigation'
import {
  LayoutDashboard,
  BookOpen,
  Users,
  Calendar,
  MessageSquare,
  LogOut,
  Settings,
  FileText,
  Menu,
  X,
  TrendingUp,
  CreditCard,
  Clock,
  DollarSign,
  Camera,
  ShieldCheck,
} from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { createClient } from '@/lib/supabase/client'
import type { UserRole } from '@/lib/auth/roles'
import { DEFAULT_MODULE_VISIBILITY, detectArchetype, type ModuleVisibility } from '@/lib/modules'
import { filterNavigationByModules, navigationSection, primaryNavigation } from '@/lib/navigation'
import { getArchetypePillLabel } from '@/lib/archetype-taxonomy'
import { areaForPath, badgeText, type Badges } from '@/lib/badges'

const icons = {
  home: LayoutDashboard,
  attendance: Clock,
  work: FileText,
  people: Users,
  forms: FileText,
  classes: Users,
  teaching: BookOpen,
  curriculum: BookOpen,
  schedule: Calendar,
  progress: TrendingUp,
  announcements: MessageSquare,
  messages: MessageSquare,
  billing: CreditCard,
  payroll: DollarSign,
  settings: Settings,
  roles: ShieldCheck,
  account: Settings,
  family: Users,
  feed: Camera,
  planning: BookOpen,
  learning: BookOpen,
  today: LayoutDashboard,
}

export function Sidebar({
  role,
  moduleVisibility = DEFAULT_MODULE_VISIBILITY,
}: {
  role: UserRole
  moduleVisibility?: ModuleVisibility
}) {
  const path = usePathname(),
    tab = useSearchParams().get('tab') || '',
    router = useRouter()
  const [open, setOpen] = useState(false)
  const [badges, setBadges] = useState<Badges>({})

  // Unread counts follow the page: opening Messages or Billing clears that badge.
  useEffect(() => {
    let current = true
    const area = areaForPath(role, path)
    const load = async () => {
      try {
        if (area)
          await fetch('/api/portal/seen', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ area }),
          })
        const res = await fetch('/api/portal/badges', { cache: 'no-store' })
        const data = await res.json().catch(() => ({}))
        if (current && res.ok) setBadges(data.badges ?? {})
      } catch {
        // Badges are a convenience; the navigation works without them.
      }
    }
    void load()
    return () => {
      current = false
    }
  }, [path, role])

  const section = navigationSection(role, path, tab)
  const archetype = detectArchetype(moduleVisibility)
  const groups = filterNavigationByModules(primaryNavigation(role, archetype), moduleVisibility, archetype)
  const homeHref = groups[0]?.links[0]?.href ?? '/dashboard'

  const signOut = async () => {
    await createClient().auth.signOut()
    router.push('/login')
  }

  return (
    <>
      <div className="fixed inset-x-0 top-0 z-40 flex h-14 items-center gap-3 border-b border-[var(--line)] bg-white px-4 md:hidden">
        <button
          aria-label="Open navigation"
          aria-controls="school-navigation"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <Menu className="h-5 w-5" />
        </button>
        <span className="font-semibold">Doodlepad</span>
      </div>

      {open && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-slate-900/40 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        id="school-navigation"
        aria-label="Main navigation"
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false)
        }}
        className={`fixed left-0 top-0 z-50 h-dvh w-60 flex-col bg-[var(--navy)] ${open ? 'flex' : 'hidden md:flex'}`}
      >
        <div className="border-b border-white/10 px-5 py-5">
          <div className="flex items-center justify-between">
            <Link href={homeHref} onClick={() => setOpen(false)}>
              <Logo variant="reversed" height={30} />
            </Link>
            <button
              aria-label="Close navigation"
              className="text-white md:hidden"
              onClick={() => setOpen(false)}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          {role === 'operator' && (
            <div className="mt-3">
              <Link
                href="/settings"
                onClick={() => setOpen(false)}
                title="Switch School Model"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-slate-300 transition-colors hover:border-emerald-400/50 hover:bg-white/10 hover:text-white"
              >
                <span>{getArchetypePillLabel(archetype)}</span>
              </Link>
            </div>
          )}
        </div>

        <nav aria-label="Main sections" className="flex-1 space-y-3 overflow-y-auto px-3 py-4">
          {groups.map((group, groupIdx) => (
            <div key={group.groupTitle ?? groupIdx} className="space-y-1">
              {group.groupTitle && (
                <div className="px-4 pt-4 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.groupTitle}
                </div>
              )}
              {group.links.map((l) => {
                  const Icon =
                    (l.icon && icons[l.icon as keyof typeof icons]) ||
                    icons[l.section as keyof typeof icons] ||
                    BookOpen
                  const isActive = section === l.section
                  const badgeCount = badges[l.section] ?? 0

                  return (
                    <Link
                      key={l.href}
                      href={l.href}
                      onClick={() => setOpen(false)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex items-center gap-3 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-[var(--emerald-tint)] text-[var(--emerald)]'
                          : 'text-slate-400 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{l.label}</span>
                      {badgeCount > 0 && (
                        <span
                          className="ml-auto min-w-5 rounded-full bg-[var(--emerald)] px-1.5 py-0.5 text-center text-[11px] font-bold leading-none text-white"
                          aria-label={`${badgeCount} ${role === 'operator' ? 'to review' : 'new'}`}
                        >
                          {badgeText(badgeCount)}
                        </span>
                      )}
                    </Link>
                  )
                })}
              </div>
            ))
          }
        </nav>

        <div className="space-y-1 border-t border-white/10 px-3 py-4">
          {(role === 'teacher_guide' || role === 'student') && (
            <Link
              href={role === 'student' ? '/student-account' : '/teacher-account'}
              onClick={() => setOpen(false)}
              aria-current={section === 'account' ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
                section === 'account'
                  ? 'bg-[var(--emerald-tint)] text-[var(--emerald)]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Settings className="h-4 w-4 shrink-0" />
              Account
            </Link>
          )}
          <button
            onClick={signOut}
            className="flex w-full items-center gap-3 rounded-lg px-4 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:text-white"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            Sign out
          </button>
        </div>
      </aside>
    </>
  )
}
