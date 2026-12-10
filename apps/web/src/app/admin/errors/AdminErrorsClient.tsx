'use client'

import { useState, useCallback, useEffect, type FormEvent } from 'react'
import {
  RefreshCw,
  Search,
  X,
  AlertTriangle,
  Trash2,
  ChevronDown,
  ChevronRight,
  Shield,
  Zap,
  Activity,
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { AdminHeader } from '@/components/admin/AdminHeader'
import { reportClientError } from '@/lib/client-error-logger'

export interface ErrorLog {
  id: string
  created_at: string
  school_id: string | null
  school_name: string | null
  user_id: string | null
  user_email: string | null
  source: 'api' | 'client' | 'perf'
  endpoint: string | null
  error_message: string | null
  error_code: string | null
  error_stack: string | null
  metadata: Record<string, unknown> | null
}

export interface SchoolOption {
  id: string
  name: string
}

function errorCodeVariant(code: string | null): { label: string; className: string } | null {
  if (!code) return null
  const num = parseInt(code, 10)
  if (!isNaN(num)) {
    if (num >= 500) return { label: code, className: 'bg-red-100 text-red-800 border border-red-200' }
    if (num >= 400) return { label: code, className: 'bg-amber-100 text-amber-800 border border-amber-200' }
  }
  // Postgres error codes like 23502, 42703
  if (/^[0-9A-Z]{5}$/.test(code)) {
    return { label: code, className: 'bg-red-100 text-red-800 border border-red-200' }
  }
  return { label: code, className: 'bg-slate-100 text-slate-700 border border-slate-200' }
}

function RelativeTime({ iso }: { iso: string }) {
  const [label, setLabel] = useState('')
  useEffect(() => {
    setLabel(formatDistanceToNow(new Date(iso), { addSuffix: true }))
    const id = setInterval(
      () => setLabel(formatDistanceToNow(new Date(iso), { addSuffix: true })),
      30_000,
    )
    return () => clearInterval(id)
  }, [iso])
  return (
    <time
      dateTime={iso}
      title={new Date(iso).toISOString()}
      className="text-xs text-slate-500 whitespace-nowrap"
    >
      {label || new Date(iso).toLocaleString()}
    </time>
  )
}

function ResponsivenessCard({ logs }: { logs: ErrorLog[] }) {
  const perfLogs = logs.filter((l) => l.source === 'perf')
  if (perfLogs.length === 0) return null

  const durations = perfLogs
    .map((l) => {
      const meta = l.metadata as Record<string, unknown> | null
      const ms = typeof meta?.durationMs === 'number' ? meta.durationMs : null
      return ms
    })
    .filter((d): d is number => d !== null)

  if (durations.length === 0) return null

  const avg = Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
  const max = Math.max(...durations)

  const rating =
    avg < 800
      ? { label: 'Good', className: 'text-emerald-700 bg-emerald-50 border-emerald-200' }
      : avg < 1800
        ? { label: 'Moderate', className: 'text-amber-700 bg-amber-50 border-amber-200' }
        : { label: 'Needs Attention', className: 'text-red-700 bg-red-50 border-red-200' }

  const ttfbVals = perfLogs
    .map((l) => {
      const meta = l.metadata as Record<string, unknown> | null
      const m = meta?.metrics as Record<string, number> | undefined
      return typeof m?.ttfb === 'number' ? m.ttfb : null
    })
    .filter((v): v is number => v !== null)

  const avgTtfb = ttfbVals.length
    ? Math.round(ttfbVals.reduce((a, b) => a + b, 0) / ttfbVals.length)
    : null

  return (
    <div className="mb-5 rounded-[12px] border border-[var(--line)] bg-white px-5 py-4">
      <div className="flex items-center gap-2 mb-3">
        <Activity className="h-4 w-4 text-slate-500" />
        <h3 className="text-sm font-bold text-[var(--navy)]">Site Responsiveness & Vitals</h3>
        <span
          className={`ml-auto inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${rating.className}`}
        >
          {rating.label}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-[8px] bg-slate-50 px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Avg Load
          </p>
          <p className="mt-0.5 text-lg font-bold text-[var(--navy)]">
            {avg.toLocaleString()}{' '}
            <span className="text-xs font-normal text-slate-500">ms</span>
          </p>
        </div>
        {avgTtfb !== null && (
          <div className="rounded-[8px] bg-slate-50 px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Avg TTFB
            </p>
            <p className="mt-0.5 text-lg font-bold text-[var(--navy)]">
              {avgTtfb.toLocaleString()}{' '}
              <span className="text-xs font-normal text-slate-500">ms</span>
            </p>
          </div>
        )}
        <div className="rounded-[8px] bg-slate-50 px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Slowest Page
          </p>
          <p className="mt-0.5 text-lg font-bold text-[var(--navy)]">
            {max.toLocaleString()}{' '}
            <span className="text-xs font-normal text-slate-500">ms</span>
          </p>
        </div>
        <div className="rounded-[8px] bg-slate-50 px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Samples
          </p>
          <p className="mt-0.5 text-lg font-bold text-[var(--navy)]">{perfLogs.length}</p>
        </div>
      </div>
    </div>
  )
}

function ErrorRow({ log }: { log: ErrorLog }) {
  const [expanded, setExpanded] = useState(false)
  const badge = errorCodeVariant(log.error_code)

  return (
    <div className="border border-[var(--line)] rounded-[10px] bg-white overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((x) => !x)}
        className="w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-slate-50/60 transition-colors cursor-pointer"
      >
        <div className="mt-0.5 shrink-0 text-slate-400">
          {expanded ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          )}
        </div>
        <div className="flex-1 min-w-0 grid gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <RelativeTime iso={log.created_at} />
            {badge && (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${badge.className}`}>
                {badge.label}
              </span>
            )}
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              log.source === 'client'
                ? 'bg-blue-100 text-blue-800 border border-blue-200'
                : 'bg-purple-100 text-purple-800 border border-purple-200'
            }`}>
              {log.source}
            </span>
            {log.endpoint && (
              <code className="text-[11px] font-mono text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded truncate max-w-[200px]">
                {log.endpoint}
              </code>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {log.school_name && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                {log.school_name}
              </span>
            )}
            {log.user_email && (
              <span className="text-xs text-slate-500 truncate">{log.user_email}</span>
            )}
          </div>
          <p className="text-sm text-[var(--navy)] font-medium truncate">
            {log.error_message || <span className="italic text-slate-400">No message</span>}
          </p>
        </div>
      </button>

      {expanded && (
        <div className="border-t border-[var(--line)] px-4 py-3 space-y-3 bg-slate-50/40">
          {log.error_stack && (
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Stack Trace</p>
              <pre className="text-[11px] font-mono bg-[#0F172A] text-slate-100 rounded-[8px] p-3 overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-72 overflow-y-auto">
                {log.error_stack}
              </pre>
            </div>
          )}
          {log.metadata && (
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Metadata</p>
              <pre className="text-[11px] font-mono bg-slate-100 text-slate-800 rounded-[8px] p-3 overflow-x-auto whitespace-pre-wrap">
                {JSON.stringify(log.metadata, null, 2)}
              </pre>
            </div>
          )}
          <div className="text-[11px] text-slate-400 space-y-0.5">
            <div>ID: <span className="font-mono">{log.id}</span></div>
            {log.user_id && <div>User ID: <span className="font-mono">{log.user_id}</span></div>}
            {log.school_id && <div>School ID: <span className="font-mono">{log.school_id}</span></div>}
            <div>Timestamp: <span className="font-mono">{new Date(log.created_at).toISOString()}</span></div>
          </div>
        </div>
      )}
    </div>
  )
}

function PerfRow({ log }: { log: ErrorLog }) {
  const [expanded, setExpanded] = useState(false)
  const meta = log.metadata as Record<string, unknown> | null
  const durationMs = typeof meta?.durationMs === 'number' ? meta.durationMs : null
  const metrics = meta?.metrics as Record<string, number> | undefined

  const durationClass =
    durationMs === null
      ? 'bg-slate-100 text-slate-700 border-slate-200'
      : durationMs < 800
        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
        : durationMs < 1800
          ? 'bg-amber-100 text-amber-800 border-amber-200'
          : 'bg-red-100 text-red-800 border-red-200'

  return (
    <div className="border border-[var(--line)] rounded-[10px] bg-white overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((x) => !x)}
        className="w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-slate-50/60 transition-colors cursor-pointer"
      >
        <div className="mt-0.5 shrink-0 text-slate-400">
          {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </div>
        <div className="flex-1 min-w-0 grid gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <RelativeTime iso={log.created_at} />
            <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold bg-teal-100 text-teal-800 border border-teal-200">
              perf
            </span>
            {durationMs !== null && (
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${durationClass}`}
              >
                {durationMs.toLocaleString()} ms
              </span>
            )}
            {log.endpoint && (
              <code className="text-[11px] font-mono text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded truncate max-w-[200px]">
                {log.endpoint}
              </code>
            )}
          </div>
          {metrics && (
            <div className="flex flex-wrap gap-2">
              {typeof metrics.ttfb === 'number' && (
                <span className="text-[10px] text-slate-500">
                  TTFB: <strong className="text-slate-700">{metrics.ttfb}ms</strong>
                </span>
              )}
              {typeof metrics.domInteractive === 'number' && (
                <span className="text-[10px] text-slate-500">
                  DOM Interactive:{' '}
                  <strong className="text-slate-700">{metrics.domInteractive}ms</strong>
                </span>
              )}
            </div>
          )}
        </div>
      </button>
      {expanded && (
        <div className="border-t border-[var(--line)] px-4 py-3 space-y-3 bg-slate-50/40">
          {log.metadata && (
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">
                Metrics
              </p>
              <pre className="text-[11px] font-mono bg-slate-100 text-slate-800 rounded-[8px] p-3 overflow-x-auto whitespace-pre-wrap">
                {JSON.stringify(log.metadata, null, 2)}
              </pre>
            </div>
          )}
          <div className="text-[11px] text-slate-400 space-y-0.5">
            <div>
              ID: <span className="font-mono">{log.id}</span>
            </div>
            <div>
              Timestamp:{' '}
              <span className="font-mono">{new Date(log.created_at).toISOString()}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export function AdminErrorsClient() {
  const [access, setAccess] = useState<'checking' | 'allowed' | 'signin' | 'denied'>('checking')
  const [logs, setLogs] = useState<ErrorLog[]>([])
  const [schools, setSchools] = useState<SchoolOption[]>([])
  const [loading, setLoading] = useState(false)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [signingIn, setSigningIn] = useState(false)
  const [signInError, setSignInError] = useState('')

  const [actorEmail, setActorEmail] = useState<string | null>(null)
  const [actorRole, setActorRole] = useState<'super_admin' | 'admin' | null>(null)
  const [isSuperAdmin, setIsSuperAdmin] = useState(false)

  // Filters
  const [filterSchoolId, setFilterSchoolId] = useState('')
  const [filterSource, setFilterSource] = useState<'all' | 'api' | 'client' | 'perf'>('all')
  const [filterSearch, setFilterSearch] = useState('')

  // Clear confirm
  const [clearConfirm, setClearConfirm] = useState(false)
  const [clearing, setClearing] = useState(false)

  // Telemetry test menu
  const [testMenuOpen, setTestMenuOpen] = useState(false)
  const [triggeringTest, setTriggeringTest] = useState(false)

  const fetchLogs = useCallback(async (opts?: {
    schoolId?: string
    source?: string
    search?: string
  }) => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ limit: '100' })
      if (opts?.schoolId) params.set('schoolId', opts.schoolId)
      if (opts?.source && opts.source !== 'all') params.set('source', opts.source)
      if (opts?.search) params.set('search', opts.search)
      const res = await fetch(`/api/admin/errors?${params}`)
      if (res.status === 401 || res.status === 403) {
        setAccess('signin')
        return
      }
      if (res.ok) {
        const data = await res.json()
        setLogs(data.logs || [])
        setAccess('allowed')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchSchools = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/schools')
      if (res.ok) {
        const data = await res.json()
        setSchools((data.schools || []).map((s: { id: string; name: string }) => ({ id: s.id, name: s.name })))
        setIsSuperAdmin(Boolean(data.isSuperAdmin))
        setActorEmail(data.actorEmail || null)
        setActorRole(data.actorRole || null)
      }
    } catch {
      // non-blocking
    }
  }, [])

  useEffect(() => {
    fetchLogs()
    fetchSchools()
  }, [fetchLogs, fetchSchools])

  const handleRefresh = useCallback(() => {
    fetchLogs({ schoolId: filterSchoolId, source: filterSource, search: filterSearch })
  }, [fetchLogs, filterSchoolId, filterSource, filterSearch])

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault()
    setSigningIn(true)
    setSignInError('')
    const res = await fetch('/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), password }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setSignInError(data.error || "That email or password didn't work.")
      setSigningIn(false)
      return
    }
    setSigningIn(false)
    fetchLogs()
    fetchSchools()
  }

  const handleSignOut = async () => {
    await fetch('/api/admin/auth/logout', { method: 'POST' })
    setLogs([])
    setEmail('')
    setPassword('')
    setAccess('signin')
  }

  const handleClearLogs = async () => {
    if (!clearConfirm) {
      setClearConfirm(true)
      return
    }
    setClearing(true)
    try {
      await fetch('/api/admin/errors', { method: 'DELETE' })
      setLogs([])
      setClearConfirm(false)
    } finally {
      setClearing(false)
    }
  }

  const applyFilters = (schoolId: string, source: 'all' | 'api' | 'client' | 'perf', search: string) => {
    fetchLogs({ schoolId, source, search })
  }

  const triggerTestClientError = () => {
    setTriggeringTest(true)
    setTestMenuOpen(false)
    reportClientError({
      endpoint: '/admin/errors',
      error: new Error('Simulated test client error from Admin'),
    })
    setTimeout(() => {
      handleRefresh()
      setTriggeringTest(false)
    }, 500)
  }

  const triggerTestApiError = async () => {
    setTriggeringTest(true)
    setTestMenuOpen(false)
    try {
      await fetch('/api/admin/errors/test', { method: 'POST' })
    } catch {
      // Non-blocking
    }
    setTimeout(() => {
      handleRefresh()
      setTriggeringTest(false)
    }, 500)
  }

  if (access === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-slate-500" />
      </div>
    )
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
            {access === 'signin' && (
              <form onSubmit={handleSignIn} className="space-y-4">
                <div>
                  <label htmlFor="admin-email" className="block text-sm font-semibold text-[#0F172A]">
                    Email
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#10B981]"
                  />
                </div>
                <div>
                  <label htmlFor="admin-password" className="block text-sm font-semibold text-[#0F172A]">
                    Password
                  </label>
                  <input
                    id="admin-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#10B981]"
                  />
                </div>
                {signInError && (
                  <p role="alert" className="text-sm text-red-600">
                    {signInError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full rounded-lg bg-[#0F172A] py-2.5 text-sm font-bold text-white transition hover:bg-[#1B2A4A] disabled:opacity-60"
                >
                  {signingIn ? 'Signing in…' : 'Sign in'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <AdminHeader
        currentTab="errors"
        actorEmail={actorEmail}
        actorRole={actorRole}
        onSignOut={handleSignOut}
      />

      <div className="mx-auto max-w-6xl px-6 py-8 sm:px-8">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-[var(--navy)]">Error Logs</h2>
            <p className="text-xs text-slate-500 mt-0.5">Production errors from API and client sources</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              className="flex items-center gap-1.5 rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-xs font-semibold text-[var(--navy)] transition hover:border-[var(--navy)] shadow-xs disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            {/* Test Error Telemetry Dropdown */}
            <div className="relative inline-block text-left">
              <button
                type="button"
                onClick={() => setTestMenuOpen((prev) => !prev)}
                disabled={triggeringTest}
                className="flex items-center gap-1.5 rounded-[7px] border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 shadow-xs disabled:opacity-60 cursor-pointer"
              >
                <Zap className={`h-3.5 w-3.5 text-amber-600 ${triggeringTest ? 'animate-pulse' : ''}`} />
                Test Error Telemetry
                <ChevronDown className="h-3 w-3 text-amber-600" />
              </button>
              {testMenuOpen && (
                <div className="absolute right-0 z-20 mt-1 w-56 origin-top-right rounded-lg border border-[var(--line)] bg-white py-1 shadow-lg">
                  <button
                    type="button"
                    onClick={triggerTestClientError}
                    className="w-full px-4 py-2.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                  >
                    <span>Trigger Test Client Error</span>
                    <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">Client</span>
                  </button>
                  <button
                    type="button"
                    onClick={triggerTestApiError}
                    className="w-full px-4 py-2.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-between cursor-pointer border-t border-[var(--line)]"
                  >
                    <span>Trigger Test API Error</span>
                    <span className="rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-semibold text-purple-700">API</span>
                  </button>
                </div>
              )}
            </div>

            {isSuperAdmin && (
              <button
                type="button"
                onClick={handleClearLogs}
                disabled={clearing}
                className={`flex items-center gap-1.5 rounded-[7px] border px-3 py-2 text-xs font-bold transition shadow-xs cursor-pointer ${
                  clearConfirm
                    ? 'border-red-500 bg-red-600 text-white hover:bg-red-700'
                    : 'border-red-200 bg-white text-red-600 hover:border-red-300 hover:bg-red-50'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {clearConfirm ? 'Confirm Clear All' : 'Clear Logs'}
              </button>
            )}
            {clearConfirm && (
              <button
                type="button"
                onClick={() => setClearConfirm(false)}
                className="rounded-[7px] border border-[var(--line)] bg-white px-2 py-2 text-slate-500 hover:text-slate-700 transition cursor-pointer"
                aria-label="Cancel"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="mb-5 flex flex-wrap items-center gap-3">
          {schools.length > 0 && (
            <select
              value={filterSchoolId}
              onChange={(e) => {
                setFilterSchoolId(e.target.value)
                applyFilters(e.target.value, filterSource, filterSearch)
              }}
              className="rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-xs font-semibold text-[var(--navy)] outline-none focus:border-[var(--navy)] shadow-xs"
            >
              <option value="">All Schools</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center rounded-[7px] border border-[var(--line)] bg-white overflow-hidden shadow-xs">
            {(['all', 'api', 'client', 'perf'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setFilterSource(opt)
                  applyFilters(filterSchoolId, opt, filterSearch)
                }}
                className={`px-3 py-2 text-xs font-semibold transition ${
                  filterSource === opt
                    ? 'bg-[var(--navy)] text-white'
                    : 'text-slate-600 hover:bg-slate-50 cursor-pointer'
                }`}
              >
                {opt === 'all' ? 'All Sources' : opt === 'perf' ? 'Perf' : opt.toUpperCase()}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search message, endpoint, email, code…"
              value={filterSearch}
              onChange={(e) => setFilterSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') applyFilters(filterSchoolId, filterSource, filterSearch)
              }}
              className="w-full rounded-[7px] border border-[var(--line)] bg-white pl-8 pr-3 py-2 text-xs font-medium text-[var(--navy)] outline-none focus:border-[var(--navy)] shadow-xs placeholder:text-slate-400"
            />
            {filterSearch && (
              <button
                type="button"
                onClick={() => {
                  setFilterSearch('')
                  applyFilters(filterSchoolId, filterSource, '')
                }}
                className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <ResponsivenessCard logs={logs} />

        {/* Log count */}
        {!loading && logs.length > 0 && (
          <p className="mb-3 text-xs text-slate-400 font-medium">
            {logs.length} log{logs.length !== 1 ? 's' : ''} shown
          </p>
        )}

        {/* Log list */}
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-slate-500" />
          </div>
        ) : logs.length === 0 ? (
          <div className="rounded-[12px] border border-[var(--line)] bg-white p-16 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50">
              <AlertTriangle className="h-6 w-6 text-emerald-500" />
            </div>
            <p className="text-sm font-semibold text-[var(--navy)]">No errors logged</p>
            <p className="mt-1 text-xs text-slate-400">When API or client errors occur, they will appear here.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {logs.map((log) =>
              log.source === 'perf' ? (
                <PerfRow key={log.id} log={log} />
              ) : (
                <ErrorRow key={log.id} log={log} />
              ),
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default AdminErrorsClient
