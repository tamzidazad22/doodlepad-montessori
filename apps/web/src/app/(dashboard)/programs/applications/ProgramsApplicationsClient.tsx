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

      {/* Clean Underline Tab Navigation */}
      <div className="space-y-6">
        <div role="tablist" aria-label="Admissions and registration tabs" className="relative flex gap-1 border-b border-[#E2E8F0]">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'applications'}
            onClick={() => handleTabChange('applications')}
            className={`-mb-px inline-flex items-center gap-2 rounded-t-[6px] border-b-2 px-4 py-3 text-sm transition-all ${
              activeTab === 'applications'
                ? 'border-[#10B981] bg-transparent font-bold text-[#0F172A]'
                : 'border-transparent font-semibold text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
            }`}
          >
            Cohort applications
            <span
              className={`inline-flex items-center justify-center rounded-[4px] px-1.5 py-0.5 text-[11px] font-bold ${
                activeTab === 'applications'
                  ? 'bg-[#ECFDF5] text-[#0E9E72]'
                  : 'bg-[#F1F5F9] text-[#64748B]'
              }`}
            >
              {applications.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'dropin'}
            onClick={() => handleTabChange('dropin')}
            className={`-mb-px inline-flex items-center gap-2 rounded-t-[6px] border-b-2 px-4 py-3 text-sm transition-all ${
              activeTab === 'dropin'
                ? 'border-[#10B981] bg-transparent font-bold text-[#0F172A]'
                : 'border-transparent font-semibold text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
            }`}
          >
            Drop-in &amp; guest passes
            <span
              className={`inline-flex items-center justify-center rounded-[4px] px-1.5 py-0.5 text-[11px] font-bold ${
                activeTab === 'dropin'
                  ? 'bg-[#ECFDF5] text-[#0E9E72]'
                  : 'bg-[#F1F5F9] text-[#64748B]'
              }`}
            >
              {registrations.length}
            </span>
          </button>
        </div>

        <div>
          {activeTab === 'applications' ? (
            <section className="space-y-4">
              {programs.map((program) => {
                const apps = applicationsByProgram.get(program.id) || []
                const isCopied = copiedAppId === program.id

                return (
                  <div
                    key={program.id}
                    className="rounded-[12px] border border-slate-200 bg-white shadow-sm"
                  >
                    <div className="flex flex-col gap-3 border-b border-[#E2E8F0] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6">
                      <div className="min-w-0">
                        <h2 className="truncate text-sm font-bold text-[#0F172A]">
                          {program.name}
                        </h2>
                        <p className="text-xs text-[#64748B]">
                          {program.age_band} · {program.meeting_location || 'Campus'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void copyApplicationLink(program.id)}
                        className={`inline-flex w-full items-center justify-center gap-1.5 rounded-[7px] border-2 px-3 py-1.5 text-xs font-bold transition-all sm:w-auto ${
                          isCopied
                            ? 'border-[#0F172A] bg-[#ECFDF5] text-[#0E9E72] shadow-[2px_2px_0_#0F172A]'
                            : 'border-[#0F172A] bg-white text-[#0F172A] shadow-[3px_3px_0_#0F172A] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#F8FAFC] hover:shadow-[4px_4px_0_#0F172A]'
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
                            <span>Copy application link</span>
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
                                className={`inline-flex rounded-[6px] border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                                  app.waiver_signed
                                    ? 'border-[#10B981]/30 bg-[#ECFDF5] text-[#0E9E72]'
                                    : 'border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B]'
                                }`}
                              >
                                {app.waiver_signed ? 'Caregiver waiver signed' : 'Independent / N/A'}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                                  app.status === 'approved'
                                    ? 'border-[#10B981]/30 bg-[#ECFDF5] text-[#0E9E72]'
                                    : app.status === 'rejected'
                                      ? 'border-[#DC2626]/30 bg-[#FEF2F2] text-[#DC2626]'
                                      : 'border-[#D97706]/30 bg-[#FFFBEB] text-[#D97706]'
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
                className="rounded-[12px] border border-slate-200 bg-white shadow-sm"
              >
                <div className="flex flex-col gap-3 border-b border-[#E2E8F0] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6">
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-bold text-[#0F172A]">
                      {program.name}
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      {program.age_band} · {regs.length} registrations · {totalTickets} tickets
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyDropinLink(program.id)}
                    className={`inline-flex w-full items-center justify-center gap-1.5 rounded-[7px] border-2 px-3 py-1.5 text-xs font-bold transition-all sm:w-auto ${
                      isCopied
                        ? 'border-[#0F172A] bg-[#ECFDF5] text-[#0E9E72] shadow-[2px_2px_0_#0F172A]'
                        : 'border-[#0F172A] bg-white text-[#0F172A] shadow-[3px_3px_0_#0F172A] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#F8FAFC] hover:shadow-[4px_4px_0_#0F172A]'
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
                        <span>Copy checkout link</span>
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
      </div>
    </div>
  )
}
