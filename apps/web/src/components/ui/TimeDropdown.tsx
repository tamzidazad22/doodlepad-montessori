'use client'

import * as React from 'react'
import { Clock } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface TimeDropdownProps {
  value: string
  onChange: (value: string) => void
  className?: string
  disabled?: boolean
  required?: boolean
  id?: string
}

interface TimeOption {
  value: string
  label: string
}

const pad = (n: number) => String(n).padStart(2, '0')

// Generate 15-minute intervals from 07:00 AM to 08:00 PM (07:00 to 20:00)
export const TIME_OPTIONS: TimeOption[] = (() => {
  const options: TimeOption[] = []
  for (let hour = 7; hour <= 20; hour++) {
    for (const minute of [0, 15, 30, 45]) {
      if (hour === 20 && minute > 0) break
      const val = `${pad(hour)}:${pad(minute)}`
      const h12 = hour % 12 || 12
      const ampm = hour < 12 ? 'AM' : 'PM'
      const label = `${h12}:${pad(minute)} ${ampm}`
      options.push({ value: val, label })
    }
  }
  return options
})()

export function formatTime12(time24: string): string {
  if (!time24) return ''
  const [hStr, mStr] = time24.split(':')
  const hour = parseInt(hStr, 10)
  const minute = parseInt(mStr || '0', 10)
  if (isNaN(hour) || isNaN(minute)) return time24
  const h12 = hour % 12 || 12
  const ampm = hour < 12 ? 'AM' : 'PM'
  return `${h12}:${pad(minute)} ${ampm}`
}

export function TimeDropdown({
  value,
  onChange,
  className,
  disabled,
  required,
  id,
}: TimeDropdownProps) {
  // Normalize value to HH:mm
  const normalizedValue = value ? value.slice(0, 5) : '09:00'

  // If normalizedValue is not in predefined TIME_OPTIONS (e.g. non-15m interval like 09:10), include it so select works
  const hasCurrentValue = TIME_OPTIONS.some((opt) => opt.value === normalizedValue)

  return (
    <div className={cn('relative flex items-center', className)}>
      <Clock className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--emerald-dark)] z-10" />
      <select
        id={id}
        required={required}
        disabled={disabled}
        value={normalizedValue}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          'h-10 w-full appearance-none rounded-[10px] border border-[var(--line)] bg-white pl-9 pr-8 py-2 text-sm font-medium text-[var(--navy)] shadow-2xs transition-all cursor-pointer',
          'hover:border-slate-300 focus-visible:outline-none focus-visible:border-2 focus-visible:border-[var(--navy)] focus-visible:ring-2 focus-visible:ring-emerald-100',
          'disabled:cursor-not-allowed disabled:opacity-50',
        )}
      >
        {!hasCurrentValue && normalizedValue && (
          <option value={normalizedValue}>
            {formatTime12(normalizedValue)}
          </option>
        )}
        {TIME_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-3 text-xs text-slate-400 select-none">
        ▼
      </span>
    </div>
  )
}
