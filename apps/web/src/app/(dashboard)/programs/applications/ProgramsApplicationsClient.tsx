'use client'

import { useState, useMemo, useEffect } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  Link2,
  Check,
  Clock,
  ChevronLeft,
  ChevronDown,
  Users,
  Ticket,
} from 'lucide-react'
import type { Program } from '@/lib/classes'

interface Application {
  id: string
  program_id: string
  child_name: string
  child_age: string
  caregiver_name: string
  caregiver_relationship: string | null
  caregiver_email: string
  caregiver_phone: string | null
  waiver_signed: boolean
  waiver_signed_at: string | null
  status: string
  created_at: string
}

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
  applications: Application[]
  registrations: Registration[]
  initialTab?: 'applications' | 'dropin'
}

export default function ProgramsApplicationsClient({
  schoolId,
  schoolName,
  programs,
  applications,
  registrations,
  initialTab = 'applications',
}: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const tabParam = searchParams.get('tab')

  const [activeTab, setActiveTab] = useState<'applications' | 'dropin'>(() => {
    if (tabParam === 'dropin' || initialTab === 'dropin') return 'dropin'
    return 'applications'
  })

  useEffect(() => {
    if (tabParam === 'dropin') {
      setActiveTab('dropin')
    } else if (tabParam === 'applications') {
      setActiveTab('applications')
    }
  }, [tabParam])

  const handleTabChange = (nextTab: 'applications' | 'dropin') => {
    setActiveTab(nextTab)
    const params = new URLSearchParams(searchParams.toString())
    params.set('tab', nextTab)
    router.push(`/programs/applications?${params.toString()}`)
  }

  const [copiedAppId, setCopiedAppId] = useState<string | null>(null)
  const [copiedDropinId, setCopiedDropinId] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const applicationsByProgram = useMemo(() => {
    const map = new Map<string, Application[]>()
    for (const app of applications) {
      const list = map.get(app.program_id) || []
      list.push(app)
      map.set(app.program_id, list)
    }
    return map
  }, [applications])

  const registrationsByProgram = useMemo(() => {
    const map = new Map<string, Registration[]>()
    for (const reg of registrations) {
      const list = map.get(reg.program_id) || []
      list.push(reg)
      map.set(reg.program_id, list)
    }
    return map
  }, [registrations])

  const copyApplicationLink = async (programId: string) => {
    const url = `${window.location.origin}/programs/apply/${programId}`
    await navigator.clipboard.writeText(url)
    setCopiedAppId(programId)
    setTimeout(() => setCopiedAppId(null), 2000)
  }

  const copyDropinLink = async (programId: string) => {
    const url = `${window.location.origin}/programs/checkout/${programId}`
    await navigator.clipboard.writeText(url)
    setCopiedDropinId(programId)
    setTimeout(() => setCopiedDropinId(null), 2000)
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
          Admissions &amp; Registration
        </h1>
        <p className="text-sm text-[var(--slate)] max-w-xl">
          Review cohort applications, caregiver waivers, and manage guest drop-in checkout passes.
        </p>
      </header>

      {/* Navigation Tab Bar */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--line)]">
        <button
          type="button"
          onClick={() => handleTabChange('applications')}
          className={`-mb-px inline-flex items-center gap-2 border-b-2 px-1 pb-3 text-sm font-bold transition-colors ${
            activeTab === 'applications'
              ? 'border-[var(--emerald)] text-[var(--navy)]'
              : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
          }`}
        >
          Cohort Applications
          <span className="rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--navy)]">
            {applications.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => handleTabChange('dropin')}
          className={`-mb-px ml-2 inline-flex items-center gap-2 border-b-2 px-1 pb-3 text-sm font-bold transition-colors ${
            activeTab === 'dropin'
              ? 'border-[var(--emerald)] text-[var(--navy)]'
              : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
          }`}
        >
          Drop-In &amp; Guest Passes
          <span className="rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--navy)]">
            {registrations.length}
          </span>
        </button>
      </div>

      {activeTab === 'applications' ? (
        <section className="space-y-4">
          {programs.map((program) => {
            const apps = applicationsByProgram.get(program.id) || []
            const isCopied = copiedAppId === program.id

            return (
              <div
                key={program.id}
                className="rounded-xl border border-[var(--line)] bg-white shadow-sm"
              >
                <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6">
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-[var(--navy)] truncate">
                      {program.name}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {program.age_band} · {program.meeting_location || 'Campus'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyApplicationLink(program.id)}
                    className={`inline-flex w-full sm:w-auto justify-center items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${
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
                        <span>Copy Application Link</span>
                      </>
                    )}
                  </button>
                </div>

                {apps.length > 0 ? (
                  <div className="divide-y divide-slate-100">
                    {apps.map((app) => {
                      const isExpanded = expandedId === app.id
                      const hasAttendingAdult = Boolean(
                        app.caregiver_relationship || app.waiver_signed,
                      )

                      return (
                        <div key={app.id}>
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            aria-controls={`application-details-${app.id}`}
                            onClick={() => setExpandedId(isExpanded ? null : app.id)}
                            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500 sm:gap-4 sm:px-6"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-[var(--navy)]">
                                {app.child_name}
                              </p>
                              <p className="truncate text-xs text-slate-500">
                                {hasAttendingAdult
                                  ? `Attending adult: ${app.caregiver_name}${app.caregiver_relationship ? ` (${app.caregiver_relationship})` : ''}`
                                  : `${app.caregiver_name} · ${app.caregiver_email}`}
                              </p>
                            </div>
                            <div className="flex shrink-0 flex-wrap items-center gap-2">
                              <span
                                className={`inline-flex rounded-full border px-2 py-1 text-[10px] font-semibold ${
                                  app.waiver_signed
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                    : 'border-slate-200 bg-slate-100 text-slate-600'
                                }`}
                              >
                                {app.waiver_signed ? 'Caregiver Waiver Signed' : 'Independent / N/A'}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                  app.status === 'approved'
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                    : app.status === 'rejected'
                                      ? 'border-red-200 bg-red-50 text-red-700'
                                      : 'border-amber-200 bg-amber-50 text-amber-700'
                                }`}
                              >
                                {app.status === 'approved' ? (
                                  <Check className="h-3 w-3" />
                                ) : (
                                  <Clock className="h-3 w-3" />
                                )}
                                {app.status || 'pending'}
                              </span>
                              <span className="hidden text-[11px] text-slate-400 sm:inline">
                                {new Date(app.created_at).toLocaleDateString()}
                              </span>
                              <ChevronDown
                                aria-hidden="true"
                                className={`h-4 w-4 text-slate-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                              />
                            </div>
                          </button>

                          {isExpanded && (
                            <div
                              id={`application-details-${app.id}`}
                              className="grid gap-4 border-t border-slate-100 bg-slate-50 px-6 py-4 text-sm sm:grid-cols-2"
                            >
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                                  {hasAttendingAdult ? 'Attending adult' : 'Parent or guardian contact'}
                                </p>
                                <p className="mt-1 font-medium text-[var(--navy)]">
                                  {app.caregiver_name}
                                  {app.caregiver_relationship
                                    ? ` (${app.caregiver_relationship})`
                                    : ''}
                                </p>
                                <p className="mt-1 text-xs text-slate-600">
                                  {app.caregiver_email}
                                  {app.caregiver_phone ? ` · ${app.caregiver_phone}` : ''}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                                  Attendance waiver
                                </p>
                                <p className="mt-1 font-medium text-[var(--navy)]">
                                  {app.waiver_signed ? 'Signed' : 'Not required'}
                                </p>
                                {app.waiver_signed_at && (
                                  <p className="mt-1 text-xs text-slate-600">
                                    Accepted {new Date(app.waiver_signed_at).toLocaleString()}
                                  </p>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="px-6 py-8 text-center">
                    <Users className="mx-auto h-5 w-5 text-slate-300" />
                    <p className="mt-2 text-xs text-slate-400">
                      No applications yet. Share the link to start receiving applications.
                    </p>
                  </div>
                )}
              </div>
            )
          })}
        </section>
      ) : (
        <section className="space-y-4">
          {programs.map((program) => {
            const regs = registrationsByProgram.get(program.id) || []
            const totalTickets = regs.reduce((sum, r) => sum + (r.ticket_count || 1), 0)
            const isCopied = copiedDropinId === program.id

            return (
              <div
                key={program.id}
                className="rounded-xl border border-[var(--line)] bg-white shadow-sm"
              >
                <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6">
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
                    onClick={() => void copyDropinLink(program.id)}
                    className={`inline-flex w-full sm:w-auto justify-center items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${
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
      )}
    </div>
  )
}
