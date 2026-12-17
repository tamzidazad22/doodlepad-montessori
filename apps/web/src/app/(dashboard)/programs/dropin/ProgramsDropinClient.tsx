'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import {
  Link2,
  Check,
  ChevronLeft,
  Ticket,
} from 'lucide-react'
import type { Program } from '@/lib/classes'

interface Registration {
  id: string
  program_id: string
  attendee_name: string
  attendee_email: string
  ticket_count: number
  event_date: string | null
  created_at: string
}

interface Props {
  schoolId: string
  schoolName: string
  programs: Program[]
  registrations: Registration[]
}

export default function ProgramsDropinClient({
  schoolId,
  schoolName,
  programs,
  registrations,
}: Props) {
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const registrationsByProgram = useMemo(() => {
    const map = new Map<string, Registration[]>()
    for (const reg of registrations) {
      const list = map.get(reg.program_id) || []
      list.push(reg)
      map.set(reg.program_id, list)
    }
    return map
  }, [registrations])

  const copyLink = async (programId: string) => {
    const url = `${window.location.origin}/programs/checkout/${programId}`
    await navigator.clipboard.writeText(url)
    setCopiedId(programId)
    setTimeout(() => setCopiedId(null), 2000)
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      <header className="space-y-1">
        <Link
          href="/programs"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[var(--navy)] transition-colors"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Back to Programs</span>
        </Link>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--navy)]">
          Drop-In & Guest Passes
        </h1>
        <p className="text-sm text-[var(--slate)] max-w-xl">
          Share checkout links for workshops, community events, and drop-in sessions. Guests register without an account.
        </p>
      </header>

      <section className="space-y-4">
        {programs.map((program) => {
          const regs = registrationsByProgram.get(program.id) || []
          const totalTickets = regs.reduce((sum, r) => sum + (r.ticket_count || 1), 0)
          const isCopied = copiedId === program.id

          return (
            <div
              key={program.id}
              className="rounded-xl border border-[var(--line)] bg-white shadow-sm"
            >
              <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-6 py-4">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[var(--navy)] truncate">
                    {program.name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {program.age_band} · {regs.length} registrations · {totalTickets} tickets
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void copyLink(program.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${
                    isCopied
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                      : 'border-[var(--line)] bg-slate-50 text-[var(--navy)] hover:bg-slate-100'
                  }`}
                >
                  {isCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="h-3.5 w-3.5" />
                      <span>Copy Checkout Link</span>
                    </>
                  )}
                </button>
              </div>

              {regs.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {regs.map((reg) => (
                    <div
                      key={reg.id}
                      className="flex items-center justify-between gap-4 px-6 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--navy)] truncate">
                          {reg.attendee_name}
                        </p>
                        <p className="text-xs text-slate-500">{reg.attendee_email}</p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--navy)]">
                          <Ticket className="h-3.5 w-3.5 text-slate-400" />
                          {reg.ticket_count || 1}
                        </span>
                        {reg.event_date && (
                          <span className="text-[11px] text-slate-400">
                            {new Date(reg.event_date).toLocaleDateString()}
                          </span>
                        )}
                        <span className="text-[11px] text-slate-400">
                          {new Date(reg.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="px-6 py-8 text-center">
                  <Ticket className="mx-auto h-5 w-5 text-slate-300" />
                  <p className="mt-2 text-xs text-slate-400">
                    No registrations yet. Share the checkout link to start.
                  </p>
                </div>
              )}
            </div>
          )
        })}
      </section>
    </div>
  )
}
