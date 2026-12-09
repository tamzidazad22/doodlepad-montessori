'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Pencil, Mic, Type as TypeIcon, RotateCcw, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { ResourceEditor, ResourceLinks } from '@/components/LearningResources'
import StudentCanvas from '@/components/student/StudentCanvas'
import VoiceRecorder from '@/components/student/VoiceRecorder'
import CameraSnapshot from '@/components/student/CameraSnapshot'
import { label, type LearningResource, type LearningWork } from '@/lib/learning-workflow'
import { classifyWork, dueBadge } from '@/lib/assignment-tracking'
import {
  groupStudentWorkWithRevisions,
  getSectionLabels,
  type SelfReflectionData,
  type StudentInterfaceMode,
} from '@/lib/student-work-revisions'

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
  initialMode = 'standard',
  studentId,
}: {
  compact?: boolean
  initial: StudentSessionsData
  initialMode?: StudentInterfaceMode
  studentId?: string
}) {
  const [now] = useState(() => Date.now())
  const [data, setData] = useState<Data>(initial),
    [interfaceMode, setInterfaceMode] = useState<StudentInterfaceMode>(initialMode),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [photoBusy, setPhotoBusy] = useState(false),
    [restored, setRestored] = useState(false),
    [mode, setMode] = useState<WorkMode>('type'),
    [selfReflection, setSelfReflection] = useState<SelfReflectionData>({}),
    [editor, setEditor] = useState<{
      session: string
      response: string
      resources: LearningResource[]
      version: number
    } | null>(null),
    [liveMeetings, setLiveMeetings] = useState<Record<string, { meet_url: string }>>({})

  useEffect(() => {
    const today = new Date().toDateString()
    const todaySessions = initial.sessions.filter(s => new Date(s.starts_at).toDateString() === today)
    for (const s of todaySessions) {
      fetch(`/api/sessions/${s.id}/meeting`, { cache: 'no-store' })
        .then(r => r.ok ? r.json() : null)
        .then((d: { active: boolean; meet_url: string | null } | null) => {
          if (d?.active && d.meet_url) {
            setLiveMeetings(prev => ({ ...prev, [s.id]: { meet_url: d.meet_url! } }))
          }
        })
        .catch(() => undefined)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleModeChange(nextMode: StudentInterfaceMode) {
    setInterfaceMode(nextMode)
    try {
      await fetch('/api/student/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          interface_mode: nextMode,
          ...(studentId ? { student_id: studentId } : {}),
        }),
      })
    } catch {
      // Graceful fallback
    }
  }

  async function uploadAttachment(file: File) {
    if (!editor) throw new Error('Open your work before adding a photo.')
    const targetSession = editor.session
    const form = new FormData()
    form.set('file', file)
    form.set('session_id', targetSession)
    const res = await fetch('/api/learning-files', { method: 'POST', body: form })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'Your attachment could not be added.')
    setEditor((current) => {
      if (!current || current.session !== targetSession) return current
      const next = { ...current, resources: [...current.resources, data.resource] }
      writeDraft(next.session, { response: next.response, resources: next.resources })
      return next
    })
    setNotice('Attached to your work. Add more or submit when you’re ready.')
  }

  // Uploads a drawing or voice memo as a work attachment, reusing the learning-files endpoint.
  async function attach(file: File) {
    setError('')
    try {
      await uploadAttachment(file)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Your attachment could not be added.')
    }
  }

  async function attachPhoto(file: File) {
    setError('')
    try {
      await uploadAttachment(file)
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Your photo could not be added.'
      setError(message)
      throw new Error(message)
    }
  }
  function update(next: NonNullable<typeof editor>) {
    setEditor(next)
    writeDraft(next.session, { response: next.response, resources: next.resources })
  }
  function closeEditor(sessionId: string) {
    if (photoBusy) {
      setError('Wait for your photo to finish attaching before closing this work.')
      return
    }
    writeDraft(sessionId, null)
    setEditor(null)
    setRestored(false)
    setSelfReflection({})
  }
  function openSessionEditor(s: Session) {
    if (photoBusy) {
      setError('Wait for your photo to finish attaching before switching sessions.')
      return
    }
    if (
      editor &&
      editor.session !== s.id &&
      !window.confirm('Switch to another session? Your draft stays saved on this device.')
    ) {
      return
    }
    const sessionWork = data.work.find((w) => w.session_id === s.id)
    const draft = readDraft(s.id)
    setRestored(Boolean(draft))
    setEditor({
      session: s.id,
      response: draft?.response ?? (sessionWork?.response || ''),
      resources: draft?.resources ?? (sessionWork?.resources || []),
      version: sessionWork?.version || 0,
    })
    if (sessionWork?.self_reflection) {
      setSelfReflection(sessionWork.self_reflection)
    }

    setTimeout(() => {
      const el = document.getElementById(`session-${s.id}`)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' })
        const ta = el.querySelector('textarea')
        if (ta) ta.focus()
      }
    }, 60)
  }

  useEffect(() => {
    function activateSession(sessionId: string) {
      const session = data.sessions.find((s) => s.id === sessionId)
      if (session) {
        openSessionEditor(session)
      } else {
        const el = document.getElementById(`session-${sessionId}`)
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
      }
    }

    function checkHash() {
      const hash = typeof window !== 'undefined' ? window.location.hash : ''
      if (hash && hash.startsWith('#session-')) {
        activateSession(hash.replace('#session-', ''))
      }
    }

    checkHash()

    const onHashChange = () => checkHash()
    window.addEventListener('hashchange', onHashChange)

    const handleAnchorClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement)?.closest('a')
      if (!target) return
      const href = target.getAttribute('href')
      if (href && href.startsWith('#session-')) {
        const sessionId = href.replace('#session-', '')
        e.preventDefault()
        window.history.pushState(null, '', href)
        activateSession(sessionId)
      }
    }
    document.addEventListener('click', handleAnchorClick, true)

    return () => {
      window.removeEventListener('hashchange', onHashChange)
      document.removeEventListener('click', handleAnchorClick, true)
    }
  }, [data.sessions, data.work])
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!editor || photoBusy) return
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
      let res = await fetch('/api/student/work', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: editor.session,
          response,
          resources: editor.resources,
          version: editor.version,
          self_reflection: selfReflection,
        }),
      })

      if (!res.ok && res.status !== 400 && res.status !== 409) {
        // Fall back to /api/learning-workspace if dedicated route is not reachable
        res = await fetch('/api/learning-workspace', {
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
      }

      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Your work could not be submitted.')
      setData((d) =>
        d
          ? { ...d, work: [...d.work.filter((w) => w.session_id !== editor.session), body.work] }
          : d,
      )
      closeEditor(editor.session)
      setNotice('Work submitted · Sent to guide. Your guide will review your work.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Your work could not be submitted.')
    } finally {
      setBusy(false)
    }
  }
  const groups = groupStudentWorkWithRevisions(data.sessions, data.records, data.work)
  const labels = getSectionLabels(interfaceMode)
  const sections: { key: string; title: string; items: Session[] }[] = compact
    ? [
        ...(groups.needs_revision.length > 0
          ? [{ key: 'needs_revision', title: labels.needs_revision, items: groups.needs_revision }]
          : []),
        { key: 'todo', title: labels.todo, items: groups.todo.slice(0, 4) },
      ]
    : [
        { key: 'needs_revision', title: labels.needs_revision, items: groups.needs_revision },
        { key: 'todo', title: labels.todo, items: groups.todo },
        { key: 'submitted', title: labels.submitted, items: groups.submitted },
        { key: 'reviewed', title: labels.reviewed, items: groups.reviewed },
      ]
  const shown = sections.reduce((n, g) => n + g.items.length, 0)
  return (
    <section className="min-w-0 space-y-4 overflow-x-hidden">
      <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <h2 className="font-semibold text-lg text-[var(--navy)]">
            {compact ? 'Your learning sessions' : 'Session work and feedback'}
          </h2>
          {interfaceMode === 'young_learner' && !compact && (
            <p className="text-xs font-medium text-emerald-700">
              Children&apos;s House Mode · Big tactile cards for young explorers
            </p>
          )}
        </div>
        <div className="flex min-w-0 items-center gap-3">
          {!compact && (
            <label className="flex w-full flex-col gap-1.5 text-sm text-slate-600 sm:w-auto sm:flex-row sm:items-center sm:gap-2">
              <span className="text-xs font-medium text-slate-500">View mode:</span>
              <select
                className="min-h-11 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-medium text-[var(--navy)] focus:outline-none focus:ring-2 focus:ring-[var(--emerald)] sm:w-auto"
                value={interfaceMode}
                onChange={(e) => handleModeChange(e.target.value as StudentInterfaceMode)}
              >
                <option value="standard">Standard Studio</option>
                <option value="young_learner">Young Explorer</option>
              </select>
            </label>
          )}
          {compact && (
            <Link href="/student-work" className="inline-flex min-h-11 items-center text-sm underline">
              All my work →
            </Link>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-[13px] border border-emerald-200 bg-[var(--emerald-tint)] p-3.5 text-sm font-medium text-[var(--emerald-dark)] shadow-sm"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--emerald)]" aria-hidden="true" />
          <span>{notice}</span>
        </div>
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
            id={`session-${s.id}`}
            className={`min-w-0 space-y-4 overflow-hidden rounded-[13px] bg-white p-4 transition-all sm:p-6 ${
              interfaceMode === 'young_learner'
                ? 'border-2 border-emerald-300 shadow-sm'
                : 'border border-[var(--line)]'
            }`}
          >
            <h3 className={`break-words ${interfaceMode === 'young_learner' ? 'text-lg font-bold text-[var(--navy)]' : 'font-semibold'}`}>
              {s.activity.title}
            </h3>
            {liveMeetings[s.id] && (
              <a
                href={liveMeetings[s.id].meet_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold text-white shadow hover:bg-emerald-600 transition-colors"
              >
                <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                Online Session is Live — Join Now
              </a>
            )}
            <p className="break-words text-sm leading-5 text-slate-500 sm:text-xs">
              {new Intl.DateTimeFormat('en-CA', {
                timeZone: s.timezone,
                dateStyle: 'medium',
                timeStyle: 'short',
              }).format(new Date(s.starts_at))}{' '}
              · {s.timezone} · {label(s.status)}
              {dueBadge(classifyWork(s, work, now)) && (
                <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                  {dueBadge(classifyWork(s, work, now))}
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

            {work?.status === 'revision_requested' && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
                <div className="flex items-start gap-2.5">
                  <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <div className="space-y-1">
                    <p className="font-semibold text-sm">
                      Guide requested revisions{work.revision_note ? `: ${work.revision_note}` : ''}
                    </p>
                    <p className="text-xs text-amber-800">
                      Your guide reviewed your work and asked for a few updates. Click &ldquo;Revise & Resubmit&rdquo; below to update and send it back.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {work && work.status !== 'revision_requested' && (
              <div className="flex items-center gap-2 pt-1">
                <div
                  role="status"
                  aria-label="Work submitted · Sent to guide"
                  className="inline-flex min-w-0 flex-wrap items-center gap-2 rounded-[13px] border border-emerald-200 bg-[var(--emerald-tint)] px-3 py-2 text-xs font-semibold text-[var(--emerald-dark)] shadow-sm"
                >
                  <CheckCircle2 className="h-4 w-4 text-[var(--emerald)] shrink-0" aria-hidden="true" />
                  <span>Work submitted · Sent to guide</span>
                </div>
              </div>
            )}

            {work && (
              <details>
                <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">
                  Your submitted work
                </summary>
                <p className="my-2 whitespace-pre-wrap text-sm">{work.response}</p>
                <ResourceLinks items={work.resources} />
              </details>
            )}

            {work?.revision_history && work.revision_history.length > 0 && (
              <details className="rounded-lg border border-[var(--line)] bg-slate-50 p-3 text-sm">
                <summary className="min-h-11 cursor-pointer py-3 font-medium text-slate-700">
                  Previous Submissions ({work.revision_history.length})
                </summary>
                <div className="mt-3 space-y-3">
                  {work.revision_history.map((h, idx) => (
                    <div key={idx} className="border-t border-slate-200 pt-2 first:border-0 first:pt-0">
                      <p className="text-xs font-semibold text-slate-500">
                        Attempt {h.version} · {new Date(h.submitted_at).toLocaleString()}
                      </p>
                      <p className="my-1 whitespace-pre-wrap text-sm text-slate-800">{h.response}</p>
                      {h.teacher_note && (
                        <p className="text-xs italic text-amber-900 bg-amber-50/80 rounded px-2 py-1 mt-1 border border-amber-100">
                          Guide note: {h.teacher_note}
                        </p>
                      )}
                      {h.resources && h.resources.length > 0 && <ResourceLinks items={h.resources} />}
                    </div>
                  ))}
                </div>
              </details>
            )}

            {!compact && (
              <Button
                variant={work?.status === 'revision_requested' ? 'default' : 'outline'}
                className={`min-h-11 w-full sm:w-auto ${
                  work?.status === 'revision_requested'
                    ? 'bg-amber-600 hover:bg-amber-700 text-white font-medium'
                    : ''
                }`}
                disabled={busy || photoBusy}
                onClick={() => openSessionEditor(s)}
              >
                {work?.status === 'revision_requested'
                  ? 'Revise & Resubmit'
                  : work
                  ? 'Revise your work'
                  : 'Submit work'}
              </Button>
            )}

            {compact && (
              <div className="flex flex-col items-stretch gap-2 pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <Button
                  size="sm"
                  variant={work?.status === 'revision_requested' ? 'default' : 'outline'}
                  className={`min-h-11 w-full sm:w-auto ${
                    work?.status === 'revision_requested'
                      ? 'bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs'
                      : 'text-xs'
                  }`}
                  disabled={busy || photoBusy}
                  onClick={() => openSessionEditor(s)}
                >
                  {work?.status === 'revision_requested'
                    ? 'Revise & Resubmit'
                    : work
                    ? 'Revise your work'
                    : 'Start session'}
                </Button>
                {photoBusy ? (
                  <span className="inline-flex min-h-11 items-center justify-center text-sm text-slate-400 sm:justify-start sm:text-xs">
                    Attaching photo…
                  </span>
                ) : (
                  <Link
                    href="/student-work"
                    className="inline-flex min-h-11 items-center justify-center text-sm text-slate-500 underline hover:text-slate-900 sm:justify-start sm:text-xs"
                  >
                    Open in studio →
                  </Link>
                )}
              </div>
            )}
            {editor?.session === s.id && (
              <form onSubmit={submit} className="space-y-4 border-t border-[var(--line)] pt-4">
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
                          className={`inline-flex items-center gap-2 rounded-xl border font-semibold transition-all ${
                            interfaceMode === 'young_learner'
                              ? 'min-h-11 px-5 py-3 text-base shadow-sm'
                              : 'min-h-11 px-3.5 py-2 text-sm'
                          } ${
                            on
                              ? 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'
                              : 'border-[var(--line)] bg-white text-[var(--navy)] hover:bg-[var(--bg-soft)]'
                          }`}
                        >
                          <Icon className={interfaceMode === 'young_learner' ? 'h-5 w-5' : 'h-4 w-4'} />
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
                <CameraSnapshot
                  onUsePhoto={attachPhoto}
                  onBusyChange={setPhotoBusy}
                  disabled={busy}
                />
                <ResourceEditor
                  items={editor.resources}
                  onChange={(resources) => update({ ...editor, resources })}
                  sessionId={s.id}
                />

                <details className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-3.5">
                  <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-[var(--navy)]">
                    Montessori Reflection: What challenged you? What are you proud of? What&apos;s your next goal?
                  </summary>
                  <div className="mt-3 space-y-3">
                    <label className="block text-xs font-medium text-slate-700">
                      What challenged you?
                      <input
                        type="text"
                        className="mt-1 block min-h-11 w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                        placeholder="e.g. Measuring the water carefully or writing new vocabulary"
                        value={selfReflection.challenged_by || ''}
                        onChange={(e) =>
                          setSelfReflection((prev) => ({ ...prev, challenged_by: e.target.value }))
                        }
                      />
                    </label>
                    <label className="block text-xs font-medium text-slate-700">
                      What are you proud of?
                      <input
                        type="text"
                        className="mt-1 block min-h-11 w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                        placeholder="e.g. I worked through the whole exercise independently"
                        value={selfReflection.proud_of || ''}
                        onChange={(e) =>
                          setSelfReflection((prev) => ({ ...prev, proud_of: e.target.value }))
                        }
                      />
                    </label>
                    <label className="block text-xs font-medium text-slate-700">
                      What&apos;s your next goal?
                      <input
                        type="text"
                        className="mt-1 block min-h-11 w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                        placeholder="e.g. Try the extended exploration tomorrow"
                        value={selfReflection.next_goal || ''}
                        onChange={(e) =>
                          setSelfReflection((prev) => ({ ...prev, next_goal: e.target.value }))
                        }
                      />
                    </label>
                  </div>
                </details>

                <div className="flex flex-col gap-3 sm:flex-row">
                  <Button className="min-h-11 w-full sm:w-auto" disabled={busy || photoBusy}>
                    {photoBusy ? 'Attaching photo…' : busy ? 'Submitting…' : 'Submit work'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 w-full sm:w-auto"
                    disabled={busy || photoBusy}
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
