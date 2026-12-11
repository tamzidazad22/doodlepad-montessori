'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { IdCard, Printer, RefreshCw, X } from 'lucide-react'
import { buildKioskBadge, formatStudentCode, type KioskStudent } from '@/lib/kiosk-badges'

// Prints cut-out classroom-tablet login cards for young learners (ages 3–8): each card shows the
// child's avatar, student name, grade level, sign-in username, and their secret login code.
const PRINT_CSS = `
@media print {
  html, body {
    background: #fff !important;
    color: #000 !important;
    margin: 0 !important;
    padding: 0 !important;
    overflow: visible !important;
    height: auto !important;
  }
  body > *:not(#kiosk-dialog-root):not([role="dialog"]) {
    display: none !important;
  }
  #kiosk-dialog-root,
  div[role="dialog"] {
    position: static !important;
    inset: auto !important;
    width: 100% !important;
    height: auto !important;
    overflow: visible !important;
    background: transparent !important;
    padding: 0 !important;
    margin: 0 !important;
    display: block !important;
  }
  #kiosk-dialog-root > div,
  div[role="dialog"] > div {
    position: static !important;
    box-shadow: none !important;
    border: none !important;
    padding: 0 !important;
    margin: 0 !important;
    width: 100% !important;
    max-width: 100% !important;
    background: transparent !important;
  }
  #kiosk-print {
    position: relative !important;
    display: block !important;
    width: 100% !important;
    margin: 0 !important;
    padding: 0 !important;
  }
  .print\\:hidden,
  button,
  [role="status"],
  [role="alert"] {
    display: none !important;
  }
  .kiosk-grid {
    display: grid !important;
    grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
    gap: 14px !important;
  }
  .kiosk-card {
    break-inside: avoid !important;
    page-break-inside: avoid !important;
    background: #ffffff !important;
    border: 2px dashed #cbd5e1 !important;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  @page {
    size: portrait;
    margin: 12mm;
  }
}
`

export default function KioskBadgeSheet({
  students,
  schoolName,
  schoolId,
  open: controlledOpen,
  onOpenChange,
  hideTrigger,
}: {
  students: KioskStudent[]
  schoolName?: string
  schoolId?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  hideTrigger?: boolean
}) {
  const [internalOpen, setInternalOpen] = useState(false)
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen
  const setIsOpen = (v: boolean) => {
    setInternalOpen(v)
    onOpenChange?.(v)
  }
  const [syncing, setSyncing] = useState(false)
  const [syncMessage, setSyncMessage] = useState('')
  const [syncError, setSyncError] = useState('')
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const syncPins = async () => {
    setSyncing(true)
    setSyncError('')
    setSyncMessage('')
    try {
      const res = await fetch('/api/students/kiosk-sync', { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setSyncError(data.error || 'The PINs could not be synced. Try again.')
        return
      }
      const count: number = typeof data.count === 'number' ? data.count : 0
      setSyncMessage(
        count === 0
          ? 'Every learner already has a tablet sign-in.'
          : `Synced ${count} student PIN${count === 1 ? '' : 's'}.`,
      )
    } catch {
      setSyncError('The PINs could not be synced. Try again.')
    } finally {
      setSyncing(false)
    }
  }

  // Origin is only known in the browser; fall back to a relative link for server render safety.
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const badges = useMemo(
    () => students.map((student) => buildKioskBadge(origin, student, schoolId)),
    [students, origin, schoolId],
  )

  const printedOn = new Date().toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const dialogElement = isOpen ? (
    <div
      id="kiosk-dialog-root"
      role="dialog"
      aria-modal="true"
      aria-label="Student sign-in cards"
      className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-slate-900/50 p-4"
      onClick={() => setIsOpen(false)}
    >
      <div
        className="relative my-6 w-full max-w-4xl rounded-2xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <style>{PRINT_CSS}</style>

        <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
          <div>
            <h2 className="text-lg font-bold text-[var(--navy)]">Student sign-in cards</h2>
            <p className="text-sm text-[var(--slate)]">
              Printable login cards for learners. Cut out along the dashed lines for students to keep at their desk or at home.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={syncPins}
              disabled={syncing}
              aria-busy={syncing}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--line)] bg-white px-4 py-2 text-sm font-semibold text-[var(--navy)] transition-colors hover:bg-[var(--bg-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] disabled:opacity-40"
            >
              <RefreshCw className={`h-4 w-4 text-[var(--emerald-dark)] ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing…' : 'Sync PINs for tablet sign-in'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={badges.length === 0}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--navy-hover)] disabled:opacity-40"
            >
              <Printer className="h-4 w-4" />
              Print
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close"
              className="rounded-md p-1.5 text-[var(--slate)] hover:bg-[var(--bg-soft)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {syncMessage && (
          <p role="status" className="mb-4 text-sm font-semibold text-[var(--emerald-dark)] print:hidden">
            {syncMessage}
          </p>
        )}
        {syncError && (
          <p role="alert" className="mb-4 text-sm text-red-700 print:hidden">
            {syncError}
          </p>
        )}

        <div id="kiosk-print">
          <div className="mb-4 border-b-2 border-[var(--navy)] pb-2.5">
            <h1 className="text-xl font-bold text-[var(--navy)]">Student sign-in cards</h1>
            <p className="text-sm text-[var(--slate)]">
              {schoolName ? `${schoolName} · ` : ''}
              {badges.length} card{badges.length === 1 ? '' : 's'} · {printedOn}
            </p>
          </div>

          {badges.length === 0 ? (
            <p className="py-6 text-center text-[var(--slate)]">No active learners to print yet.</p>
          ) : (
            <div className="kiosk-grid grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {badges.map((badge) => (
                <div
                  key={badge.id}
                  className="kiosk-card flex flex-col items-center justify-between rounded-xl border-2 border-dashed border-slate-300 bg-white p-4 text-center"
                >
                  <div className="flex w-full flex-col items-center">
                    <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-full border border-emerald-100 bg-emerald-50 text-3xl shadow-sm">
                      {badge.avatar}
                    </div>
                    <p className="max-w-full truncate text-base font-bold text-slate-900" title={badge.name}>
                      {badge.name}
                    </p>
                    {badge.grade && (
                      <span className="mt-1 inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                        {badge.grade}
                      </span>
                    )}
                    <p className="mt-2.5 text-xs text-slate-500">
                      Username: <span className="font-semibold text-[var(--navy)]">{badge.identifier}</span>
                    </p>
                  </div>

                  <div className="mt-3.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-center">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      SECRET CODE
                    </p>
                    <p className="font-mono text-xl font-bold tracking-[0.2em] text-[var(--navy)]">
                      {formatStudentCode(badge.pinHint)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <p className="mt-4 border-t border-[var(--line)] pt-2.5 text-xs text-slate-500">
            These cards contain learner login credentials. Cut along the dashed lines and distribute to students or keep with classroom devices.
          </p>
        </div>
      </div>
    </div>
  ) : null

  return (
    <>
      {!hideTrigger && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3.5 py-2 text-sm font-semibold text-[var(--navy)] shadow-sm transition-colors hover:bg-[var(--bg-soft)]"
        >
          <IdCard className="h-4 w-4 text-[var(--emerald-dark)]" />
          🪪 Student sign-in cards
        </button>
      )}

      {mounted && typeof document !== 'undefined' && dialogElement
        ? createPortal(dialogElement, document.body)
        : dialogElement}
    </>
  )
}
