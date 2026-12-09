'use client'

import { HeartPulse } from 'lucide-react'
import {
  deriveHealthAlerts,
  type StudentHealthData,
  type HealthAlertBadge,
} from '@/lib/attendance-health-alerts'

export function AttendanceHealthAlerts({
  student,
  className = '',
}: {
  student: StudentHealthData | null | undefined
  className?: string
}) {
  const alerts = deriveHealthAlerts(student)
  if (!alerts.length) return null

  return (
    <div
      className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}
      role="group"
      aria-label="Student health & safety alerts"
    >
      {alerts.map((alert: HealthAlertBadge) => {
        const cleanLabel = alert.label.replace(/^⚠\s*/, '')
        return (
          <span
            key={alert.id}
            title={alert.detail || alert.label}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-700 transition-colors hover:bg-slate-100 shadow-2xs"
          >
            <HeartPulse className="h-3 w-3 shrink-0 text-slate-500" aria-hidden="true" />
            <span>{cleanLabel}</span>
          </span>
        )
      })}
    </div>
  )
}
