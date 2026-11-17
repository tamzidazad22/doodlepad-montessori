'use client'

import React, { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { X, Keyboard, Navigation, Zap, ShieldAlert } from 'lucide-react'
import { formatShortcut, useModifierKeyLabel } from '@/lib/use-modifier-key'

export function KeyboardShortcutsModal() {
  const modifier = useModifierKeyLabel()
  const [isOpen, setIsOpen] = useState(false)
  const [pendingG, setPendingG] = useState(false)
  const router = useRouter()
  const timerRef = useRef<NodeJS.Timeout | null>(null)

  // Listen for '?' key and sequential 'G' key combos
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement
      const isInput =
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          (activeEl as HTMLElement).isContentEditable)

      if (isInput) return

      // Escape closes modal
      if (e.key === 'Escape' && isOpen) {
        e.preventDefault()
        setIsOpen(false)
        return
      }

      // '?' toggles shortcuts modal
      if (e.key === '?' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        setIsOpen((prev) => !prev)
        return
      }

      // Sequential 'G' navigation
      if (!pendingG) {
        if ((e.key === 'g' || e.key === 'G') && !e.metaKey && !e.ctrlKey) {
          setPendingG(true)
          if (timerRef.current) clearTimeout(timerRef.current)
          timerRef.current = setTimeout(() => {
            setPendingG(false)
          }, 1500)
        }
      } else {
        // Second key after G
        const key = e.key.toLowerCase()
        if (timerRef.current) clearTimeout(timerRef.current)
        setPendingG(false)

        switch (key) {
          case 'd':
            e.preventDefault()
            router.push('/dashboard')
            break
          case 'a':
            e.preventDefault()
            router.push('/attendance')
            break
          case 's':
            e.preventDefault()
            router.push('/staff')
            break
          case 'f':
            e.preventDefault()
            router.push('/families')
            break
          case 'e':
            e.preventDefault()
            router.push('/attendance?view=headcount')
            break
          default:
            break
        }
      }
    }

    const handleCustomOpen = () => {
      setIsOpen(true)
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('open-shortcuts-modal', handleCustomOpen)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('open-shortcuts-modal', handleCustomOpen)
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [isOpen, pendingG, router])

  return (
    <>
      {/* Floating indicator when 'G' is pressed */}
      {pendingG && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full border border-slate-200 bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-2xl animate-in fade-in zoom-in-90">
          <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
          <span>Press destination:</span>
          <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono text-emerald-300">D</kbd>
          <span className="text-slate-400">Dash</span>
          <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono text-emerald-300">A</kbd>
          <span className="text-slate-400">Attend</span>
          <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono text-emerald-300">S</kbd>
          <span className="text-slate-400">Staff</span>
          <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono text-emerald-300">F</kbd>
          <span className="text-slate-400">Families</span>
          <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono text-rose-300">E</kbd>
          <span className="text-rose-400">Evac</span>
        </div>
      )}

      {/* Shortcuts Modal Dialog */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard Shortcuts"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsOpen(false)
          }}
        >
          <div className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-xs">
                  <Keyboard className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Keyboard Shortcuts</h2>
                  <p className="text-xs text-slate-500">Quick navigation & power actions</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
                aria-label="Close shortcuts modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Content / Shortcuts Tables */}
            <div className="max-h-[460px] overflow-y-auto p-6 space-y-6">
              {/* Global Hotkeys */}
              <div>
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                  <Zap className="h-3.5 w-3.5 text-amber-500" />
                  <span>Global Hotkeys</span>
                </div>
                <div className="overflow-hidden rounded-xl border border-slate-200 divide-y divide-slate-100 text-sm">
                  <div className="flex items-center justify-between px-3.5 py-2.5 bg-white">
                    <span className="text-slate-700 font-medium">Open Command Palette</span>
                    <div className="flex items-center gap-1">
                      <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 shadow-xs">{modifier}</kbd>
                      <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 shadow-xs">K</kbd>
                    </div>
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2.5 bg-white">
                    <span className="text-slate-700 font-medium">Toggle School Copilot</span>
                    <div className="flex items-center gap-1">
                      <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 shadow-xs">{modifier}</kbd>
                      <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 shadow-xs">J</kbd>
                    </div>
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2.5 bg-white">
                    <span className="text-slate-700 font-medium">Open Shortcuts Cheatsheet</span>
                    <kbd className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-xs">?</kbd>
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2.5 bg-white">
                    <span className="text-slate-700 font-medium">Close Modal / Overlay</span>
                    <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 shadow-xs">esc</kbd>
                  </div>
                </div>
              </div>

              {/* Sequential Go-To Navigation */}
              <div>
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                  <Navigation className="h-3.5 w-3.5 text-sky-500" />
                  <span>Sequential Go-To Navigation (Press G then key)</span>
                </div>
                <div className="overflow-hidden rounded-xl border border-slate-200 divide-y divide-slate-100 text-sm">
                  <div className="flex items-center justify-between px-3.5 py-2.5 bg-white">
                    <span className="text-slate-700 font-medium">Dashboard Command Center</span>
                    <div className="flex items-center gap-1">
                      <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 shadow-xs">G</kbd>
                      <span className="text-xs text-slate-400">then</span>
                      <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 shadow-xs">D</kbd>
                    </div>
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2.5 bg-white">
                    <span className="text-slate-700 font-medium">Door Attendance Tablet</span>
                    <div className="flex items-center gap-1">
                      <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 shadow-xs">G</kbd>
                      <span className="text-xs text-slate-400">then</span>
                      <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 shadow-xs">A</kbd>
                    </div>
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2.5 bg-white">
                    <span className="text-slate-700 font-medium">Staff & Timeclock</span>
                    <div className="flex items-center gap-1">
                      <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 shadow-xs">G</kbd>
                      <span className="text-xs text-slate-400">then</span>
                      <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 shadow-xs">S</kbd>
                    </div>
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2.5 bg-white">
                    <span className="text-slate-700 font-medium">Family Household 360</span>
                    <div className="flex items-center gap-1">
                      <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 shadow-xs">G</kbd>
                      <span className="text-xs text-slate-400">then</span>
                      <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 shadow-xs">F</kbd>
                    </div>
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2.5 bg-rose-50/40">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="h-4 w-4 text-rose-600" />
                      <span className="text-rose-900 font-semibold">Emergency Evacuation Roll Call</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <kbd className="rounded border border-rose-200 bg-white px-2 py-1 text-xs font-semibold text-rose-700 shadow-xs">G</kbd>
                      <span className="text-xs text-rose-400">then</span>
                      <kbd className="rounded border border-rose-200 bg-white px-2 py-1 text-xs font-semibold text-rose-700 shadow-xs">E</kbd>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="border-t border-slate-100 bg-slate-50/80 px-6 py-3 text-right">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
