'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, Clock, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

interface DateTimePickerProps {
  value: string
  onChange: (value: string) => void
  min?: string
  max?: string
  placeholder?: string
  className?: string
  disabled?: boolean
  required?: boolean
  id?: string
}

const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const pad = (n: number) => String(n).padStart(2, '0')

function parseValue(value: string | undefined): { year: number; month: number; day: number; hour: number; minute: number } | null {
  if (!value) return null
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/)
  if (!match) return null
  return {
    year: Number(match[1]),
    month: Number(match[2]) - 1,
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
  }
}

function formatIso(year: number, month: number, day: number, hour: number, minute: number): string {
  return `${year}-${pad(month + 1)}-${pad(day)}T${pad(hour)}:${pad(minute)}`
}

function formatDisplay(year: number, month: number, day: number, hour: number, minute: number): string {
  const d = new Date(year, month, day)
  const h12 = hour % 12 || 12
  const ampm = hour < 12 ? 'AM' : 'PM'
  return `${SHORT_DAYS[d.getDay()]}, ${SHORT_MONTHS[month]} ${day} · ${h12}:${pad(minute)} ${ampm}`
}

function getNextMonday(): Date {
  const d = new Date()
  const day = d.getDay()
  const diff = day === 0 ? 1 : 8 - day
  d.setDate(d.getDate() + diff)
  return d
}

interface TimeOption {
  label: string
  hour: number
  minute: number
}

const TIME_OPTIONS: TimeOption[] = (() => {
  const opts: TimeOption[] = []
  for (let h = 8; h <= 16; h++) {
    for (const m of [0, 30]) {
      if (h === 16 && m === 30) continue
      const h12 = h % 12 || 12
      const ampm = h < 12 ? 'AM' : 'PM'
      opts.push({ label: `${h12}:${pad(m)} ${ampm}`, hour: h, minute: m })
    }
  }
  return opts
})()

const MINUTE_OPTIONS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]

