'use client'
import { useState } from 'react'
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
} from 'lucide-react'
import Image from 'next/image'
import { createClient } from '@/lib/supabase/client'
import type { UserRole } from '@/lib/auth/roles'
import { DEFAULT_MODULE_VISIBILITY, type ModuleVisibility } from '@/lib/modules'
import { navigationSection, primaryNavigation } from '@/lib/navigation'
const icons = {
  home: LayoutDashboard,
  teaching: BookOpen,
  people: Users,
  families: MessageSquare,
  today: Calendar,
  classes: Users,
  planning: BookOpen,
  progress: TrendingUp,
  learning: BookOpen,
  work: FileText,
  forms: FileText,
  schedule: Calendar,
  messages: MessageSquare,
  billing: CreditCard,
  family: Users,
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
  const section = navigationSection(role, path, tab)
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
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-6">
          <Link href={primaryNavigation(role)[0].href} onClick={() => setOpen(false)}>
            <Image
              src="/logo.png"
              alt="Doodlepad"
              width={140}
              height={40}
              className="brightness-0 invert"
            />
          </Link>
          <button
            aria-label="Close navigation"
            className="text-white md:hidden"
            onClick={() => setOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav aria-label="Main sections" className="flex-1 space-y-2 overflow-y-auto px-3 py-6">
          {primaryNavigation(role)
            .filter((l) => !l.module || moduleVisibility[l.module])
            .map((l) => {
              const Icon = icons[l.section as keyof typeof icons] || BookOpen
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={() => setOpen(false)}
                  aria-current={section === l.section ? 'page' : undefined}
                  className={`flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium ${section === l.section ? 'bg-[var(--emerald-tint)] text-[var(--emerald)]' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}
                >
                  <Icon className="h-4 w-4" />
                  {l.label}
                </Link>
              )
            })}
        </nav>
        <div className="space-y-1 border-t border-white/10 px-3 py-4">
          {role === 'operator' && (
            <Link
              href="/settings"
              onClick={() => setOpen(false)}
              aria-current={section === 'settings' ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-lg px-4 py-3 text-sm ${section === 'settings' ? 'bg-[var(--emerald-tint)] text-[var(--emerald)]' : 'text-slate-400 hover:text-white'}`}
            >
              <Settings className="h-4 w-4" />
              Settings
            </Link>
          )}
          <button
            onClick={signOut}
            className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm text-slate-400 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </aside>
    </>
  )
}
