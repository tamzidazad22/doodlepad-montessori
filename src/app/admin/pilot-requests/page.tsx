'use client'

import { useState, useCallback, useEffect, useMemo, type FormEvent } from 'react'
import Link from 'next/link'
import {
  Shield,
  ArrowLeft,
  RefreshCw,
  LogOut,
  Building2,
  Mail,
  Phone,
  GraduationCap,
  Users,
  Calendar,
  Search,
  Inbox,
  Clock,
  CheckCircle2,
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { createClient } from '@/lib/supabase/client'
import { BrandLoader } from '@/components/brand/BrandLoader'

interface PilotRequest {
  id: string
  created_at: string
  status: 'new' | 'contacted' | 'scheduled' | 'won' | 'lost'
  school_name: string
  contact_name: string
  email: string
  phone: string | null
  student_count: number | null
  teacher_count: number | null
  modules: string[]
  timeline: string | null
  notes: string | null
}

const STATUSES = ['new', 'contacted', 'scheduled', 'won', 'lost'] as const

const STATUS_CONFIG: Record<
  string,
  { label: string; badge: string; dot: string }
> = {
  new: {
    label: 'Pending',
    badge: 'border-amber-300 bg-amber-50 text-amber-800',
    dot: 'bg-amber-500',
  },
  contacted: {
    label: 'Contacted',
    badge: 'border-blue-300 bg-blue-50 text-blue-800',
    dot: 'bg-blue-500',
  },
  scheduled: {
    label: 'Scheduled',
    badge: 'border-purple-300 bg-purple-50 text-purple-800',
    dot: 'bg-purple-500',
  },
  won: {
    label: 'Approved',
    badge: 'border-emerald-300 bg-emerald-50 text-emerald-800',
    dot: 'bg-emerald-600',
  },
  lost: {
    label: 'Archived',
    badge: 'border-slate-300 bg-slate-100 text-slate-600',
    dot: 'bg-slate-400',
  },
}

const MODULE_LABELS: Record<string, string> = {
  billing: 'Billing',
  communication: 'Communication',
  progress: 'Progress',
  scheduling: 'Scheduling',
  planning: 'Planning',
  student_portal: 'Student portal',
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase()
  }
  return name.slice(0, 2).toUpperCase() || 'SC'
}

