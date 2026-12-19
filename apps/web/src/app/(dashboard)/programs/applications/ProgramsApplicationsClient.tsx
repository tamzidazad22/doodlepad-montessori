'use client'

import { useState, useMemo, useEffect } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  Link2,
  Check,
  ChevronLeft,
  ChevronDown,
  Users,
  Ticket,
  Settings2,
  Filter,
  X,
  RotateCcw,
  Loader2,
} from 'lucide-react'
import type { Program } from '@/lib/classes'
import ProgramFormDesignerModal from './ProgramFormDesignerModal'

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
  form_responses: Record<string, unknown> | null
  deposit_amount: number
  deposit_status: string
  payment_reference: string | null
  paid_at: string | null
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
  programs,
  applications,
  registrations,
  initialTab = 'applications',
}: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const tabParam = searchParams.get('tab')

  const activeTab: 'applications' | 'dropin' =
    tabParam === 'dropin' || (tabParam !== 'applications' && initialTab === 'dropin')
      ? 'dropin'
      : 'applications'

  const handleTabChange = (nextTab: 'applications' | 'dropin') => {
    const params = new URLSearchParams(searchParams.toString())
    params.set('tab', nextTab)
    router.push(`/programs/applications?${params.toString()}`)
  }

  const programParam = searchParams.get('program')
  const statusParam = searchParams.get('status') || 'all'

  const handleProgramChange = (programId: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (programId === 'all') {
      params.delete('program')
    } else {
      params.set('program', programId)
    }
    router.push(`/programs/applications?${params.toString()}`)
  }

  const handleStatusChange = (status: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (status === 'all') {
      params.delete('status')
    } else {
      params.set('status', status)
    }
    router.push(`/programs/applications?${params.toString()}`)
  }

  const filteredPrograms = useMemo(() => {
    if (!programParam) return programs
    return programs.filter((p) => p.id === programParam)
  }, [programs, programParam])

  const [appsList, setAppsList] = useState<Application[]>(applications)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)

  useEffect(() => {
    setAppsList(applications)
  }, [applications])

  // Counts based on current program selection
  const programScopedApps = useMemo(() => {
    if (!programParam || programParam === 'all') return appsList
    return appsList.filter((a) => a.program_id === programParam)
  }, [appsList, programParam])

  const counts = useMemo(() => {
    let pending = 0
    let approved = 0
    let declined = 0
    for (const app of programScopedApps) {
      if (!app.status || app.status === 'pending') {
        pending++
      } else if (app.status === 'approved') {
        approved++
      } else if (app.status === 'rejected' || app.status === 'declined') {
        declined++
      }
    }
    return {
      total: programScopedApps.length,
      pending,
      approved,
      declined,
    }
  }, [programScopedApps])

  // Filter rendered applications by both program and status
  const filteredApps = useMemo(() => {
    return appsList.filter((app) => {
      if (programParam && programParam !== 'all' && app.program_id !== programParam) {
        return false
      }
      if (statusParam === 'pending') {
        return !app.status || app.status === 'pending'
      }
      if (statusParam === 'approved') {
        return app.status === 'approved'
      }
      if (statusParam === 'declined' || statusParam === 'rejected') {
        return app.status === 'rejected' || app.status === 'declined'
      }
      return true
    })
  }, [appsList, programParam, statusParam])

  const applicationsByProgram = useMemo(() => {
    const map = new Map<string, Application[]>()
    for (const app of filteredApps) {
      const list = map.get(app.program_id) || []
      list.push(app)
      map.set(app.program_id, list)
    }
    return map
  }, [filteredApps])

  const [copiedAppId, setCopiedAppId] = useState<string | null>(null)
  const [copiedDropinId, setCopiedDropinId] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)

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

  const handleStatusUpdate = async (
    applicationId: string,
    newStatus: 'approved' | 'rejected' | 'pending',
  ) => {
    setUpdatingId(applicationId)
    setStatusError(null)

    const previousApps = appsList
    // Optimistic update
    setAppsList((prev) =>
      prev.map((app) =>
        app.id === applicationId ? { ...app, status: newStatus } : app,
      ),
    )

    try {
      const res = await fetch(`/api/programs/applications/${applicationId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Failed to update application status.')
      }
      if (data.application) {
        setAppsList((prev) =>
          prev.map((app) =>
            app.id === applicationId ? { ...app, ...data.application } : app,
          ),
        )
      }
    } catch (err: unknown) {
      setAppsList(previousApps)
      const message = err instanceof Error ? err.message : 'Failed to update status. Please try again.'
      setStatusError(message)
    } finally {
      setUpdatingId(null)
    }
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
            id="tab-applications"
            aria-selected={activeTab === 'applications'}
            aria-controls="panel-applications"
            onClick={() => handleTabChange('applications')}
            className={`relative flex items-center gap-2 pb-3 pt-1 text-sm font-bold transition-colors ${
              activeTab === 'applications'
                ? 'text-[#0F172A]'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <span>Applications &amp; Waivers</span>
            {activeTab === 'applications' && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#0F172A]"
              />
            )}
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                activeTab === 'applications'
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-[#F1F5F9] text-[#64748B]'
              }`}
            >
              {appsList.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            id="tab-dropin"
            aria-selected={activeTab === 'dropin'}
            aria-controls="panel-dropin"
            onClick={() => handleTabChange('dropin')}
            className={`relative flex items-center gap-2 pb-3 pt-1 text-sm font-bold transition-colors ${
              activeTab === 'dropin'
                ? 'text-[#0F172A]'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <span>Drop-in Tickets</span>
            {activeTab === 'dropin' && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#0F172A]"
              />
            )}
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                activeTab === 'dropin'
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-[#F1F5F9] text-[#64748B]'
              }`}
            >
              {registrations.length}
            </span>
          </button>
        </div>

        {/* Dual Dropdown Filter Bar for Applications */}
        {activeTab === 'applications' && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-slate-400" aria-hidden="true" />
              <label htmlFor="program-filter-select" className="sr-only">Filter by program</label>
              <select
                id="program-filter-select"
                value={programParam || 'all'}
                onChange={(e) => handleProgramChange(e.target.value)}
                className="rounded-[7px] border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm font-medium text-[#0F172A] shadow-sm transition-colors hover:border-slate-300 focus:border-[#10B981] focus:outline-none focus:ring-1 focus:ring-[#10B981]"
              >
                <option value="all">All Programs</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="status-filter-select" className="sr-only">Filter by status</label>
              <select
                id="status-filter-select"
                value={statusParam}
                onChange={(e) => handleStatusChange(e.target.value)}
                className="rounded-[7px] border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm font-medium text-[#0F172A] shadow-sm transition-colors hover:border-slate-300 focus:border-[#10B981] focus:outline-none focus:ring-1 focus:ring-[#10B981]"
              >
                <option value="all">All ({counts.total})</option>
                <option value="pending">Needs Review ({counts.pending})</option>
                <option value="approved">Approved ({counts.approved})</option>
                <option value="declined">Declined ({counts.declined})</option>
              </select>
            </div>
          </div>
        )}

        {/* Dropin Filter */}
        {activeTab === 'dropin' && programs.length > 1 && (
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <label htmlFor="dropin-program-filter-select" className="sr-only">Filter by program</label>
            <select
              id="dropin-program-filter-select"
              value={programParam || 'all'}
              onChange={(e) => handleProgramChange(e.target.value)}
              className="rounded-[7px] border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm font-medium text-[#0F172A] shadow-sm transition-colors hover:border-slate-300 focus:border-[#10B981] focus:outline-none focus:ring-1 focus:ring-[#10B981]"
            >
              <option value="all">All Programs</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
        )}

        {statusError && (
          <div className="flex items-center justify-between rounded-[8px] border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
            <span>{statusError}</span>
            <button
              type="button"
              onClick={() => setStatusError(null)}
              className="ml-2 font-bold text-rose-600 hover:text-rose-800"
            >
              Dismiss
            </button>
          </div>
        )}

        <div>
          {activeTab === 'applications' ? (
            <section className="space-y-4">
              {filteredPrograms.map((program) => {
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
                      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                        <ProgramFormDesignerModal
                          programId={program.id}
                          programName={program.name}
                          trigger={(
                            <button
                              type="button"
                              className="inline-flex w-full items-center justify-center gap-1.5 rounded-[7px] border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] transition-colors hover:border-[#0F172A] hover:bg-[#F8FAFC] sm:w-auto"
                            >
                              <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Design form</span>
                            </button>
                          )}
                        />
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
                    </div>

                    {apps.length > 0 ? (
                      <div className="divide-y divide-slate-100">
                        {apps.map((app) => {
                          const isExpanded = expandedId === app.id
                          const isUpdating = updatingId === app.id
                          const isPending = !app.status || app.status === 'pending'
                          const isApproved = app.status === 'approved'
                          const isDeclined = app.status === 'rejected' || app.status === 'declined'

                          const hasAttendingAdult = Boolean(
                            app.caregiver_relationship || app.waiver_signed,
                          )

                          return (
                            <div key={app.id}>
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 transition-colors">
                                {/* Clickable summary area to expand/collapse */}
                                <button
                                  type="button"
                                  aria-expanded={isExpanded}
                                  aria-controls={`application-details-${app.id}`}
                                  onClick={() => setExpandedId(isExpanded ? null : app.id)}
                                  className="min-w-0 flex-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-sm"
                                >
                                  <p className="truncate text-sm font-medium text-[var(--navy)]">
                                    {app.child_name}
                                  </p>
                                  <p className="truncate text-xs text-slate-500">
                                    {hasAttendingAdult
                                      ? `Attending adult: ${app.caregiver_name}${app.caregiver_relationship ? ` (${app.caregiver_relationship})` : ''}`
                                      : `${app.caregiver_name} · ${app.caregiver_email}`}
                                  </p>
                                  {app.deposit_status === 'paid' && (
                                    <p className="mt-0.5 text-xs font-semibold text-emerald-600">
                                      Deposit Credited (${Number(app.deposit_amount || 127).toFixed(2)} term offset)
                                    </p>
                                  )}
                                </button>

                                {/* Badges and Inline Actions */}
                                <div className="flex shrink-0 flex-wrap items-center gap-2">
                                  {app.deposit_status === 'paid' && (
                                    <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                                      Deposit Credited (${Number(app.deposit_amount || 127).toFixed(2)} term offset)
                                    </span>
                                  )}
                                  {/* Status Badge */}
                                  <span
                                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium border ${
                                      isApproved
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : isDeclined
                                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                                          : 'bg-amber-50 text-amber-700 border-amber-200'
                                    }`}
                                  >
                                    {isApproved
                                      ? 'Approved'
                                      : isDeclined
                                        ? 'Declined'
                                        : 'Needs Review'}
                                  </span>

                                  <span className="hidden text-[11px] text-slate-400 sm:inline">
                                    {new Date(app.created_at).toLocaleDateString()}
                                  </span>

                                  {/* Inline Action Buttons */}
                                  <div className="flex items-center gap-1.5">
                                    {isPending && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={isUpdating}
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            void handleStatusUpdate(app.id, 'approved')
                                          }}
                                          className="inline-flex items-center gap-1 rounded-[6px] bg-[#10B981] px-2.5 py-1 text-xs font-semibold text-white shadow-xs hover:bg-[#059669] transition-colors disabled:opacity-50"
                                          title="Approve application"
                                        >
                                          {isUpdating ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                          ) : (
                                            <Check className="h-3.5 w-3.5" />
                                          )}
                                          <span>Approve</span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isUpdating}
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            void handleStatusUpdate(app.id, 'rejected')
                                          }}
                                          className="inline-flex items-center gap-1 rounded-[6px] border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition-colors disabled:opacity-50"
                                          title="Decline application"
                                        >
                                          {isUpdating ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                          ) : (
                                            <X className="h-3.5 w-3.5" />
                                          )}
                                          <span>Decline</span>
                                        </button>
                                      </>
                                    )}

                                    {isApproved && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={isUpdating}
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            void handleStatusUpdate(app.id, 'pending')
                                          }}
                                          className="inline-flex items-center gap-1 rounded-[6px] border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200 transition-colors disabled:opacity-50"
                                          title="Revert to Needs Review"
                                        >
                                          {isUpdating ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                          ) : (
                                            <RotateCcw className="h-3.5 w-3.5" />
                                          )}
                                          <span>Revert to Pending</span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isUpdating}
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            void handleStatusUpdate(app.id, 'rejected')
                                          }}
                                          className="inline-flex items-center gap-1 rounded-[6px] border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition-colors disabled:opacity-50"
                                          title="Decline application"
                                        >
                                          {isUpdating ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                          ) : (
                                            <X className="h-3.5 w-3.5" />
                                          )}
                                          <span>Decline</span>
                                        </button>
                                      </>
                                    )}

                                    {isDeclined && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={isUpdating}
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            void handleStatusUpdate(app.id, 'approved')
                                          }}
                                          className="inline-flex items-center gap-1 rounded-[6px] bg-[#10B981] px-2.5 py-1 text-xs font-semibold text-white shadow-xs hover:bg-[#059669] transition-colors disabled:opacity-50"
                                          title="Approve application"
                                        >
                                          {isUpdating ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                          ) : (
                                            <Check className="h-3.5 w-3.5" />
                                          )}
                                          <span>Approve</span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isUpdating}
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            void handleStatusUpdate(app.id, 'pending')
                                          }}
                                          className="inline-flex items-center gap-1 rounded-[6px] border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200 transition-colors disabled:opacity-50"
                                          title="Revert to Needs Review"
                                        >
                                          {isUpdating ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                          ) : (
                                            <RotateCcw className="h-3.5 w-3.5" />
                                          )}
                                          <span>Revert to Pending</span>
                                        </button>
                                      </>
                                    )}
                                  </div>

                                  {/* Expand/Collapse Chevron button */}
                                  <button
                                    type="button"
                                    aria-expanded={isExpanded}
                                    aria-controls={`application-details-${app.id}`}
                                    onClick={() => setExpandedId(isExpanded ? null : app.id)}
                                    className="p-1 text-slate-400 hover:text-slate-600 transition-colors rounded-sm focus:outline-none"
                                    aria-label={isExpanded ? 'Collapse details' : 'Expand details'}
                                  >
                                    <ChevronDown
                                      aria-hidden="true"
                                      className={`h-4 w-4 text-slate-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                                    />
                                  </button>
                                </div>
                              </div>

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
                                  {app.deposit_status !== 'none' && (
                                    <div>
                                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                                        Registration deposit
                                      </p>
                                      <p className="mt-1 font-medium text-[var(--navy)]">
                                        {app.deposit_status === 'paid' ? 'Paid' : 'Payment pending'} · ${Number(app.deposit_amount || 0).toFixed(2)}
                                      </p>
                                      {app.deposit_status === 'paid' && (
                                        <p className="mt-1 text-xs font-semibold text-emerald-600">
                                          Deposit Credited (${Number(app.deposit_amount || 127).toFixed(2)} term offset)
                                        </p>
                                      )}
                                      {app.payment_reference && (
                                        <p className="mt-1 break-all text-xs text-slate-600">
                                          Reference: {app.payment_reference}
                                        </p>
                                      )}
                                      {app.paid_at && (
                                        <p className="mt-1 text-xs text-slate-600">
                                          Paid {new Date(app.paid_at).toLocaleString()}
                                        </p>
                                      )}
                                    </div>
                                  )}
                                  {app.form_responses && Object.keys(app.form_responses).length > 0 && (
                                    <div className="sm:col-span-2">
                                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                                        Application responses
                                      </p>
                                      <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                                        {Object.entries(app.form_responses).map(([key, value]) => (
                                          <div key={key} className="rounded-[8px] border border-slate-200 bg-white px-3 py-2">
                                            <dt className="text-xs font-semibold text-slate-500">
                                              {key
                                                .replace(/^custom[_-]?/, '')
                                                .replace(/[_-]+/g, ' ')
                                                .replace(/\b\w/g, (letter) => letter.toUpperCase())}
                                            </dt>
                                            <dd className="mt-0.5 text-xs text-slate-800 break-words">
                                              {typeof value === 'object' && value !== null
                                                ? JSON.stringify(value)
                                                : String(value ?? '—')}
                                            </dd>
                                          </div>
                                        ))}
                                      </dl>
                                    </div>
                                  )}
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
                          {statusParam !== 'all'
                            ? 'No applications match this filter.'
                            : 'No applications yet. Share the link to start receiving applications.'}
                        </p>
                      </div>
                    )}
                  </div>
                )
              })}
            </section>
          ) : (
            <section className="space-y-4">
              {filteredPrograms.map((program) => {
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
