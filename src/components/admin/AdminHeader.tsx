'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { LogOut, RefreshCw, Shield, User } from 'lucide-react'

type AdminTab = 'schools' | 'users' | 'pilot-requests'

const TABS: { id: AdminTab; label: string; href: string }[] = [
  { id: 'schools', label: 'Schools', href: '/admin/schools' },
  { id: 'users', label: 'Users', href: '/admin' },
  { id: 'pilot-requests', label: 'Pilot Requests', href: '/admin/pilot-requests' },
]

interface AdminHeaderProps {
  currentTab: AdminTab
  actorEmail?: string | null
  actorRole?: string | null
  primaryAction?: ReactNode
  onRefresh?: () => void
  refreshing?: boolean
  onSignOut: () => void | Promise<void>
}

export function AdminHeader({
  currentTab,
  actorEmail,
  actorRole,
  primaryAction,
  onRefresh,
  refreshing = false,
  onSignOut,
}: AdminHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  const initial = actorEmail?.trim().charAt(0).toUpperCase()

  return (
    <header className="sticky top-0 z-40 bg-[var(--navy)]/95 backdrop-blur-md px-6 py-3 sm:px-8 border-b border-white/10 shadow-sm">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[var(--emerald)] border-2 border-white/20 shadow-xs text-white">
              <Shield className="h-4.5 w-4.5" />
            </div>
            <span className="text-white font-bold text-lg tracking-tight">Doodlepad Admin</span>
          </div>
          <nav className="flex items-center gap-1" aria-label="Admin sections">
            {TABS.map((tab) => {
              const active = tab.id === currentTab
              return (
                <Link
                  key={tab.id}
                  href={tab.href}
                  aria-current={active ? 'page' : undefined}
                  className={`px-3.5 py-1.5 rounded-full text-sm transition-all ${
                    active
                      ? 'bg-white/15 text-white font-bold shadow-xs'
                      : 'text-white/70 hover:text-white hover:bg-white/5 font-semibold'
                  }`}
                >
                  {tab.label}
                </Link>
              )
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          {primaryAction}
          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={refreshing}
              aria-label="Refresh"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] border border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10 transition-all text-xs font-semibold text-white/80 hover:text-white cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
            </button>
          )}
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Account menu"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 hover:bg-white/20 transition-all text-sm font-bold text-white cursor-pointer"
            >
              {initial || <User className="h-4 w-4" />}
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-64 rounded-[13px] border border-[var(--line)] bg-white p-2 shadow-lg"
              >
                <div className="px-3 py-2">
                  {actorEmail && (
                    <p className="truncate text-sm font-semibold text-[var(--navy)]">{actorEmail}</p>
                  )}
                  {actorRole && (
                    <span className="mt-1 inline-flex rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--slate)]">
                      {actorRole === 'super_admin' ? 'Super Admin' : 'Platform Admin'}
                    </span>
                  )}
                </div>
                <div className="my-1 border-t border-[var(--line)]" />
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    onSignOut()
                  }}
                  className="flex w-full items-center gap-2 rounded-[7px] px-3 py-2 text-sm font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] transition-colors cursor-pointer"
                >
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
