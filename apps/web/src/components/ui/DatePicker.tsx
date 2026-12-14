'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface DatePickerProps {
  value: string
  onChange: (value: string) => void
  min?: string
  max?: string
  placeholder?: string
  className?: string
  disabled?: boolean
  required?: boolean
  id?: string
  align?: 'left' | 'right'
  side?: 'top' | 'bottom'
}

const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const pad = (n: number) => String(n).padStart(2, '0')

function parseDateValue(value: string | undefined): { year: number; month: number; day: number } | null {
  if (!value) return null
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return null
  return {
    year: Number(match[1]),
    month: Number(match[2]) - 1,
    day: Number(match[3]),
  }
}

function formatDateDisplay(year: number, month: number, day: number): string {
  const d = new Date(year, month, day)
  return `${SHORT_DAYS[d.getDay()]}, ${SHORT_MONTHS[month]} ${day}, ${year}`
}

function getNextMonday(): Date {
  const d = new Date()
  const day = d.getDay()
  const diff = day === 0 ? 1 : 8 - day
  d.setDate(d.getDate() + diff)
  return d
}

export function DatePicker({
  value,
  onChange,
  placeholder = 'Select date...',
  className,
  disabled,
  id,
  align = 'left',
  side = 'bottom',
}: DatePickerProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const [popoverStyle, setPopoverStyle] = useState<React.CSSProperties>({})
  const parsed = useMemo(() => parseDateValue(value), [value])

  const now = new Date()
  const todayYear = now.getFullYear()
  const todayMonth = now.getMonth()
  const todayDay = now.getDate()

  const [viewYear, setViewYear] = useState(parsed?.year ?? todayYear)
  const [viewMonth, setViewMonth] = useState(parsed?.month ?? todayMonth)

  const selectedYear = parsed?.year ?? null
  const selectedMonth = parsed?.month ?? null
  const selectedDay = parsed?.day ?? null

  useEffect(() => {
    if (parsed) {
      setViewYear(parsed.year)
      setViewMonth(parsed.month)
    }
  }, [parsed])

  useLayoutEffect(() => {
    if (!open || !containerRef.current) return
    const updatePosition = () => {
      const rect = containerRef.current!.getBoundingClientRect()
      const popoverHeight = 330
      const spaceBelow = window.innerHeight - rect.bottom
      setPopoverStyle({
        position: 'fixed' as const,
        top: spaceBelow < popoverHeight ? Math.max(10, rect.top - popoverHeight - 8) : rect.bottom + 6,
        left: align === 'right' ? Math.max(10, rect.right - 320) : Math.max(10, rect.left),
        width: 320,
        zIndex: 9999,
      })
    }
    updatePosition()
    window.addEventListener('scroll', updatePosition, true)
    window.addEventListener('resize', updatePosition)
    return () => {
      window.removeEventListener('scroll', updatePosition, true)
      window.removeEventListener('resize', updatePosition)
    }
  }, [open, align])

  useEffect(() => {
    if (!open) return
    const handleClick = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        containerRef.current?.contains(target) ||
        dropdownRef.current?.contains(target)
      ) {
        return
      }
      setOpen(false)
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleClick)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  const selectDay = useCallback(
    (year: number, month: number, day: number) => {
      const formatted = `${year}-${pad(month + 1)}-${pad(day)}`
      onChange(formatted)
      setViewYear(year)
      setViewMonth(month)
      setOpen(false)
    },
    [onChange],
  )

  const prevMonth = useCallback(() => {
    setViewMonth((m) => {
      if (m === 0) {
        setViewYear((y) => y - 1)
        return 11
      }
      return m - 1
    })
  }, [])

  const nextMonth = useCallback(() => {
    setViewMonth((m) => {
      if (m === 11) {
        setViewYear((y) => y + 1)
        return 0
      }
      return m + 1
    })
  }, [])

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay()
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    const daysInPrev = new Date(viewYear, viewMonth, 0).getDate()

    const cells: { day: number; month: number; year: number; current: boolean }[] = []

    for (let i = firstDay - 1; i >= 0; i--) {
      const prevM = viewMonth === 0 ? 11 : viewMonth - 1
      const prevY = viewMonth === 0 ? viewYear - 1 : viewYear
      cells.push({ day: daysInPrev - i, month: prevM, year: prevY, current: false })
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, month: viewMonth, year: viewYear, current: true })
    }
    const remaining = 42 - cells.length
    for (let d = 1; d <= remaining; d++) {
      const nextM = viewMonth === 11 ? 0 : viewMonth + 1
      const nextY = viewMonth === 11 ? viewYear + 1 : viewYear
      cells.push({ day: d, month: nextM, year: nextY, current: false })
    }
    return cells
  }, [viewYear, viewMonth])

  const selectPreset = useCallback(
    (date: Date) => {
      selectDay(date.getFullYear(), date.getMonth(), date.getDate())
    },
    [selectDay],
  )

  return (
    <div ref={containerRef} className={cn('relative', className)} id={id}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex h-10 w-full items-center justify-between rounded-[10px] border border-[var(--line)] bg-white px-3 py-2 text-sm font-medium text-left transition-all shadow-2xs',
          'hover:border-slate-300 focus-visible:outline-none focus-visible:border-2 focus-visible:border-[var(--navy)] focus-visible:ring-2 focus-visible:ring-emerald-100',
          'disabled:cursor-not-allowed disabled:opacity-50',
          open && 'border-2 border-[var(--emerald-dark)] ring-2 ring-emerald-100',
          parsed ? 'text-[var(--navy)]' : 'text-[var(--slate-light)]',
        )}
      >
        <span className="flex items-center gap-2 truncate">
          <CalendarIcon className="h-4 w-4 shrink-0 text-[var(--emerald-dark)]" />
          <span className="truncate">
            {parsed ? formatDateDisplay(parsed.year, parsed.month, parsed.day) : placeholder}
          </span>
        </span>
        <span className="text-xs text-slate-400 select-none ml-1">▼</span>
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={dropdownRef}
          style={popoverStyle}
          className="fixed w-[320px] rounded-xl border border-[var(--line)] bg-white shadow-xl shadow-slate-200/80 animate-in fade-in-0 zoom-in-95"
        >
          {/* Calendar header */}
          <div className="flex items-center justify-between border-b border-[var(--line)] px-3.5 py-2.5">
            <button
              type="button"
              onClick={prevMonth}
              className="rounded-lg p-1 text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-[var(--navy)] transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-sm font-bold text-[var(--navy)]">
              {MONTHS[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              className="rounded-lg p-1 text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-[var(--navy)] transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Day labels */}
          <div className="grid grid-cols-7 px-3 pt-2.5 pb-1">
            {DAYS.map((d) => (
              <div key={d} className="text-center text-[11px] font-semibold text-[var(--slate-light)]">
                {d}
              </div>
            ))}
          </div>

          {/* Day grid */}
          <div className="grid grid-cols-7 gap-y-0.5 px-3 pb-2">
            {calendarCells.map((cell, i) => {
              const isSelected = cell.year === selectedYear && cell.month === selectedMonth && cell.day === selectedDay
              const isToday = cell.year === todayYear && cell.month === todayMonth && cell.day === todayDay
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => selectDay(cell.year, cell.month, cell.day)}
                  className={cn(
                    'mx-auto flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium transition-colors',
                    !cell.current && 'opacity-30',
                    cell.current && !isSelected && 'hover:bg-emerald-50 hover:text-[var(--emerald-dark)]',
                    isSelected && 'bg-[var(--emerald-dark)] text-white font-semibold',
                    !isSelected && isToday && 'ring-1 ring-[var(--emerald-dark)] text-[var(--emerald-dark)] font-bold',
                    !isSelected && !isToday && cell.current && 'text-[var(--navy)]',
                  )}
                >
                  {cell.day}
                </button>
              )
            })}
          </div>

          {/* Quick date presets */}
          <div className="flex gap-1.5 border-t border-[var(--line)] bg-slate-50/50 px-3 py-2 rounded-b-xl">
            <button
              type="button"
              onClick={() => selectPreset(new Date())}
              className="rounded-lg border border-[var(--line)] bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--slate)] hover:bg-emerald-50 hover:text-[var(--emerald-dark)] hover:border-emerald-200 transition-colors"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                const d = new Date()
                d.setDate(d.getDate() + 1)
                selectPreset(d)
              }}
              className="rounded-lg border border-[var(--line)] bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--slate)] hover:bg-emerald-50 hover:text-[var(--emerald-dark)] hover:border-emerald-200 transition-colors"
            >
              Tomorrow
            </button>
            <button
              type="button"
              onClick={() => selectPreset(getNextMonday())}
              className="rounded-lg border border-[var(--line)] bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--slate)] hover:bg-emerald-50 hover:text-[var(--emerald-dark)] hover:border-emerald-200 transition-colors"
            >
              Next Monday
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
