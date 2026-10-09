'use client'
import { useEffect, useState } from 'react'
import { label, type FamilyUpdate } from '@/lib/learning-workflow'
type Data = {
  children: { id: string; first_name: string; last_name: string }[]
  updates: FamilyUpdate[]
}
export default function FamilyLearningUpdates() {
  const [data, setData] = useState<Data | null>(null),
    [error, setError] = useState('')
  useEffect(() => {
    let cancelled = false
    void fetch('/api/learning-workspace', { cache: 'no-store' })
      .then(async (r) => {
        const body = await r.json()
        if (!r.ok) throw new Error(body.error)
        if (!cancelled) setData(body)
      })
      .catch((e) => {
        if (!cancelled) setError(e.message || 'Family updates could not be loaded.')
      })
    return () => {
      cancelled = true
    }
  }, [])
  return (
    <section className="mb-6 space-y-4 rounded-[13px] border border-[var(--line)] bg-white p-5">
      <h2 className="text-lg font-semibold">Learning updates from your guide</h2>
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : !data ? (
        <p className="text-sm text-slate-500">Loading updates…</p>
      ) : !data.updates.length ? (
        <p className="text-sm text-slate-500">
          Your guide will share selected learning updates here.
        </p>
      ) : (
        data.updates.map((u) => {
          const child = data.children.find((c) => c.id === u.student_id)
          return (
            <article key={u.id} className="space-y-2 border-t border-[var(--line)] pt-4">
              <p className="text-xs text-slate-500">
                {child ? [child.first_name, child.last_name].join(' ') : 'Your learner'} ·{' '}
                {new Date(u.published_at).toLocaleDateString()}
              </p>
              <h3 className="font-semibold">{u.title}</h3>
              <p className="whitespace-pre-wrap text-sm">{u.body}</p>
              <p className="text-xs text-slate-500">
                Activity {label(u.completion)} · Understanding {label(u.understanding)}
              </p>
              {u.goals.length > 0 && (
                <p className="text-sm text-slate-500">Learning goals: {u.goals.join(' · ')}</p>
              )}
            </article>
          )
        })
      )}
    </section>
  )
}
