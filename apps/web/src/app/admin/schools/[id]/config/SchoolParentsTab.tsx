'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, AlertCircle, Users, Search, FileText } from 'lucide-react'
import ConsentAgreementModal from '@/components/compliance/ConsentAgreementModal'

type StudentRow = { id: string; name: string; grade: string | null }
type FamilyRow = {
  id: string
  name: string
  email: string | null
  phone: string | null
  consentedAt: string | null
  students: StudentRow[]
}

export default function SchoolParentsTab({ schoolId }: { schoolId: string }) {
  const [families, setFamilies] = useState<FamilyRow[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [showAgreement, setShowAgreement] = useState(false)

  useEffect(() => {
    setLoading(true)
    fetch(`/api/admin/school-parents?schoolId=${encodeURIComponent(schoolId)}`)
      .then((r) => r.json())
      .then((d) => { setFamilies(d.families ?? []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [schoolId])

  const filtered = families.filter((f) => {
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      f.name.toLowerCase().includes(q) ||
      (f.email ?? '').toLowerCase().includes(q) ||
      f.students.some((s) => s.name.toLowerCase().includes(q))
    )
  })

  const signed = families.filter((f) => f.consentedAt).length
  const pending = families.length - signed
  const pct = families.length > 0 ? Math.round((signed / families.length) * 100) : null

  if (loading) {
    return (
      <div className="rounded-2xl border border-[var(--line)] bg-white p-8 text-center text-sm text-slate-500">
        Loading families…
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Total Families', value: String(families.length), color: 'text-[var(--navy)]' },
          { label: 'Consents Signed', value: String(signed), color: 'text-emerald-700' },
          { label: 'Pending', value: String(pending), color: 'text-amber-700' },
          { label: 'Compliance', value: pct !== null ? `${pct}%` : '—', color: 'text-[var(--navy)]' },
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-[var(--line)] bg-white p-4 shadow-xs">
            <p className="text-xs font-semibold text-slate-500">{m.label}</p>
            <p className={`mt-1 text-2xl font-extrabold ${m.color}`}>{m.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            placeholder="Search families or children…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-[9px] border border-[var(--line)] bg-white py-2 pl-9 pr-4 text-sm text-[var(--navy)] placeholder-slate-400 focus:border-[var(--navy)] focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowAgreement(true)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--line)] bg-white px-3 py-2 text-xs font-bold text-[var(--navy)] shadow-xs transition-all hover:border-[var(--navy)] hover:bg-slate-50"
        >
          <FileText className="h-4 w-4 text-slate-500" aria-hidden="true" />
          View Consent Agreement
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[var(--line)] bg-white p-10 text-center">
          <Users className="mx-auto mb-3 h-9 w-9 text-slate-300" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-500">
            {search ? 'No families match your search.' : 'No active families enrolled.'}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-xs">
          <table className="w-full text-sm">
            <thead className="border-b border-[var(--line)] bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-500">Family</th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-500">Children</th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-500">Consent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {filtered.map((f) => (
                <tr key={f.id} className="transition-colors hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[var(--navy)]">{f.name}</p>
                    {f.email && <p className="text-xs text-slate-500">{f.email}</p>}
                    {f.phone && <p className="text-xs text-slate-400">{f.phone}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {f.students.length === 0 ? (
                        <span className="text-xs text-slate-400">—</span>
                      ) : (
                        f.students.map((s) => (
                          <span
                            key={s.id}
                            className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700"
                          >
                            {s.name}{s.grade ? ` · ${s.grade}` : ''}
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {f.consentedAt ? (
                      <div className="flex items-center gap-1.5 text-emerald-700">
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <div>
                          <p className="text-xs font-semibold">Consent signed</p>
                          <p className="text-[11px] text-emerald-600">
                            {new Date(f.consentedAt).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-amber-700">
                        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="text-xs font-semibold">Pending</span>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConsentAgreementModal open={showAgreement} onClose={() => setShowAgreement(false)} />
    </div>
  )
}
