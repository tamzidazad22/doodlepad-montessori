import * as React from 'react'

import { cn } from '@/lib/utils'

export interface FolderTabItem<T extends string = string> {
  id: T
  label: string
  icon?: React.ReactNode
  badge?: React.ReactNode
  disabled?: boolean
}

export interface FolderTabsProps<T extends string = string> {
  tabs: FolderTabItem<T>[]
  activeTab: T
  onChange: (tabId: T) => void
  className?: string
  accentColor?: 'cassis' | 'emerald' | 'navy' | 'amber' | 'slate'
  size?: 'sm' | 'md'
  ariaLabel?: string
}

const accentClasses = {
  cassis: 'border-t-[#701A75]',
  emerald: 'border-t-emerald-600',
  navy: 'border-t-[var(--navy)]',
  amber: 'border-t-amber-500',
  slate: 'border-t-slate-500',
} as const

const sizeClasses = {
  sm: 'min-h-8 px-3 py-1.5 text-xs',
  md: 'min-h-10 px-4 py-2.5 text-sm',
} as const

export function FolderTabs<T extends string = string>({
  tabs,
  activeTab,
  onChange,
  className,
  accentColor = 'cassis',
  size = 'md',
  ariaLabel = 'Page sections',
}: FolderTabsProps<T>) {
  const tabRefs = React.useRef<Array<HTMLButtonElement | null>>([])

  const moveFocus = (currentIndex: number, direction: 1 | -1) => {
    if (tabs.length < 2) return

    for (let offset = 1; offset <= tabs.length; offset += 1) {
      const nextIndex = (currentIndex + direction * offset + tabs.length) % tabs.length
      const nextTab = tabs[nextIndex]

      if (!nextTab.disabled) {
        onChange(nextTab.id)
        tabRefs.current[nextIndex]?.focus()
        return
      }
    }
  }

  const moveToEdge = (fromEnd: boolean) => {
    const indexes = tabs.map((_, index) => index)
    const nextIndex = (fromEnd ? indexes.reverse() : indexes).find(
      (index) => !tabs[index].disabled,
    )

    if (nextIndex === undefined) return
    onChange(tabs[nextIndex].id)
    tabRefs.current[nextIndex]?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'relative flex items-end gap-1.5 border-b border-slate-200/90 pt-1',
        className,
      )}
    >
      {tabs.map((tab, index) => {
        const isActive = tab.id === activeTab

        return (
          <button
            key={tab.id}
            ref={(element) => {
              tabRefs.current[index] = element
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-disabled={tab.disabled || undefined}
            tabIndex={isActive && !tab.disabled ? 0 : -1}
            disabled={tab.disabled}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight') {
                event.preventDefault()
                moveFocus(index, 1)
              } else if (event.key === 'ArrowLeft') {
                event.preventDefault()
                moveFocus(index, -1)
              } else if (event.key === 'Home') {
                event.preventDefault()
                moveToEdge(false)
              } else if (event.key === 'End') {
                event.preventDefault()
                moveToEdge(true)
              }
            }}
            className={cn(
              'inline-flex items-center justify-center gap-2 rounded-t-lg border-b-0 outline-none focus-visible:ring-2 focus-visible:ring-[var(--navy)] focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:pointer-events-none disabled:opacity-50',
              sizeClasses[size],
              isActive
                ? cn(
                    'relative z-10 -mb-[1px] border-l border-r border-t-2 border-slate-200/90 bg-white font-semibold text-slate-900 shadow-[0_-2px_6px_rgba(0,0,0,0.03)]',
                    accentClasses[accentColor],
                  )
                : 'relative z-0 border-l border-r border-t border-slate-200/70 bg-slate-100/80 font-medium text-slate-600 transition-all duration-150 hover:-translate-y-0.5 hover:bg-slate-200/70 hover:text-slate-900',
            )}
          >
            {tab.icon && <span aria-hidden="true">{tab.icon}</span>}
            <span>{tab.label}</span>
            {tab.badge && <span>{tab.badge}</span>}
          </button>
        )
      })}
    </div>
  )
}
