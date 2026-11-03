'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { ResourceEditor, ResourceLinks } from '@/components/LearningResources'
import { label, type LearningResource, type LearningWork } from '@/lib/learning-workflow'
type Session = {
  id: string
  starts_at: string
  ends_at: string
  timezone: string
  status: string
  activity: {
    title: string
    instructions: string
    goals: string[]
    materials: string
    resources: LearningResource[]
  }
}
type RecordView = {
  session_id: string
  completion: string
  understanding: string
  goal_refs: string[]
  student_feedback: string
}
type Data = { sessions: Session[]; records: RecordView[]; work: LearningWork[] }
export default function StudentSessions({ compact = false }: { compact?: boolean }) {
  const [now] = useState(() => Date.now())
  const [data, setData] = useState<Data | null>(null),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [editor, setEditor] = useState<{
      session: string
      response: string
      resources: LearningResource[]
      version: number
    } | null>(null)
  useEffect(() => {
    let cancelled = false
    void fetch('/api/learning-workspace', { cache: 'no-store' })
      .then(async (r) => {
        const body = await r.json()
        if (!r.ok) throw new Error(body.error)
        if (!cancelled) setData(body)
      })
      .catch((e) => {
        if (!cancelled) setError(e.message || 'Your sessions could not be loaded.')
      })
    return () => {
      cancelled = true
    }
  }, [])
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!editor) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/learning-workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'work',
          session_id: editor.session,
          response: editor.response,
          resources: editor.resources,
          version: editor.version,
        }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Your work could not be submitted.')
      setData((d) =>
        d
          ? { ...d, work: [...d.work.filter((w) => w.session_id !== editor.session), body.work] }
          : d,
      )
      setEditor(null)
      setNotice('Your work was submitted to your teacher.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Your work could not be submitted.')
    } finally {
      setBusy(false)
    }
  }
  if (!data)
    return (
      <p
        role={error ? 'alert' : undefined}
        className={error ? 'text-sm text-red-700' : 'text-sm text-slate-500'}
      >
        {error || 'Loading your learning sessions…'}
      </p>
    )
  const sessions = data.sessions
    .filter(
      (s) =>
        s.status !== 'cancelled' &&
        (!compact || (s.status === 'planned' && Date.parse(s.ends_at) >= now)),
    )
    .slice(0, compact ? 4 : undefined)
  return (
    <section className="space-y-4">
      <div className="flex justify-between gap-4">
        <h2 className="font-semibold">
          {compact ? 'Your learning sessions' : 'Session work and feedback'}
        </h2>
        {compact && (
          <Link href="/student-work" className="text-sm underline">
            All my work →
          </Link>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-[var(--emerald-dark)]">
          {notice}
        </p>
      )}
      {!sessions.length && (
        <p className="text-sm text-slate-500">
          Your teacher’s scheduled learning activities will appear here.
        </p>
      )}
      {sessions.map((s) => {
        const record = data.records.find((r) => r.session_id === s.id),
          work = data.work.find((w) => w.session_id === s.id)
        return (
          <article
            key={s.id}
            className="space-y-3 rounded-[13px] border border-[var(--line)] bg-white p-5"
          >
            <h3 className="font-semibold">{s.activity.title}</h3>
            <p className="text-xs text-slate-500">
              {new Intl.DateTimeFormat('en-CA', {
                timeZone: s.timezone,
                dateStyle: 'medium',
                timeStyle: 'short',
              }).format(new Date(s.starts_at))}{' '}
              · {s.timezone} · {label(s.status)}
            </p>
            <p className="whitespace-pre-wrap text-sm">{s.activity.instructions}</p>
            {s.activity.goals.length > 0 && (
              <ul className="list-inside list-disc text-sm text-slate-600">
                {s.activity.goals.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            )}
            {s.activity.materials && (
              <p className="whitespace-pre-wrap text-sm text-slate-500">
                Materials: {s.activity.materials}
              </p>
            )}
            <ResourceLinks items={s.activity.resources} />
            {record && (
              <div className="rounded-lg bg-slate-50 p-3 text-sm">
                <p>
                  Activity: {label(record.completion)} · Understanding:{' '}
                  {label(record.understanding)}
                </p>
                {record.student_feedback && (
                  <p className="mt-2 whitespace-pre-wrap">
                    Teacher feedback: {record.student_feedback}
                  </p>
                )}
              </div>
            )}
            {work && (
              <details>
                <summary className="cursor-pointer text-sm font-medium">
                  Your submitted work
                </summary>
                <p className="my-2 whitespace-pre-wrap text-sm">{work.response}</p>
                <ResourceLinks items={work.resources} />
              </details>
            )}
            {!compact && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  if (editor && !window.confirm('Discard unsaved work?')) return
                  setEditor({
                    session: s.id,
                    response: work?.response || '',
                    resources: work?.resources || [],
                    version: work?.version || 0,
                  })
                }}
              >
                {work ? 'Revise your work' : 'Submit work'}
              </Button>
            )}
            {editor?.session === s.id && (
              <form onSubmit={submit} className="space-y-3 border-t border-[var(--line)] pt-3">
                <label className="block text-sm">
                  Your response
                  <Textarea
                    required
                    maxLength={10000}
                    value={editor.response}
                    onChange={(e) => setEditor({ ...editor, response: e.target.value })}
                  />
                </label>
                <ResourceEditor
                  items={editor.resources}
                  onChange={(resources) => setEditor({ ...editor, resources })}
                  sessionId={s.id}
                />
                <div className="flex gap-3">
                  <Button disabled={busy}>{busy ? 'Submitting…' : 'Submit to teacher'}</Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm('Discard unsaved work?')) setEditor(null)
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            )}
          </article>
        )
      })}
    </section>
  )
}