export default function PilotRequestsPage() {
  const [access, setAccess] = useState<'checking' | 'allowed' | 'signin' | 'denied'>('checking')
  const [requests, setRequests] = useState<PilotRequest[]>([])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [signingIn, setSigningIn] = useState(false)
  const [signInError, setSignInError] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')

  const applyRequests = useCallback((status: number, data: { requests?: PilotRequest[] }) => {
    if (status === 401) setAccess('signin')
    else if (status === 403) setAccess('denied')
    else {
      setRequests(data.requests || [])
      setAccess('allowed')
    }
  }, [])

  const fetchRequests = useCallback(
    () =>
      fetch('/api/admin/pilot-requests').then(async (res) =>
        applyRequests(res.status, res.ok ? await res.json() : {}),
      ),
    [applyRequests],
  )

  useEffect(() => {
    fetchRequests()
  }, [fetchRequests])

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault()
    setSigningIn(true)
    setSignInError('')
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) {
      setSignInError("That email or password didn't work.")
      setSigningIn(false)
      return
    }
    setSigningIn(false)
    setAccess('checking')
    fetchRequests()
  }

  const handleSignOut = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    setRequests([])
    setEmail('')
    setPassword('')
    setAccess('signin')
  }

  const updateStatus = async (id: string, status: string) => {
    setRequests((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: status as PilotRequest['status'] } : r)),
    )
    await fetch('/api/admin/pilot-requests', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    })
  }

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: requests.length, new: 0, contacted: 0, scheduled: 0, won: 0, lost: 0 }
    for (const r of requests) {
      if (map[r.status] !== undefined) {
        map[r.status]++
      }
    }
    return map
  }, [requests])

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matchesSchool = r.school_name.toLowerCase().includes(q)
        const matchesContact = r.contact_name.toLowerCase().includes(q)
        const matchesEmail = r.email.toLowerCase().includes(q)
        if (!matchesSchool && !matchesContact && !matchesEmail) return false
      }
      return true
    })
  }, [requests, statusFilter, searchQuery])

  if (access !== 'allowed') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#0F172A] to-[#1B2A4A] p-4">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center">
            <div className="mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#10B981] shadow-md">
              <Shield className="h-7 w-7 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white">Admin</h1>
            <p className="mt-1 text-sm text-white/50">Internal · company access only</p>
          </div>
          <div className="rounded-2xl border border-slate-700/50 bg-white p-8 shadow-2xl">
            {access === 'checking' && (
              <div className="py-4">
                <BrandLoader size="sm" message="Checking admin access…" />
              </div>
            )}
            {access === 'signin' && (
              <form onSubmit={handleSignIn} className="space-y-4">
                <div>
                  <label htmlFor="admin-email" className="block text-sm font-semibold text-[#0F172A]">Email</label>
                  <input id="admin-email" type="email" autoComplete="username" value={email}
                    onChange={(e) => setEmail(e.target.value)} required
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#10B981]" />
                </div>
                <div>
                  <label htmlFor="admin-password" className="block text-sm font-semibold text-[#0F172A]">Password</label>
                  <input id="admin-password" type="password" autoComplete="current-password" value={password}
                    onChange={(e) => setPassword(e.target.value)} required
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#10B981]" />
                </div>
                {signInError && <p role="alert" className="text-sm text-red-600">{signInError}</p>}
                <button type="submit" disabled={signingIn}
                  className="w-full rounded-[7px] border-2 border-[var(--navy,#0F172A)] bg-[var(--navy,#0F172A)] py-2.5 text-sm font-bold text-white transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_var(--navy,#0F172A)] disabled:opacity-60">
                  {signingIn ? 'Signing in…' : 'Sign in'}
                </button>
              </form>
            )}
            {access === 'denied' && (
              <div className="space-y-4 text-center">
                <p role="alert" className="text-sm text-[#64748B]">
                  This account doesn&rsquo;t have admin access.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center justify-center rounded-[7px] border-2 border-[var(--navy,#0F172A)] bg-[var(--navy,#0F172A)] px-4 py-2.5 text-xs font-bold text-white transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[2px_2px_0_var(--navy,#0F172A)]"
                  >
                    Sign out &amp; switch account
                  </button>
                  <Link
                    href="/dashboard"
                    className="inline-flex items-center justify-center rounded-[7px] border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-bold text-[#64748B] transition hover:border-[#0F172A] hover:text-[#0F172A]"
                  >
                    Back to the app
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[var(--bg,#F8FAFC)] text-slate-800">
      {/* Editorial Header */}
      <header className="border-b border-slate-800 bg-[var(--navy,#0F172A)] px-6 py-4 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[var(--emerald,#10B981)] font-bold text-white shadow-sm">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white">Pilot inquiries</h1>
                <span className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-xs font-semibold text-slate-200">
                  {requests.length} inquiries
                </span>
              </div>
              <p className="text-xs text-slate-400">Manage inbound campus pilot applications &amp; onboarding</p>
            </div>
          </div>

          {/* Tactile Navigation Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={fetchRequests}
              className="flex items-center gap-1.5 rounded-[7px] border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10 hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            <Link
              href="/admin/schools"
              className="flex items-center gap-1.5 rounded-[7px] border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10 hover:text-white"
            >
              <Building2 className="h-3.5 w-3.5" /> Schools
            </Link>
            <Link
              href="/admin"
              className="flex items-center gap-1.5 rounded-[7px] border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Users
            </Link>
            <button
              onClick={handleSignOut}
              className="flex items-center gap-1.5 rounded-[7px] border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-red-500/20 hover:text-red-200"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-6 py-8">
        {/* Metric summary strip */}
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`rounded-[10px] border p-3 text-left transition ${
              statusFilter === 'all'
                ? 'border-[var(--navy,#0F172A)] bg-white shadow-sm ring-1 ring-[var(--navy,#0F172A)]'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total</div>
            <div className="mt-1 text-xl font-extrabold text-[var(--navy,#0F172A)]">{counts.all}</div>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('new')}
            className={`rounded-[10px] border p-3 text-left transition ${
              statusFilter === 'new'
                ? 'border-amber-400 bg-amber-50/50 shadow-sm ring-1 ring-amber-400'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Pending</div>
            <div className="mt-1 text-xl font-extrabold text-amber-800">{counts.new}</div>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('contacted')}
            className={`rounded-[10px] border p-3 text-left transition ${
              statusFilter === 'contacted'
                ? 'border-blue-400 bg-blue-50/50 shadow-sm ring-1 ring-blue-400'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700">Contacted</div>
            <div className="mt-1 text-xl font-extrabold text-blue-800">{counts.contacted}</div>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('scheduled')}
            className={`rounded-[10px] border p-3 text-left transition ${
              statusFilter === 'scheduled'
                ? 'border-purple-400 bg-purple-50/50 shadow-sm ring-1 ring-purple-400'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-purple-700">Scheduled</div>
            <div className="mt-1 text-xl font-extrabold text-purple-800">{counts.scheduled}</div>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('won')}
            className={`rounded-[10px] border p-3 text-left transition ${
              statusFilter === 'won'
                ? 'border-emerald-400 bg-emerald-50/50 shadow-sm ring-1 ring-emerald-400'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Approved</div>
            <div className="mt-1 text-xl font-extrabold text-emerald-800">{counts.won}</div>
          </button>
        </div>

        {/* Filter bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[260px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Filter by school name, contact, or email…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-[8px] border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[var(--navy,#0F172A)]"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="filter-status-select" className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Filter:
            </label>
            <select
              id="filter-status-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-[7px] border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 outline-none focus:border-[var(--navy,#0F172A)]"
            >
              <option value="all">All statuses ({counts.all})</option>
              <option value="new">Pending ({counts.new})</option>
              <option value="contacted">Contacted ({counts.contacted})</option>
              <option value="scheduled">Scheduled ({counts.scheduled})</option>
              <option value="won">Approved / Won ({counts.won})</option>
              <option value="lost">Archived / Lost ({counts.lost})</option>
            </select>
          </div>
        </div>

        {/* Empty state */}
        {filteredRequests.length === 0 ? (
          <div className="rounded-[12px] border border-[var(--line,#E2E8F0)] bg-white p-12 text-center shadow-sm">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <Inbox className="h-6 w-6" />
            </div>
            <p className="text-base font-bold text-slate-800">No pilot requests found</p>
            <p className="mt-1 text-xs text-slate-500">
              {requests.length === 0
                ? 'No inquiries have been submitted yet.'
                : 'Try adjusting your search query or status filter.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredRequests.map((r) => {
              const statusCfg = STATUS_CONFIG[r.status] || {
                label: r.status,
                badge: 'border-slate-300 bg-slate-100 text-slate-600',
                dot: 'bg-slate-400',
              }
              const initials = getInitials(r.school_name)

              return (
                <article
                  key={r.id}
                  className="rounded-[12px] border border-[var(--line,#E2E8F0)] bg-white p-5 transition-all hover:border-[var(--navy,#0F172A)] hover:shadow-md"
                >
                  {/* Top card bar: Monogram, Title, Status, CTAs */}
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      {/* Monogram School Tile */}
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] border border-slate-200 bg-slate-100 text-sm font-extrabold text-slate-800 shadow-sm">
                        {initials}
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-bold text-[var(--navy,#0F172A)]">{r.school_name}</h2>
                          {/* Distinct Status Micro-Badge */}
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold capitalize ${statusCfg.badge}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${statusCfg.dot}`} />
                            {statusCfg.label}
                          </span>
                        </div>

                        {/* Contact details */}
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                          <span className="font-semibold text-slate-800">{r.contact_name}</span>
                          <span className="text-slate-300">·</span>
                          <a
                            href={`mailto:${r.email}`}
                            className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:text-emerald-800 hover:underline"
                          >
                            <Mail className="h-3 w-3" />
                            {r.email}
                          </a>
                          {r.phone && (
                            <>
                              <span className="text-slate-300">·</span>
                              <a
                                href={`tel:${r.phone}`}
                                className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
                              >
                                <Phone className="h-3 w-3" />
                                {r.phone}
                              </a>
                            </>
                          )}
                          <span className="text-slate-300">·</span>
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Clock className="h-3 w-3" />
                            {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Actions and Status Selector */}
                    <div className="flex flex-wrap items-center gap-2.5">
                      <select
                        value={r.status}
                        onChange={(e) => updateStatus(r.id, e.target.value)}
                        aria-label="Update status"
                        className="rounded-[7px] border border-[var(--line,#E2E8F0)] bg-white px-2.5 py-1.5 text-xs font-bold text-[var(--navy,#0F172A)] outline-none transition focus:border-[var(--navy,#0F172A)]"
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {STATUS_CONFIG[s]?.label || s} ({s})
                          </option>
                        ))}
                      </select>

                      <a
                        href={`mailto:${r.email}?subject=${encodeURIComponent(`Doodlepad Pilot Inquiry — ${r.school_name}`)}`}
                        className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--line,#E2E8F0)] bg-white px-3 py-1.5 text-xs font-bold text-[var(--navy,#0F172A)] transition hover:border-[var(--navy,#0F172A)]"
                      >
                        <Mail className="h-3.5 w-3.5" /> Contact
                      </a>

                      {r.status !== 'won' ? (
                        <Link
                          href={`/admin/schools?pilotId=${r.id}&school=${encodeURIComponent(r.school_name)}&email=${encodeURIComponent(r.email)}&contact=${encodeURIComponent(r.contact_name)}`}
                          className="inline-flex items-center gap-1.5 rounded-[7px] border-2 border-[var(--navy,#0F172A)] bg-[var(--emerald,#10B981)] px-3 py-1.5 text-xs font-bold text-white transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[2px_2px_0_var(--navy,#0F172A)]"
                        >
                          <Building2 className="h-3.5 w-3.5" /> Provision school
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-[7px] border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          Provisioned ✓
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Telemetry metadata row */}
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <div className="inline-flex items-center gap-1.5 rounded-[6px] border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs text-slate-600">
                      <GraduationCap className="h-3.5 w-3.5 text-slate-500" />
                      <span>
                        <strong className="font-bold text-slate-800">{r.student_count ?? '—'}</strong> students
                      </span>
                    </div>

                    <div className="inline-flex items-center gap-1.5 rounded-[6px] border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs text-slate-600">
                      <Users className="h-3.5 w-3.5 text-slate-500" />
                      <span>
                        <strong className="font-bold text-slate-800">{r.teacher_count ?? '—'}</strong> teachers
                      </span>
                    </div>

                    {r.timeline && (
                      <div className="inline-flex items-center gap-1.5 rounded-[6px] border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs text-slate-600">
                        <Calendar className="h-3.5 w-3.5 text-slate-500" />
                        <span>Timeline: <strong className="font-semibold text-slate-800">{r.timeline}</strong></span>
                      </div>
                    )}
                  </div>

                  {/* Requested modules */}
                  {r.modules.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Modules:</span>
                      {r.modules.map((m) => (
                        <span
                          key={m}
                          className="inline-flex items-center rounded-[6px] border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-700"
                        >
                          {MODULE_LABELS[m] ?? m}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Applicant notes */}
                  {r.notes && (
                    <div className="mt-3 rounded-[8px] border border-slate-200/90 bg-[#F8FAFC] p-3 text-xs leading-relaxed text-slate-800">
                      <span className="font-bold text-slate-600">Applicant note: </span>
                      <span className="italic text-slate-700">{r.notes}</span>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