function DateTimePicker({ value, onChange, placeholder = 'Select date & time...', className, disabled, id }: DateTimePickerProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const parsed = useMemo(() => parseValue(value), [value])

  const now = new Date()
  const todayYear = now.getFullYear()
  const todayMonth = now.getMonth()
  const todayDay = now.getDate()

  const [viewYear, setViewYear] = useState(parsed?.year ?? todayYear)
  const [viewMonth, setViewMonth] = useState(parsed?.month ?? todayMonth)

  const selectedYear = parsed?.year ?? null
  const selectedMonth = parsed?.month ?? null
  const selectedDay = parsed?.day ?? null
  const selectedHour = parsed?.hour ?? 9
  const selectedMinute = parsed?.minute ?? 0

  useEffect(() => {
    if (parsed) {
      setViewYear(parsed.year)
      setViewMonth(parsed.month)
    }
  }, [parsed])

  useEffect(() => {
    if (!open) return
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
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

  const emit = useCallback(
    (year: number, month: number, day: number, hour: number, minute: number) => {
      onChange(formatIso(year, month, day, hour, minute))
    },
    [onChange],
  )

  const selectDay = useCallback(
    (year: number, month: number, day: number) => {
      emit(year, month, day, selectedHour, selectedMinute)
      setViewYear(year)
      setViewMonth(month)
    },
    [emit, selectedHour, selectedMinute],
  )

  const selectTime = useCallback(
    (hour: number, minute: number) => {
      const y = selectedYear ?? todayYear
      const m = selectedMonth ?? todayMonth
      const d = selectedDay ?? todayDay
      emit(y, m, d, hour, minute)
    },
    [emit, selectedYear, selectedMonth, selectedDay, todayYear, todayMonth, todayDay],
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

  const h12 = selectedHour % 12 || 12
  const ampm: 'AM' | 'PM' = selectedHour < 12 ? 'AM' : 'PM'

  const setHour12 = useCallback(
    (h12Val: number) => {
      let h24 = ampm === 'AM' ? (h12Val === 12 ? 0 : h12Val) : (h12Val === 12 ? 12 : h12Val + 12)
      selectTime(h24, selectedMinute)
    },
    [ampm, selectTime, selectedMinute],
  )

  const setMinuteVal = useCallback(
    (m: number) => {
      selectTime(selectedHour, m)
    },
    [selectTime, selectedHour],
  )

  const toggleAmPm = useCallback(() => {
    const newHour = selectedHour < 12 ? selectedHour + 12 : selectedHour - 12
    selectTime(newHour, selectedMinute)
  }, [selectTime, selectedHour, selectedMinute])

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
          'flex min-h-[42px] w-full items-center gap-2 rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm font-medium text-left transition-all',
          'focus-visible:outline-none focus-visible:border-2 focus-visible:border-[var(--navy)] focus-visible:ring-2 focus-visible:ring-emerald-100',
          'disabled:cursor-not-allowed disabled:opacity-50',
          open && 'border-2 border-[var(--navy)] ring-2 ring-emerald-100',
          parsed ? 'text-[var(--navy)]' : 'text-[var(--slate-light)]',
        )}
      >
        <Calendar className="h-4 w-4 shrink-0 text-[var(--slate)]" />
        <span className="truncate">
          {parsed ? formatDisplay(parsed.year, parsed.month, parsed.day, parsed.hour, parsed.minute) : placeholder}
        </span>
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-[340px] rounded-xl border border-[var(--line)] bg-white shadow-lg shadow-slate-200/60 animate-in fade-in-0 zoom-in-95">
          {/* Calendar header */}
          <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
            <button
              type="button"
              onClick={prevMonth}
              className="rounded-lg p-1.5 text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-[var(--navy)] transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-sm font-bold text-[var(--navy)]">
              {MONTHS[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              className="rounded-lg p-1.5 text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-[var(--navy)] transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Day labels */}
          <div className="grid grid-cols-7 px-3 pt-3 pb-1">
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
                    cell.current && !isSelected && 'hover:bg-[var(--bg-soft)]',
                    isSelected && 'bg-[var(--navy)] text-white',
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
          <div className="flex gap-1.5 border-t border-[var(--line)] px-3 py-2">
            <button
              type="button"
              onClick={() => selectPreset(new Date())}
              className="rounded-lg border border-[var(--line)] bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-[var(--navy)] transition-colors"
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
              className="rounded-lg border border-[var(--line)] bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-[var(--navy)] transition-colors"
            >
              Tomorrow
            </button>
            <button
              type="button"
              onClick={() => selectPreset(getNextMonday())}
              className="rounded-lg border border-[var(--line)] bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-[var(--navy)] transition-colors"
            >
              Next Monday
            </button>
          </div>

          {/* Time section */}
          <div className="border-t border-[var(--line)] px-3 py-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--slate)]">
              <Clock className="h-3.5 w-3.5" />
              Time
            </div>

            {/* Quick time pills */}
            <div className="mb-3 flex flex-wrap gap-1">
              {TIME_OPTIONS.map((t) => {
                const active = t.hour === selectedHour && t.minute === selectedMinute
                return (
                  <button
                    key={t.label}
                    type="button"
                    onClick={() => selectTime(t.hour, t.minute)}
                    className={cn(
                      'rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors',
                      active
                        ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)] border border-[var(--emerald-dark)]'
                        : 'border border-[var(--line)] bg-white text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-[var(--navy)]',
                    )}
                  >
                    {t.label}
                  </button>
                )
              })}
            </div>

            {/* Manual time selectors */}
            <div className="flex items-center gap-2">
              <select
                value={h12}
                onChange={(e) => setHour12(Number(e.target.value))}
                className="h-8 rounded-[7px] border border-[var(--line)] bg-white px-2 text-xs font-medium text-[var(--navy)] focus:outline-none focus:border-[var(--navy)]"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                  <option key={h} value={h}>{h}</option>
                ))}
              </select>
              <span className="text-sm font-bold text-[var(--slate)]">:</span>
              <select
                value={selectedMinute}
                onChange={(e) => setMinuteVal(Number(e.target.value))}
                className="h-8 rounded-[7px] border border-[var(--line)] bg-white px-2 text-xs font-medium text-[var(--navy)] focus:outline-none focus:border-[var(--navy)]"
              >
                {MINUTE_OPTIONS.map((m) => (
                  <option key={m} value={m}>{pad(m)}</option>
                ))}
              </select>
              <div className="flex overflow-hidden rounded-lg border border-[var(--line)]">
                <button
                  type="button"
                  onClick={ampm === 'PM' ? toggleAmPm : undefined}
                  className={cn(
                    'px-2.5 py-1 text-[11px] font-bold transition-colors',
                    ampm === 'AM'
                      ? 'bg-[var(--navy)] text-white'
                      : 'bg-white text-[var(--slate)] hover:bg-[var(--bg-soft)]',
                  )}
                >
                  AM
                </button>
                <button
                  type="button"
                  onClick={ampm === 'AM' ? toggleAmPm : undefined}
                  className={cn(
                    'px-2.5 py-1 text-[11px] font-bold transition-colors',
                    ampm === 'PM'
                      ? 'bg-[var(--navy)] text-white'
                      : 'bg-white text-[var(--slate)] hover:bg-[var(--bg-soft)]',
                  )}
                >
                  PM
                </button>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="border-t border-[var(--line)] px-3 py-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-full rounded-[7px] bg-[var(--navy)] px-4 py-2 text-xs font-bold text-white transition-all hover:bg-[var(--navy-hover)]"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export { DateTimePicker }
export type { DateTimePickerProps }
