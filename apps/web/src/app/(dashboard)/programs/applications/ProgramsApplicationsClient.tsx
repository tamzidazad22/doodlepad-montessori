'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import {
  Link2,
  Check,
  Clock,
  ChevronLeft,
  Users,
} from 'lucide-react'
import type { Program } from '@/lib/classes'

interface Application {
  id: string
  program_id: string
  child_name: string
  child_age: string
  caregiver_name: string
  caregiver_email: string
  caregiver_phone: string
  status: string
  created_at: string
}

interface Props {
  schoolId: string
  schoolName: string
  programs: Program[]
  applications: Application[]
}

export default function ProgramsApplicationsClient({
  schoolId,
  schoolName,
  programs,
  applications,
}: Props) {
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const applicationsByProgram = useMemo(() => {
    const map = new Map<string, Application[]>()
    for (const app of applications) {
      const list = map.get(app.program_id) || []
      list.push(app)
      map.set(app.program_id, list)
    }
    return map
  }, [applications])

  const copyLink = async (programId: string) => {
    const url = `${window.location.origin}/programs/apply/${programId}`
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
          Applications & Links
        </h1>
        <p className="text-sm text-[var(--slate)] max-w-xl">
          Share public application links for each program. Families apply without needing an account.
        </p>
      </header>

      <section className="space-y-4">
        {programs.map((program) => {
          const apps = applicationsByProgram.get(program.id) || []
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
                    {program.age_band} · {program.meeting_location || 'Campus'}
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
                      <span>Copy Application Link</span>
                    </>
                  )}
                </button>
              </div>

              {apps.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {apps.map((app) => (
                    <div
                      key={app.id}
                      className="flex items-center justify-between gap-4 px-6 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--navy)] truncate">
                          {app.child_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {app.caregiver_name} · {app.caregiver_email}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                            app.status === 'approved'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : app.status === 'rejected'
                                ? 'bg-red-50 text-red-700 border border-red-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {app.status === 'approved' ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {app.status || 'pending'}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(app.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  ))}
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
    </div>
  )
}
