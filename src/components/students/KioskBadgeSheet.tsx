'use client'

import { useMemo, useState } from 'react'
import { Printer, QrCode, RefreshCw, X } from 'lucide-react'
import { buildKioskBadge, formatStudentCode, type KioskStudent } from '@/lib/kiosk-badges'

// Prints cut-out classroom-tablet login cards for young learners (ages 3–8): each card shows the
// child's picture, a scannable code that opens the kiosk sign-in with their name pre-filled, and a
// space for their 4-digit secret code. Mirrors the picture-and-PIN flow in YoungLearnerLogin.
const PRINT_CSS = `
@media print {
  body * { visibility: hidden !important; }
  #kiosk-print, #kiosk-print * { visibility: visible !important; }
  #kiosk-print { position: absolute; left: 0; top: 0; width: 100%; }
  .kiosk-card { break-inside: avoid; }
  @page { margin: 12mm; }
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

  return (
    <>
      {!hideTrigger && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3.5 py-2 text-sm font-semibold text-[var(--navy)] shadow-sm transition-colors hover:bg-[var(--bg-soft)]"
        >
          <QrCode className="h-4 w-4 text-[var(--emerald-dark)]" />
          🪪 Kiosk PIN & QR cards
        </button>
      )}

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Kiosk sign-in cards"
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
                <h2 className="text-lg font-bold text-[var(--navy)]">Kiosk sign-in cards</h2>
                <p className="text-sm text-[var(--slate)]">
                  Cut-out tablet login cards for young learners. Scan the code or tap the picture,
                  then enter the 6-digit code.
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
              <div className="mb-3 border-b-2 border-[var(--navy)] pb-2">
                <h1 className="text-xl font-bold text-[var(--navy)]">Classroom kiosk sign-in cards</h1>
                <p className="text-sm text-[var(--slate)]">
                  {schoolName ? `${schoolName} · ` : ''}
                  {badges.length} card{badges.length === 1 ? '' : 's'} · {printedOn}
                </p>
              </div>

              {badges.length === 0 ? (
                <p className="py-6 text-center text-[var(--slate)]">No active learners to print yet.</p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {badges.map((badge) => (
                    <div
                      key={badge.id}
                      className="kiosk-card flex flex-col items-center rounded-[13px] border-2 border-dashed border-[var(--line)] p-3 text-center"
                    >
                      <div className="mb-1 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--emerald-tint)] text-3xl">
                        {badge.avatar}
                      </div>
                      <p className="truncate text-sm font-bold text-[var(--navy)]">{badge.name}</p>
                      {badge.grade && <p className="text-xs text-[var(--slate)]">{badge.grade}</p>}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={badge.qrDataUri}
                        alt={`Sign-in code for ${badge.name}`}
                        width={120}
                        height={120}
                        className="my-2 h-[120px] w-[120px]"
                      />
                      <p className="text-[11px] text-[var(--slate)]">
                        Name: <span className="font-semibold text-[var(--navy)]">{badge.identifier}</span>
                      </p>
                      <div className="mt-1.5 w-full rounded-lg bg-[var(--bg-soft)] px-2 py-1.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--slate)]">
                          Secret code
                        </p>
                        <p className="font-mono text-lg font-bold tracking-[0.2em] text-[var(--navy)]">
                          {formatStudentCode(badge.pinHint)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <p className="mt-4 border-t border-[var(--line)] pt-2 text-[11px] text-[var(--slate)]">
                The secret code shown is a suggested starter. Confirm or reset each learner&apos;s code
                with your school, then keep these cards with the classroom tablet.
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
