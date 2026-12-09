'use client'

import { useState } from 'react'
import {
  Search,
  ShieldCheck,
  Users,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
} from 'lucide-react'

type FamilyRecord = {
  id: string
  name: string
  email: string | null
  phone: string | null
  consentedAt: string | null
  students: Array<{ id: string; name: string; grade: string | null }>
}

export default function PolicyConsentsClient({ families }: { families: FamilyRecord[] }) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'signed' | 'pending'>('all')
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const totalFamilies = families.length
  const consentedCount = families.filter((f) => f.consentedAt !== null).length
  const pendingCount = totalFamilies - consentedCount
  const compliancePct = totalFamilies > 0 ? Math.round((consentedCount / totalFamilies) * 100) : null

  const q = search.trim().toLowerCase()
  const filtered = families.filter((f) => {
    if (filter === 'signed' && !f.consentedAt) return false
    if (filter === 'pending' && f.consentedAt !== null) return false
    if (!q) return true
    return (
      f.name.toLowerCase().includes(q) ||
      (f.email ?? '').toLowerCase().includes(q) ||
      f.students.some((s) => s.name.toLowerCase().includes(q))
    )
  })

  const copyLink = async (family: FamilyRecord) => {
    try {
      const url = `${window.location.origin}/login?next=/parents${family.email ? `&email=${encodeURIComponent(family.email)}` : ''}`
      await navigator.clipboard.writeText(url)
      setCopiedId(family.id)
      setTimeout(() => setCopiedId(null), 1500)
    } catch {
      // clipboard not available
    }
  }

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-extrabold text-[var(--navy)]">Parent Policy &amp; Privacy Consents</h1>
        <p className="mt-1 text-sm text-slate-500">
          Track signed student privacy and educational safety acknowledgments across enrolled families.
        </p>
      </header>

      {/* Metrics banner */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[var(--line)] bg-white px-4 py-4 shadow-xs">
          <div className="flex items-center gap-2 text-slate-500">
            <Users className="h-4 w-4" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-wide">Total Families</span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-[var(--navy)]">{totalFamilies}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-4 shadow-xs">
          <div className="flex items-center gap-2 text-emerald-700">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-wide">Consents Signed</span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-emerald-700">{consentedCount}</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 shadow-xs">
          <div className="flex items-center gap-2 text-amber-700">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-wide">Pending</span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-amber-700">{pendingCount}</p>
        </div>
        <div className="rounded-2xl border border-[var(--line)] bg-white px-4 py-4 shadow-xs">
          <div className="flex items-center gap-2 text-slate-500">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-wide">Compliance</span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-[var(--navy)]">
            {compliancePct !== null ? `${compliancePct}%` : '—'}
          </p>
        </div>
      </div>

      {/* Search + filter row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search families, parents, or children…"
            className="w-full rounded-xl border border-[var(--line)] bg-white py-2.5 pl-9 pr-3 text-sm font-medium text-[var(--navy)] placeholder:text-slate-400 focus:border-[var(--navy)] focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-[var(--line)] bg-white p-1">
          {(['all', 'signed', 'pending'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                filter === tab
                  ? 'bg-[var(--navy)] text-white'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab === 'all' ? 'All Families' : tab === 'signed' ? 'Signed' : 'Pending'}
            </button>
          ))}
        </div>
      </div>

      {/* Table / empty state */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--line)] bg-white px-6 py-16 text-center shadow-xs">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-slate-100">
            <ShieldCheck className="h-7 w-7 text-slate-400" aria-hidden="true" />
          </div>
          <p className="text-base font-extrabold text-[var(--navy)]">
            {search || filter !== 'all' ? 'No families match your search' : 'No families yet'}
          </p>
          <p className="mt-1 max-w-xs text-sm text-slate-500">
            {search || filter !== 'all'
              ? 'Try adjusting your search or filter to find what you’re looking for.'
              : 'Once families are enrolled, their consent status will appear here.'}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--line)] bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-slate-500">Family</th>
                <th className="hidden px-4 py-3 text-xs font-bold uppercase tracking-wide text-slate-500 sm:table-cell">
                  Enrolled Students
                </th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-slate-500">Consent Status</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-slate-500">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {filtered.map((f) => (
                <tr key={f.id} className="transition-colors hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <p className="font-bold text-[var(--navy)]">{f.name}</p>
                    {f.email && <p className="text-xs text-slate-500">{f.email}</p>}
                    {f.phone && <p className="text-xs text-slate-400">{f.phone}</p>}
                  </td>
                  <td className="hidden px-4 py-3 sm:table-cell">
                    <div className="flex flex-wrap gap-1">
                      {f.students.length === 0 ? (
                        <span className="text-xs text-slate-400">—</span>
                      ) : (
                        f.students.map((s) => (
                          <span
                            key={s.id}
                            className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                          >
                            {s.name}
                            {s.grade && <span className="ml-1 text-slate-400">· {s.grade}</span>}
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {f.consentedAt ? (
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                        <div>
                          <p className="text-xs font-bold text-emerald-700">Consent signed</p>
                          <p className="text-[11px] text-slate-400">{formatDate(f.consentedAt)}</p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <AlertCircle className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                        <span className="text-xs font-bold text-amber-700">Pending</span>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => copyLink(f)}
                      className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs font-bold text-[var(--navy)] shadow-xs transition-all hover:border-[var(--navy)]"
                    >
                      {copiedId === f.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Copy Link
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
