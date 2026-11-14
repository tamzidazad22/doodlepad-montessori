'use client'
import { useState } from 'react'
import Link from 'next/link'
import { Pencil, Mic, Type as TypeIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { ResourceEditor, ResourceLinks } from '@/components/LearningResources'
import StudentCanvas from '@/components/student/StudentCanvas'
import VoiceRecorder from '@/components/student/VoiceRecorder'
import { label, type LearningResource, type LearningWork } from '@/lib/learning-workflow'
import { groupStudentWork, isOverdue } from '@/lib/student-work'

type WorkMode = 'type' | 'draw' | 'voice'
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
export type StudentSessionsData = { sessions: Session[]; records: RecordView[]; work: LearningWork[] }
type Data = StudentSessionsData
type Draft = { response: string; resources: LearningResource[] }
const draftKey = (sessionId: string) => `doodlepad:work-draft:${sessionId}`
// Drafts live in this browser only; every read and write tolerates storage being unavailable.
function readDraft(sessionId: string): Draft | null {
  try {
    const raw = window.localStorage.getItem(draftKey(sessionId))
    if (!raw) return null
    const d = JSON.parse(raw)
    return typeof d?.response === 'string' && Array.isArray(d.resources) ? d : null
  } catch {
    return null
  }
}
function writeDraft(sessionId: string, draft: Draft | null) {
  try {
    if (draft) window.localStorage.setItem(draftKey(sessionId), JSON.stringify(draft))
    else window.localStorage.removeItem(draftKey(sessionId))
  } catch {
    // Saving a draft is a convenience.
  }
}
export default function StudentSessions({
  compact = false,
  initial,
}: {
  compact?: boolean
  initial: StudentSessionsData
}) {
  const [now] = useState(() => Date.now())
  const [data, setData] = useState<Data>(initial),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [restored, setRestored] = useState(false),
    [mode, setMode] = useState<WorkMode>('type'),
    [editor, setEditor] = useState<{
      session: string
      response: string
      resources: LearningResource[]
      version: number
    } | null>(null)
  // Uploads a drawing or voice memo as a work attachment, reusing the learning-files endpoint.
  async function attach(file: File) {
    if (!editor) return
    setError('')
    try {
      const form = new FormData()
      form.set('file', file)
      form.set('session_id', editor.session)
      const res = await fetch('/api/learning-files', { method: 'POST', body: form })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Your attachment could not be added.')
      update({ ...editor, resources: [...editor.resources, data.resource] })
      setNotice('Attached to your work. Add more or submit when you’re ready.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Your attachment could not be added.')
    }
  }
  function update(next: NonNullable<typeof editor>) {
    setEditor(next)
    writeDraft(next.session, { response: next.response, resources: next.resources })
  }
  function closeEditor(sessionId: string) {
    writeDraft(sessionId, null)
    setEditor(null)
    setRestored(false)
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!editor) return
    // Kids who draw or record instead of typing still need a response, so fall back to a note
    // pointing to their attachment when the text box is empty.
    const typed = editor.response.trim()
    if (!typed && editor.resources.length === 0) {
      setError('Add a few words, a drawing, or a voice reflection before submitting.')
      return
    }
    const response = typed || 'I shared my answer in the attached work.'
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/learning-workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'work',
          session_id: editor.session,
          response,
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
      closeEditor(editor.session)
      setNotice('Your work was submitted to your teacher.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Your work could not be submitted.')
    } finally {
      setBusy(false)
    }
  }
  const groups = groupStudentWork(data.sessions, data.records, data.work)
  const sections: { key: string; title: string; items: Session[] }[] = compact
    ? [{ key: 'todo', title: 'Your learning sessions', items: groups.todo.slice(0, 4) }]
    : [
        { key: 'todo', title: 'To do', items: groups.todo },
        { key: 'submitted', title: 'Submitted, waiting for your teacher', items: groups.submitted },
        { key: 'reviewed', title: 'Reviewed', items: groups.reviewed },
      ]
  const shown = sections.reduce((n, g) => n + g.items.length, 0)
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
      {!shown && (
        <p className="text-sm text-slate-500">
          Your teacher’s scheduled learning activities will appear here.
        </p>
      )}
      {sections.map((g) => (
        <div key={g.key} className="space-y-4">
          {!compact && g.items.length > 0 && (
            <h3 className="pt-2 text-sm font-semibold text-slate-600">
              {g.title} · {g.items.length}
            </h3>
          )}
          {g.items.map((s) => {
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
              {g.key === 'todo' && isOverdue(s, now) && (
                <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                  Past due
                </span>
              )}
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
                  if (editor && editor.session !== s.id && !window.confirm('Switch to another session? Your draft stays saved on this device.')) return
                  const draft = readDraft(s.id)
                  setRestored(Boolean(draft))
                  setEditor({
                    session: s.id,
                    response: draft?.response ?? (work?.response || ''),
                    resources: draft?.resources ?? (work?.resources || []),
                    version: work?.version || 0,
                  })
                }}
              >
                {work ? 'Revise your work' : 'Submit work'}
              </Button>
            )}
            {editor?.session === s.id && (
              <form onSubmit={submit} className="space-y-3 border-t border-[var(--line)] pt-3">
                {restored && (
                  <p role="status" className="text-xs text-slate-500">
                    We saved your draft on this device. It is not sent until you submit.
                  </p>
                )}
                <div>
                  <p className="mb-2 text-sm font-medium">How do you want to answer?</p>
                  <div
                    className="flex flex-wrap gap-2"
                    role="tablist"
                    aria-label="Answer with text, a drawing, or your voice"
                  >
                    {(
                      [
                        { key: 'type', label: 'Type', icon: TypeIcon },
                        { key: 'draw', label: 'Draw', icon: Pencil },
                        { key: 'voice', label: 'Record voice', icon: Mic },
                      ] as const
                    ).map((m) => {
                      const Icon = m.icon
                      const on = mode === m.key
                      return (
                        <button
                          key={m.key}
                          type="button"
                          role="tab"
                          aria-selected={on}
                          onClick={() => setMode(m.key)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors ${
                            on
                              ? 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'
                              : 'border-[var(--line)] bg-white text-[var(--navy)] hover:bg-[var(--bg-soft)]'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                          {m.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
                {mode === 'type' && (
                  <label className="block text-sm">
                    Your response
                    <Textarea
                      maxLength={10000}
                      value={editor.response}
                      onChange={(e) => update({ ...editor, response: e.target.value })}
                    />
                  </label>
                )}
                {mode === 'draw' && <StudentCanvas onAttach={attach} disabled={busy} />}
                {mode === 'voice' && <VoiceRecorder onAttach={attach} disabled={busy} />}
                <ResourceEditor
                  items={editor.resources}
                  onChange={(resources) => update({ ...editor, resources })}
                  sessionId={s.id}
                />
                <div className="flex gap-3">
                  <Button disabled={busy}>{busy ? 'Submitting…' : 'Submit to teacher'}</Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm('Discard this draft?')) closeEditor(editor.session)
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
        </div>
      ))}
    </section>
  )
}
