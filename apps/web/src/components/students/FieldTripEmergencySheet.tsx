'use client'

import { useState } from 'react'
import { ClipboardList, Printer, X, AlertTriangle } from 'lucide-react'
import type { FieldTripStudent } from '@/lib/field-trip-server'

// Prints a clipboard-ready emergency roster for a field trip: who to call, what each child is
// allergic to, who may collect them, and whether the trip waiver is signed.
const PRINT_CSS = `
@media print {
  body * { visibility: hidden !important; }
  #fieldtrip-print, #fieldtrip-print * { visibility: visible !important; }
  #fieldtrip-print { position: absolute; left: 0; top: 0; width: 100%; }
  .fieldtrip-row { break-inside: avoid; }
  @page { margin: 12mm; }
}
`

function Contacts({ people }: { people: FieldTripStudent['emergencyContacts'] }) {
  if (!people.length) return <span className="text-[var(--slate)]">Not on file</span>
  return (
    <ul className="space-y-0.5">
      {people.map((p, i) => (
        <li key={i}>
          <span className="font-semibold text-[var(--navy)]">{p.phone || '—'}</span>{' '}
          <span className="text-[var(--slate)]">
            {p.name}
            {p.relationship ? ` (${p.relationship})` : ''}
          </span>
        </li>
      ))}
    </ul>
  )
}

export default function FieldTripEmergencySheet({
  roster,
  schoolName,
  open: controlledOpen,
  onOpenChange,
  hideTrigger,
}: {
  roster: FieldTripStudent[]
  schoolName?: string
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
  const printedOn = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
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
          <ClipboardList className="h-4 w-4 text-[var(--emerald-dark)]" />
          Print field trip emergency roster
        </button>
      )}

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Field trip emergency roster"
          className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-slate-900/50 p-4"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="relative my-6 w-full max-w-4xl rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <style>{PRINT_CSS}</style>

            <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
              <h2 className="text-lg font-bold text-[var(--navy)]">Field trip emergency roster</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  disabled={roster.length === 0}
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

            <div id="fieldtrip-print" className="text-sm">
              <div className="mb-3 border-b-2 border-[var(--navy)] pb-2">
                <h1 className="text-xl font-bold text-[var(--navy)]">
                  Field trip emergency roster
                </h1>
                <p className="text-[var(--slate)]">
                  {schoolName ? `${schoolName} · ` : ''}
                  {roster.length} student{roster.length === 1 ? '' : 's'} · {printedOn}
                </p>
              </div>

              {roster.length === 0 ? (
                <p className="py-6 text-center text-[var(--slate)]">
                  No active students to list yet.
                </p>
              ) : (
                <div className="divide-y divide-[var(--line)]">
                  {/* Column header (prints too) */}
                  <div className="hidden grid-cols-[1.4fr_2fr_1.6fr_0.8fr] gap-3 pb-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--slate)] md:grid print:grid">
                    <span>Student</span>
                    <span>Emergency contacts</span>
                    <span>Allergies &amp; medical</span>
                    <span>Pickup &amp; waiver</span>
                  </div>
                  {roster.map((s) => (
                    <div
                      key={s.id}
                      className="fieldtrip-row grid grid-cols-1 gap-3 py-2.5 md:grid-cols-[1.4fr_2fr_1.6fr_0.8fr] print:grid-cols-[1.4fr_2fr_1.6fr_0.8fr]"
                    >
                      <div>
                        <p className="font-bold text-[var(--navy)]">{s.name}</p>
                        {s.grade && <p className="text-[var(--slate)]">{s.grade}</p>}
                      </div>

                      <div className="text-[13px]">
                        <Contacts people={s.emergencyContacts} />
                      </div>

                      <div className="space-y-1 text-[13px]">
                        {s.carriesEpipen && (
                          <span className="inline-flex items-center gap-1 rounded border-2 border-red-600 bg-red-600 px-1.5 py-0.5 text-[11px] font-extrabold uppercase text-white">
                            <AlertTriangle className="h-3 w-3" />
                            EpiPen{s.epipenLocation ? ` · ${s.epipenLocation}` : ''}
                          </span>
                        )}
                        {s.allergies ? (
                          <p className="font-semibold text-red-700">⚠ {s.allergies}</p>
                        ) : (
                          !s.carriesEpipen && <p className="text-[var(--slate)]">No allergies on file</p>
                        )}
                        {s.medicalNotes && <p className="text-[var(--navy)]">{s.medicalNotes}</p>}
                      </div>

                      <div className="space-y-1 text-[13px]">
                        {s.pickupPeople.length > 0 ? (
                          <p className="text-[var(--navy)]">
                            <span className="font-semibold">Pickup:</span>{' '}
                            {s.pickupPeople.map((p) => p.name).join(', ')}
                          </p>
                        ) : (
                          <p className="text-[var(--slate)]">Pickup: not on file</p>
                        )}
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            s.waiverSigned
                              ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          Waiver: {s.waiverSigned ? 'Signed' : 'Missing'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <p className="mt-4 border-t border-[var(--line)] pt-2 text-[11px] text-[var(--slate)]">
                Confidential — for trip supervision only. Return to the school office after the trip.
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
