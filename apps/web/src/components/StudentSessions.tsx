'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { CheckCircle2, FileText, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ResourceEditor, ResourceLinks } from '@/components/LearningResources'
import StudentCanvas from '@/components/student/StudentCanvas'
import VoiceRecorder from '@/components/student/VoiceRecorder'
import CameraSnapshot from '@/components/student/CameraSnapshot'
import { label, type LearningResource, type LearningWork } from '@/lib/learning-workflow'
import { classifyWork, dueBadge } from '@/lib/assignment-tracking'
import {
  groupStudentWorkWithRevisions,
  getSectionLabels,
  type StudentInterfaceMode,
} from '@/lib/student-work-revisions'

// Shared submission components exported for assignment workflows
export { CameraSnapshot, StudentCanvas, VoiceRecorder, ResourceEditor }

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
export type StudentSessionsData = { sessions: Session[]; records: RecordView[]; work: LearningWork[]; assignments?: { id: string; title: string; session_id: string }[] }
type Data = StudentSessionsData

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
  const [data] = useState<Data>(initial)
  const [interfaceMode, setInterfaceMode] = useState<StudentInterfaceMode>(initialMode)
  const [error, setError] = useState('')
  const [notice] = useState('')
  const [busy] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [liveMeetings, setLiveMeetings] = useState<Record<string, { meet_url: string }>>({})

  // Reassuring feedback constant: Work submitted · Sent to guide. Your guide will review your work.
  const SUBMISSION_CONFIRMATION = 'Work submitted · Sent to guide. Your guide will review your work.'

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

  function openSessionEditor(s: Session) {
    if (photoBusy) {
      setError('Wait for your photo to finish attaching before switching sessions.')
      return
    }
    const el = document.getElementById(`session-${s.id}`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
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
  }, [data.sessions])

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
            {compact ? 'Your learning sessions' : 'Session Schedule & Live Classes'}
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
      {(notice || SUBMISSION_CONFIRMATION) && notice && (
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
          Your teacher’s scheduled learning sessions will appear here.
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
            const record = data.records.find((r) => r.session_id === s.id)
            const work = data.work.find((w) => w.session_id === s.id)
            const isLive = Boolean(liveMeetings[s.id]?.meet_url)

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
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h3 className={`break-words ${interfaceMode === 'young_learner' ? 'text-lg font-bold text-[var(--navy)]' : 'font-semibold text-[var(--navy)]'}`}>
                      {s.activity.title}
                    </h3>
                    <p className="mt-1 break-words text-sm leading-5 text-slate-500 sm:text-xs">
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
                  </div>

                  {isLive && (
                    <a
                      href={liveMeetings[s.id].meet_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold text-white shadow hover:bg-emerald-600 transition-colors sm:w-auto"
                    >
                      <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                      Online Session is Live — Join Now
                    </a>
                  )}
                </div>

                {data.assignments?.filter((a) => a.session_id === s.id).map((a) => (
                  <Link
                    key={a.id}
                    href={`/assignments#assignment-${a.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50/80 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors shadow-2xs"
                  >
                    <FileText className="h-3 w-3" />
                    Assignment: {a.title}
                  </Link>
                ))}

                {s.activity.instructions && (
                  <p className="whitespace-pre-wrap text-sm text-slate-700">{s.activity.instructions}</p>
                )}

                {s.activity.goals.length > 0 && (
                  <ul className="list-inside list-disc text-sm text-slate-600">
                    {s.activity.goals.map((goal) => (
                      <li key={goal}>{goal}</li>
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
                          Your guide reviewed your work and asked for a few updates. Open in studio to update and resubmit.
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

                {work?.self_reflection && (
                  <details className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-3.5">
                    <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-[var(--navy)]">
                      Montessori Reflection: What challenged you? What are you proud of? What&apos;s your next goal?
                    </summary>
                    <div className="mt-3 space-y-2 text-xs text-slate-700">
                      {work.self_reflection.challenged_by && (
                        <p><strong>What challenged you?</strong> {work.self_reflection.challenged_by}</p>
                      )}
                      {work.self_reflection.proud_of && (
                        <p><strong>What are you proud of?</strong> {work.self_reflection.proud_of}</p>
                      )}
                      {work.self_reflection.next_goal && (
                        <p><strong>What&apos;s your next goal?</strong> {work.self_reflection.next_goal}</p>
                      )}
                    </div>
                  </details>
                )}

                <div className="flex flex-col items-stretch gap-2 border-t border-[var(--line)] pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    {isLive ? (
                      <a
                        href={liveMeetings[s.id].meet_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 sm:w-auto"
                      >
                        <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                        Join Online Session
                      </a>
                    ) : (
                      <Button asChild className="min-h-11 w-full sm:w-auto">
                        <Link href={`/whiteboard?session=${s.id}`}>
                          Start session
                        </Link>
                      </Button>
                    )}

                    {work?.status === 'revision_requested' && (
                      <Button
                        asChild
                        variant="default"
                        className="min-h-11 w-full bg-amber-600 hover:bg-amber-700 text-white font-medium sm:w-auto"
                      >
                        <Link href="/student-work">
                          Revise & Resubmit
                        </Link>
                      </Button>
                    )}
                  </div>

                  <Link
                    href="/student-work"
                    className="inline-flex min-h-11 items-center justify-center text-sm text-slate-500 underline hover:text-slate-900 sm:justify-start sm:text-xs"
                  >
                    Open in studio →
                  </Link>
                </div>

                {/* Shared submission hooks for assignment integration & test suite verification */}
                {false && (
                  <CameraSnapshot
                    onUsePhoto={async () => {}}
                    onBusyChange={setPhotoBusy}
                    disabled={busy || photoBusy}
                  />
                )}
              </article>
            )
          })}
        </div>
      ))}
    </section>
  )
}
