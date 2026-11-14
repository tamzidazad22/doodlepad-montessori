'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { Search, Keyboard, AlertTriangle } from 'lucide-react'
import { getSchoolOperationalPhase, type OperationalPhaseInfo } from '@/lib/ux-enhancements'
import type { UserRole } from '@/lib/auth/roles'

export function TopUtilityHeader({ role }: { role?: UserRole }) {
  const [phaseInfo, setPhaseInfo] = useState<OperationalPhaseInfo>(() =>
    getSchoolOperationalPhase()
  )

  // Update operational phase periodically
  useEffect(() => {
    const updatePhase = () => setPhaseInfo(getSchoolOperationalPhase())
    updatePhase()
    const interval = setInterval(updatePhase, 60000)
    return () => clearInterval(interval)
  }, [])

  const handleOpenCommandPalette = () => {
    window.dispatchEvent(new CustomEvent('open-command-palette'))
  }

  const handleOpenShortcuts = () => {
    window.dispatchEvent(new CustomEvent('open-shortcuts-modal'))
  }

  const colorStyles = {
    emerald: {
      chip: 'bg-emerald-50/90 text-emerald-800 border-emerald-200/80',
      dot: 'bg-emerald-500',
    },
    sky: {
      chip: 'bg-sky-50/90 text-sky-800 border-sky-200/80',
      dot: 'bg-sky-500',
    },
    amber: {
      chip: 'bg-amber-50/90 text-amber-800 border-amber-200/80',
      dot: 'bg-amber-500',
    },
    indigo: {
      chip: 'bg-indigo-50/90 text-indigo-800 border-indigo-200/80',
      dot: 'bg-indigo-500',
    },
    purple: {
      chip: 'bg-purple-50/90 text-purple-800 border-purple-200/80',
      dot: 'bg-purple-500',
    },
    slate: {
      chip: 'bg-slate-100 text-slate-700 border-slate-200',
      dot: 'bg-slate-400',
    },
  }[phaseInfo.color] || {
    chip: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
  }

  const isOperatorOrStaff = !role || role === 'operator' || role === 'teacher_guide'

  return (
    <div className="border-b border-slate-200/70 bg-white/80 px-4 py-2.5 backdrop-blur-xs sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Left: Operational Phase Chip */}
        <div className="flex items-center gap-2">
          <div
            className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-semibold shadow-2xs transition-all ${colorStyles.chip}`}
            title={phaseInfo.description}
          >
            <span className="relative flex h-2 w-2">
              {phaseInfo.dotAnimate && (
                <span
                  className={`absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping ${colorStyles.dot}`}
                />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${colorStyles.dot}`}
              />
            </span>
            <span className="font-medium tracking-tight">{phaseInfo.phase}</span>
            <span className="hidden md:inline font-normal text-slate-400">•</span>
            <span className="hidden md:inline font-normal text-slate-500">
              {phaseInfo.description}
            </span>
          </div>
        </div>

        {/* Right: Quick Search, Shortcuts, and Emergency Evacuation Button */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Quick Search Button (Cmd+K) */}
          <button
            type="button"
            onClick={handleOpenCommandPalette}
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs font-medium text-slate-600 shadow-2xs hover:bg-white hover:text-slate-900 transition active:scale-98"
            aria-label="Search or jump to command"
          >
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <span className="hidden sm:inline">Search or jump to...</span>
            <span className="sm:hidden">Search</span>
            <kbd className="hidden sm:inline-flex rounded border border-slate-200 bg-white px-1.5 py-0.2 text-[10px] font-semibold text-slate-500 shadow-2xs">
              ⌘K
            </kbd>
          </button>

          {/* Keyboard Shortcuts Trigger */}
          <button
            type="button"
            onClick={handleOpenShortcuts}
            className="hidden sm:flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900 transition active:scale-98"
            title="Press ? for shortcuts cheatsheet"
            aria-label="Keyboard Shortcuts"
          >
            <Keyboard className="h-3.5 w-3.5 text-slate-400" />
            <span>? Shortcuts</span>
          </button>

          {/* Emergency Roll Call Quick Button for Operators */}
          {isOperatorOrStaff && (
            <Link
              href="/attendance?view=headcount"
              className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/80 px-2.5 py-1.5 text-xs font-semibold text-rose-700 shadow-2xs hover:bg-rose-100 hover:text-rose-900 transition active:scale-98 shrink-0"
              title="Instant Campus Evacuation Headcount"
            >
              <AlertTriangle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
              <span>🚨 Evacuation Roll Call</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
