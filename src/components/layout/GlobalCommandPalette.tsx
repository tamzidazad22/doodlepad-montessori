'use client'

import React, { useState, useEffect, useRef, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { formatShortcut, useModifierKeyLabel } from '@/lib/use-modifier-key'
import {
  Search,
  X,
  ArrowRight,
  CornerDownLeft,
  Command,
  FileText,
  Clock,
  Users,
  CreditCard,
  Bell,
  Settings,
  LayoutDashboard,
  Calendar,
  GraduationCap,
  BookOpen,
  Keyboard,
  AlertTriangle,
  DollarSign,
  Bot,
} from 'lucide-react'
import {
  filterCommandPaletteItems,
  STANDARD_COMMAND_ITEMS,
  type CommandItem,
} from '@/lib/ux-enhancements'
import type { ModuleVisibility } from '@/lib/modules'

const CATEGORY_ORDER = [
  '🚨 Emergency',
  '⚡ Quick Actions',
  '🧭 Navigation',
  '⌨️ Shortcuts & Help',
]

function getItemIcon(id: string) {
  switch (id) {
    case 'emergency-evacuation':
      return AlertTriangle
    case 'door-check-in':
      return Clock
    case 'staff-timeclock':
      return Clock
    case 'pre-payroll-audit':
    case 'operator-payroll':
      return DollarSign
    case 'family-household-360':
      return Users
    case 'tuition-billing':
      return CreditCard
    case 'school-announcements':
      return Bell
    case 'school-settings':
      return Settings
    case 'nav-dashboard':
      return LayoutDashboard
    case 'nav-classes':
      return Users
    case 'nav-schedule':
      return Calendar
    case 'nav-teacher-workspace':
      return GraduationCap
    case 'nav-student-portals':
      return BookOpen
    case 'keyboard-shortcuts':
      return Keyboard
    case 'school-copilot':
      return Bot
    default:
      return ArrowRight
  }
}

export function CommandPaletteTrigger({
  className,
  onClick,
}: {
  className?: string
  onClick?: () => void
}) {
  const modifier = useModifierKeyLabel()
  const handleClick = () => {
    if (onClick) {
      onClick()
    } else {
      window.dispatchEvent(new CustomEvent('open-command-palette'))
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={
        className ||
        'flex items-center gap-2 rounded-lg border border-[var(--line,#E2E8F0)] bg-[var(--bg,#F8FAFC)] px-2.5 py-1.5 text-xs font-medium text-[var(--slate,#64748B)] shadow-2xs hover:bg-[var(--card,#FFFFFF)] hover:text-[var(--navy,#0F172A)] transition active:scale-98'
      }
      aria-label="Search or jump to command"
    >
      <Search className="h-3.5 w-3.5 text-slate-400" />
      <span className="hidden sm:inline">Search or jump to...</span>
      <span className="sm:hidden">Search</span>
      <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded border border-[var(--line,#E2E8F0)] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[var(--slate,#64748B)] shadow-2xs">
        {formatShortcut(modifier, 'K')}
      </kbd>
    </button>
  )
}

export { CommandPaletteTrigger as GlobalCommandPaletteTrigger }

export function GlobalCommandPalette({
  moduleVisibility,
}: {
  moduleVisibility?: ModuleVisibility
} = {}) {
  const modifier = useModifierKeyLabel()
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const router = useRouter()

  // Base available items filtered by module visibility
  const availableItems = useMemo(() => {
    return STANDARD_COMMAND_ITEMS.filter((item) => {
      if ((moduleVisibility?.health_safety === false || moduleVisibility?.['safety.evacuation_manifest'] === false) && item.id === 'emergency-evacuation') {
        return false
      }
      return true
    })
  }, [moduleVisibility])

  // Filter items
  const filteredItems = useMemo(() => {
    return filterCommandPaletteItems(query, availableItems)
  }, [query, availableItems])

  // Group filtered items by category according to CATEGORY_ORDER
  const groupedItems = useMemo(() => {
    const groups = new Map<string, CommandItem[]>()
    for (const item of filteredItems) {
      const list = groups.get(item.category) || []
      list.push(item)
      groups.set(item.category, list)
    }

    const sortedGroups: Array<{ category: string; items: CommandItem[] }> = []
    for (const cat of CATEGORY_ORDER) {
      if (groups.has(cat)) {
        sortedGroups.push({ category: cat, items: groups.get(cat)! })
      }
    }
    // Any remaining categories not in order
    for (const [cat, items] of groups.entries()) {
      if (!CATEGORY_ORDER.includes(cat)) {
        sortedGroups.push({ category: cat, items })
      }
    }
    return sortedGroups
  }, [filteredItems])

  // Reset selected index when query or filtered results change
  useEffect(() => {
    setSelectedIndex(0)
  }, [query])

  // Listen for Cmd+K / Ctrl+K and custom event to open palette
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setIsOpen((prev) => !prev)
      } else if (e.key === 'Escape' && isOpen) {
        e.preventDefault()
        setIsOpen(false)
      }
    }

    const handleCustomOpen = () => {
      setIsOpen(true)
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('open-command-palette', handleCustomOpen)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('open-command-palette', handleCustomOpen)
    }
  }, [isOpen])

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setQuery('')
      setSelectedIndex(0)
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }, [isOpen])

  const handleSelectItem = (item: CommandItem) => {
    if ((moduleVisibility?.health_safety === false || moduleVisibility?.['safety.evacuation_manifest'] === false) && item.id === 'emergency-evacuation') {
      return
    }
    setIsOpen(false)
    if (item.actionId === 'open-shortcuts') {
      window.dispatchEvent(new CustomEvent('open-shortcuts-modal'))
      return
    }
    if (item.actionId === 'open-copilot') {
      window.dispatchEvent(new CustomEvent('open-copilot'))
      return
    }
    if (item.href) {
      router.push(item.href)
    }
  }

  // Keyboard navigation within list
  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    if (filteredItems.length === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((prev) => (prev + 1) % filteredItems.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const target = filteredItems[selectedIndex]
      if (target) {
        handleSelectItem(target)
      }
    }
  }

  // Scroll active item into view
  useEffect(() => {
    if (!listRef.current) return
    const activeElement = listRef.current.querySelector('[data-active="true"]')
    if (activeElement) {
      activeElement.scrollIntoView({ block: 'nearest' })
    }
  }, [selectedIndex])

  if (!isOpen) return null

  // Flattened mapping to find absolute item index across groups
  let runningIndex = 0

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-slate-900/40 backdrop-blur-sm transition-opacity"
      onClick={(e) => {
        if (e.target === e.currentTarget) setIsOpen(false)
      }}
    >
      <div className="relative w-full max-w-xl overflow-hidden rounded-[13px] border border-[var(--line,#E2E8F0)] bg-[var(--card,#FFFFFF)] shadow-2xl transition-all animate-in fade-in zoom-in-95 duration-150">
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 border-b border-[var(--line,#E2E8F0)] px-4 py-3 bg-[var(--bg,#F8FAFC)]">
          <Search className="h-5 w-5 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Type a command or search (e.g. attendance, payroll, billing)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            className="w-full bg-transparent text-sm font-medium text-[var(--navy,#0F172A)] placeholder:text-[var(--slate-light,#94A3B8)] focus:outline-none"
          />
          <div className="flex items-center gap-1.5 shrink-0">
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  inputRef.current?.focus()
                }}
                className="rounded p-1 text-slate-400 hover:text-slate-600"
                aria-label="Clear query"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
            <kbd className="hidden sm:inline-flex items-center rounded border border-[var(--line,#E2E8F0)] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[var(--slate,#64748B)] shadow-2xs">
              Esc
            </kbd>
          </div>
        </div>

        {/* Results List */}
        <div ref={listRef} className="max-h-[380px] overflow-y-auto p-2 divide-y divide-slate-100">
          {filteredItems.length === 0 ? (
            <div className="py-12 text-center">
              <Command className="mx-auto h-8 w-8 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-[var(--navy,#0F172A)]">No matching commands found</p>
              <p className="mt-1 text-xs text-[var(--slate,#64748B)]">Try searching for &quot;attendance&quot;, &quot;payroll&quot;, or &quot;emergency&quot;</p>
            </div>
          ) : (
            groupedItems.map((group) => (
              <div key={group.category} className="py-2 first:pt-1 last:pb-1">
                <div className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--slate,#64748B)]">
                  {group.category}
                </div>
                <div className="mt-1 space-y-0.5">
                  {group.items.map((item) => {
                    const currentIndex = runningIndex++
                    const isSelected = currentIndex === selectedIndex
                    const ItemIcon = getItemIcon(item.id)

                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-active={isSelected}
                        onClick={() => handleSelectItem(item)}
                        onMouseEnter={() => setSelectedIndex(currentIndex)}
                        className={`group relative flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm transition-all duration-150 ${
                          isSelected
                            ? 'bg-[var(--bg-soft,#F1F5F9)] text-[var(--navy,#0F172A)] font-semibold shadow-2xs ring-1 ring-[var(--line,#E2E8F0)]'
                            : 'text-[var(--navy,#0F172A)]/85 hover:bg-[var(--bg,#F8FAFC)] hover:text-[var(--navy,#0F172A)]'
                        }`}
                      >
                        {/* Active navigation indicator line in emerald */}
                        <div
                          className={`absolute left-1.5 top-2 bottom-2 w-1 rounded-full transition-all duration-150 ${
                            isSelected ? 'bg-[var(--emerald,#10B981)]' : 'bg-transparent'
                          }`}
                          aria-hidden="true"
                        />

                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                            item.category.includes('Emergency')
                              ? 'border-rose-200 bg-rose-50 text-rose-600'
                              : isSelected
                              ? 'border-emerald-200 bg-[var(--emerald-tint,rgba(16,185,129,0.13))] text-[var(--emerald-dark,#0E9E72)] shadow-2xs'
                              : 'border-[var(--line,#E2E8F0)] bg-[var(--bg-soft,#F1F5F9)] text-[var(--slate,#64748B)] group-hover:text-[var(--navy,#0F172A)]'
                          }`}
                        >
                          <ItemIcon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-[var(--navy,#0F172A)]">{item.title}</span>
                            {item.badge && (
                              <span className="rounded bg-rose-100 px-1.5 py-0.2 text-[10px] font-bold text-rose-700">
                                {item.badge}
                              </span>
                            )}
                          </div>
                          {item.description && (
                            <p className="truncate text-xs font-normal text-[var(--slate,#64748B)]">{item.description}</p>
                          )}
                        </div>

                        {/* Actionable item shortcut hint chip */}
                        {isSelected ? (
                          <div className="flex items-center gap-1.5 shrink-0 animate-in fade-in duration-100">
                            <kbd className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--emerald-dark,#0E9E72)] shadow-2xs">
                              <span>↵ Enter</span>
                            </kbd>
                            <span className="hidden sm:inline text-[11px] font-medium text-[var(--emerald-dark,#0E9E72)]">to jump</span>
                          </div>
                        ) : (
                          <div className="hidden group-hover:flex items-center gap-1 text-[11px] text-[var(--slate-light,#94A3B8)] shrink-0">
                            <kbd className="inline-flex items-center justify-center rounded border border-[var(--line,#E2E8F0)] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[var(--slate,#64748B)] shadow-2xs">
                              ↵
                            </kbd>
                            <span className="hidden md:inline text-[10px]">jump</span>
                          </div>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Visual Footer with clear, elegant <kbd> keyboard shortcut chips */}
        <div className="flex items-center justify-between border-t border-[var(--line,#E2E8F0)] bg-[var(--bg,#F8FAFC)] px-4 py-2.5 text-xs text-[var(--slate,#64748B)]">
          <div className="flex items-center gap-3 sm:gap-4">
            <span className="flex items-center gap-1.5">
              <kbd className="rounded border border-[var(--line,#E2E8F0)] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[var(--navy,#0F172A)] shadow-2xs">
                ↑↓
              </kbd>{' '}
              <span className="text-[11px]">to navigate</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="rounded border border-[var(--line,#E2E8F0)] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[var(--navy,#0F172A)] shadow-2xs">
                ↵ Enter
              </kbd>{' '}
              <span className="text-[11px]">to select</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="rounded border border-[var(--line,#E2E8F0)] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[var(--slate,#64748B)] shadow-2xs">
                Esc
              </kbd>{' '}
              <span className="text-[11px]">to close</span>
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-[var(--slate-light,#94A3B8)]">
            <kbd className="rounded border border-[var(--line,#E2E8F0)] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[var(--slate,#64748B)] shadow-2xs">
              {formatShortcut(modifier, 'K')}
            </kbd>
            <span>Doodlepad</span>
          </div>
        </div>
      </div>
    </div>
  )
}
