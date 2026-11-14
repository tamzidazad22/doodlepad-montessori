'use client'

import { useState } from 'react'
import { Building2 } from 'lucide-react'
import type { SupportImpersonation } from '@/lib/support-impersonation'

export function SupportImpersonationBanner({
  impersonation,
}: {
  impersonation: SupportImpersonation
}) {
  const [exiting, setExiting] = useState(false)

  const handleExit = async () => {
    try {
      setExiting(true)
      const res = await fetch('/api/admin/impersonate', {
        method: 'DELETE',
      })
      if (res.ok) {
        window.location.href = '/admin/schools'
      } else {
        const data = await res.json().catch(() => ({}))
        alert(data.error || 'Failed to exit support view.')
        setExiting(false)
      }
    } catch {
      alert('Network error exiting support view.')
      setExiting(false)
    }
  }

  return (
    <div
      role="alert"
      className="sticky top-0 z-50 flex items-center justify-between gap-4 bg-amber-500 px-4 py-2 text-sm font-medium text-black shadow-xs"
    >
      <div className="flex items-center gap-2 min-w-0">
        <Building2 className="h-4 w-4 shrink-0 text-black/80" />
        <span className="truncate">
          Viewing as Operator for <strong className="font-bold">{impersonation.schoolName}</strong> (Platform Support Mode)
        </span>
      </div>
      <button
        type="button"
        onClick={handleExit}
        disabled={exiting}
        className="shrink-0 rounded-md bg-black px-2.5 py-1 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-900 disabled:opacity-50"
      >
        {exiting ? 'Exiting...' : 'Exit Support View'}
      </button>
    </div>
  )
}
