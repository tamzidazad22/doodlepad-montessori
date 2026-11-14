'use client'

import React, { useState, useEffect, useRef, useMemo } from 'react'
import { useRouter } from 'next/navigation'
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
} from 'lucide-react'
import {
  filterCommandPaletteItems,
  STANDARD_COMMAND_ITEMS,
  type CommandItem,
} from '@/lib/ux-enhancements'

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
    default:
      return ArrowRight
  }
}

export function GlobalCommandPalette() {
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const router = useRouter()

  // Filter items
  const filteredItems = useMemo(() => {
    return filterCommandPaletteItems(query, STANDARD_COMMAND_ITEMS)
  }, [query])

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
    setIsOpen(false)
    if (item.actionId === 'open-shortcuts') {
      window.dispatchEvent(new CustomEvent('open-shortcuts-modal'))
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
      <div className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl transition-all animate-in fade-in zoom-in-95 duration-150">
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 bg-slate-50/50">
          <Search className="h-5 w-5 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Type a command or search (e.g. attendance, payroll, billing)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            className="w-full bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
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
          ) : (
            <span className="hidden sm:inline-flex items-center gap-0.5 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 shadow-xs">
              ESC
            </span>
          )}
        </div>

        {/* Results List */}
        <div ref={listRef} className="max-h-[380px] overflow-y-auto p-2 divide-y divide-slate-100">
          {filteredItems.length === 0 ? (
            <div className="py-12 text-center">
              <Command className="mx-auto h-8 w-8 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-700">No matching commands found</p>
              <p className="mt-1 text-xs text-slate-400">Try searching for &quot;attendance&quot;, &quot;payroll&quot;, or &quot;emergency&quot;</p>
            </div>
          ) : (
            groupedItems.map((group) => (
              <div key={group.category} className="py-2 first:pt-1 last:pb-1">
                <div className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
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
                        className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${
                          isSelected
                            ? 'bg-slate-100 text-slate-900 font-semibold'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                            item.category.includes('Emergency')
                              ? 'border-rose-200 bg-rose-50 text-rose-600'
                              : isSelected
                              ? 'border-emerald-200 bg-white text-[var(--emerald-dark)] shadow-xs'
                              : 'border-slate-200 bg-slate-50 text-slate-500'
                          }`}
                        >
                          <ItemIcon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate">{item.title}</span>
                            {item.badge && (
                              <span className="rounded bg-rose-100 px-1.5 py-0.2 text-[10px] font-bold text-rose-700">
                                {item.badge}
                              </span>
                            )}
                          </div>
                          {item.description && (
                            <p className="truncate text-xs font-normal text-slate-500">{item.description}</p>
                          )}
                        </div>
                        {isSelected && (
                          <CornerDownLeft className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Visual Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/80 px-4 py-2.5 text-xs text-slate-500">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 shadow-xs">
                ↑↓
              </kbd>{' '}
              to navigate
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 shadow-xs">
                ↵
              </kbd>{' '}
              to select
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 shadow-xs">
                esc
              </kbd>{' '}
              to close
            </span>
          </div>
          <span className="hidden sm:inline text-[11px] text-slate-400">Doodlepad Microschool</span>
        </div>
      </div>
    </div>
  )
}
