'use client'

import { useState, useCallback, useEffect, type FormEvent } from 'react'
import Link from 'next/link'
import { Shield, ArrowLeft, RefreshCw, LogOut, Building2 } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { createClient } from '@/lib/supabase/client'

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
const STATUS_DOT: Record<string, string> = {
  new: 'bg-emerald-500',
  contacted: 'bg-blue-500',
  scheduled: 'bg-amber-500',
  won: 'bg-emerald-600',
  lost: 'bg-slate-400',
}
const STATUS_TEXT: Record<string, string> = {
  new: 'text-emerald-700',
  contacted: 'text-blue-700',
  scheduled: 'text-amber-700',
  won: 'text-emerald-700',
  lost: 'text-slate-500',
}
const MODULE_LABELS: Record<string, string> = {
  billing: 'Billing',
  communication: 'Communication',
  progress: 'Progress',
  scheduling: 'Scheduling',
  planning: 'Planning',
  student_portal: 'Student portal',
}

export default function PilotRequestsPage() {
  const [access, setAccess] = useState<'checking' | 'allowed' | 'signin' | 'denied'>('checking')
  const [requests, setRequests] = useState<PilotRequest[]>([])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [signingIn, setSigningIn] = useState(false)
  const [signInError, setSignInError] = useState('')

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

  if (access !== 'allowed') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#0F172A] to-[#1B2A4A] p-4">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center">
            <div className="mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#10B981]">
              <Shield className="h-7 w-7 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white">Admin</h1>
            <p className="mt-1 text-sm text-white/50">Internal · company access only</p>
          </div>
          <div className="rounded-2xl bg-white p-8 shadow-2xl">
            {access === 'checking' && (
              <p role="status" className="text-center text-sm text-[#64748B]">Checking access…</p>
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
                  className="w-full rounded-lg bg-[#0F172A] py-2.5 text-sm font-bold text-white transition hover:bg-[#1B2A4A] disabled:opacity-60">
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
                    className="inline-flex items-center justify-center rounded-lg bg-[#0F172A] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#1B2A4A]"
                  >
                    Sign out &amp; switch account
                  </button>
                  <Link
                    href="/dashboard"
                    className="inline-flex items-center justify-center rounded-lg border border-[#E2E8F0] px-4 py-2.5 text-xs font-bold text-[#64748B] transition hover:bg-[#F8FAFC]"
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
    <div className="min-h-screen bg-[#F8FAFC]">
      <header className="bg-[#0F172A] px-6 py-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#10B981]">
              <Shield className="h-4 w-4 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">Pilot requests</h1>
              <p className="text-xs text-white/50">{requests.length} total</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button onClick={fetchRequests} className="flex items-center gap-1.5 text-sm font-semibold text-white/70 hover:text-white">
              <RefreshCw className="h-4 w-4" /> Refresh
            </button>
            <Link href="/admin" className="flex items-center gap-1.5 text-sm font-semibold text-white/70 hover:text-white">
              <ArrowLeft className="h-4 w-4" /> Users
            </Link>
            <button onClick={handleSignOut} className="flex items-center gap-1.5 text-sm font-semibold text-white/70 hover:text-white">
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6 py-8">
        {requests.length === 0 ? (
          <div className="rounded-[13px] border border-[#E2E8F0] bg-white p-12 text-center text-sm text-[#64748B]">
            No pilot requests yet.
          </div>
        ) : (
          <div className="space-y-4">
            {requests.map((r) => (
              <article key={r.id} className="rounded-[13px] border border-[#E2E8F0] bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[#0F172A]">{r.school_name}</h2>
                    <p className="text-sm text-[#64748B]">
                      {r.contact_name} ·{' '}
                      <a href={`mailto:${r.email}`} className="text-[#0E9E72] hover:underline">{r.email}</a>
                      {r.phone ? ` · ${r.phone}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold capitalize ${STATUS_TEXT[r.status] || 'text-slate-600'}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[r.status] || 'bg-slate-400'}`} />
                      {r.status}
                    </span>
                    <select
                      value={r.status}
                      onChange={(e) => updateStatus(r.id, e.target.value)}
                      aria-label="Update status"
                      className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-xs font-semibold text-[#0F172A] outline-none focus:border-[#10B981]"
                    >
                      {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    {r.status !== 'won' ? (
                      <Link
                        href={`/admin/schools?pilotId=${r.id}&school=${encodeURIComponent(r.school_name)}&email=${encodeURIComponent(r.email)}&contact=${encodeURIComponent(r.contact_name)}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-2.5 py-1 text-xs font-bold text-white transition hover:bg-[#0E9E72]"
                      >
                        <Building2 className="h-3.5 w-3.5" /> Provision school
                      </Link>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        Provisioned ✓
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-[#64748B]">
                  <span><strong className="font-semibold text-[#0F172A]">{r.student_count ?? '—'}</strong> students</span>
                  <span><strong className="font-semibold text-[#0F172A]">{r.teacher_count ?? '—'}</strong> teachers</span>
                  {r.timeline && <span>Timeline: {r.timeline}</span>}
                  <span>{formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</span>
                </div>

                {r.modules.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64748B]">
                    <span className="font-semibold text-slate-500">Modules:</span>
                    <span className="font-medium text-slate-700">
                      {r.modules.map((m) => MODULE_LABELS[m] ?? m).join(' · ')}
                    </span>
                  </div>
                )}

                {r.notes && (
                  <p className="mt-3 rounded-lg bg-[#F8FAFC] p-3 text-sm leading-6 text-[#0F172A]">{r.notes}</p>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
