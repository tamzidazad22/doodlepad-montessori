'use client'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { SchoolClass } from '@/lib/classes'
export default function ClassHistory({
  id,
  students,
  guides,
}: {
  id: string
  students: { id: string; name: string }[]
  guides: { id: string; name: string }[]
}) {
  const [history, setHistory] = useState<
      { id: number; version: number; recorded_at: string; state: SchoolClass }[] | null
    >(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function load() {
    if (history) {
      setHistory(null)
      return
    }
    setBusy(true)
    setError('')
    try {
      const res = await fetch(`/api/classes/history?id=${id}`)
      const body = await res.json()
      if (!res.ok) throw new Error(body.error)
      setHistory(body.history)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'History could not be loaded.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      <Button size="sm" variant="outline" disabled={busy} onClick={load}>
        {busy ? 'Loading…' : history ? 'Hide history' : 'Class history'}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {history && (
        <ul className="mt-3 space-y-3 text-xs text-slate-500">
          {history.map((h) => (
            <li key={h.id}>
              <p className="font-semibold">
                Version {h.version} · {new Date(h.recorded_at).toLocaleString()} · {h.state.name}
                {h.state.archived ? ' · Archived' : ''}
              </p>
              <p>
                {h.state.student_ids.length} students · {h.state.guide_ids.length} guides ·{' '}
                {h.state.assignments.length} curricula
              </p>
              <details>
                <summary className="cursor-pointer">
                  View preserved memberships and learning paths
                </summary>
                <div className="mt-2 space-y-2">
                  <p>
                    Students:{' '}
                    {h.state.student_ids
                      .map((id) => students.find((p) => p.id === id)?.name || 'Former learner')
                      .join(', ')}
                  </p>
                  <p>
                    Guides:{' '}
                    {h.state.guide_ids
                      .map((id) => guides.find((p) => p.id === id)?.name || 'Former guide')
                      .join(', ')}
                  </p>
                  {h.state.assignments.map((a) => (
                    <div key={a.plan_id}>
                      <p>
                        {a.snapshot?.title} · {a.approach.replaceAll('_', ' ')}
                      </p>
                      {a.overrides.map((o) => (
                        <p key={o.student_id}>
                          {students.find((p) => p.id === o.student_id)?.name || 'Former learner'} ·{' '}
                          {o.start_unit === null ? 'Default start' : `Unit ${o.start_unit + 1}`} ·{' '}
                          {o.pace}
                          {o.notes ? ` · ${o.notes}` : ''}
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
