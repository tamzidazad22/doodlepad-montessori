'use client'

import { AlertTriangle } from 'lucide-react'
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
      {alerts.map((alert: HealthAlertBadge) => (
        <span
          key={alert.id}
          title={alert.detail}
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-tight transition-colors ${
            alert.severity === 'critical'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-amber-200 bg-amber-50 text-amber-800'
          }`}
        >
          <AlertTriangle className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
          <span>{alert.label}</span>
        </span>
      ))}
    </div>
  )
}
