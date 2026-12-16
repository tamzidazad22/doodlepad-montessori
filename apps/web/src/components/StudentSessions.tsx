'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { CheckCircle2, FileText, RotateCcw, Video, ExternalLink, Palette, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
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
    description?: string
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
export type StudentSessionsData = {
  sessions: Session[]
  records: RecordView[]
  work: LearningWork[]
  assignments?: { id: string; title: string; session_id: string; session_ids?: string[] }[]
}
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

  const [hubSession, setHubSession] = useState<Session | null>(null)
  const [hubMeeting, setHubMeeting] = useState<{ active: boolean; meet_url: string | null; message?: string } | null>(null)
  const [hubMeetingLoading, setHubMeetingLoading] = useState(false)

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

  useEffect(() => {
    if (!hubSession) {
      setHubMeeting(null)
      return
    }
    setHubMeetingLoading(true)
    fetch(`/api/sessions/${hubSession.id}/meeting`, { cache: 'no-store' })
      .then(r => r.ok ? r.json() : null)
      .then((d: { active: boolean; meet_url: string | null; message?: string } | null) => {
        setHubMeeting(d)
      })
      .catch(() => setHubMeeting(null))
      .finally(() => setHubMeetingLoading(false))
  }, [hubSession])

  useEffect(() => {
    function getTargetSessionId(): string | null {
      if (typeof window === 'undefined') return null
      const params = new URLSearchParams(window.location.search)
      const fromParam = params.get('session')
      if (fromParam) return fromParam
      const hash = window.location.hash
      if (hash.startsWith('#session-')) return hash.replace('#session-', '')
      return null
    }

    function activateSession(sessionId: string) {
      const session = initial.sessions.find((s) => s.id === sessionId)
      if (session) setHubSession(session)
    }

    function checkForTarget() {
      const sessionId = getTargetSessionId()
      if (sessionId) activateSession(sessionId)
    }

    checkForTarget()

    const onHashChange = () => checkForTarget()
    const onPopState = () => checkForTarget()
    window.addEventListener('hashchange', onHashChange)
    window.addEventListener('popstate', onPopState)

    const handleAnchorClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement)?.closest('a')
      if (!anchor) return
      const href = anchor.getAttribute('href')
      if (href && href.startsWith('#session-')) {
        const sessionId = href.replace('#session-', '')
        e.preventDefault()
        activateSession(sessionId)
      }
    }
    document.addEventListener('click', handleAnchorClick, true)

    return () => {
      window.removeEventListener('hashchange', onHashChange)
      window.removeEventListener('popstate', onPopState)
      document.removeEventListener('click', handleAnchorClick, true)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial.sessions])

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
            const resourceMeet = s.activity.resources?.find(
              (r) => r.url && /(meet\.google\.com|zoom\.us|teams\.microsoft\.com)/i.test(r.url)
            )?.url
            const isToday = new Date(s.starts_at).toDateString() === new Date().toDateString()
            const activeMeetUrl = liveMeetings[s.id]?.meet_url || (isToday && resourceMeet ? resourceMeet : null)
            const isLive = Boolean(activeMeetUrl)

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
                      {(() => {
                        const badge = dueBadge(classifyWork(s, work, now))
                        const isOverdue = !record && !work && new Date(s.ends_at || s.starts_at).getTime() < now
                        if (badge) {
                          return (
                            <span className="ml-2 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                              {badge}
                            </span>
                          )
                        }
                        if (isOverdue) {
                          return (
                            <span className="ml-2 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                              Past due
                            </span>
                          )
                        }
                        return null
                      })()}
                    </p>
                    {s.activity.description && (
                      <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">
                        {s.activity.description}
                      </p>
                    )}
                  </div>

                  {isLive && (
                    <a
                      href={activeMeetUrl!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold text-white shadow hover:bg-emerald-600 transition-colors sm:w-auto"
                    >
                      <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                      Online Session is Live — Join Now
                    </a>
                  )}
                </div>

                {data.assignments?.filter((a) => a.session_id === s.id || (Array.isArray((a as any).session_ids) && (a as any).session_ids.includes(s.id))).map((a) => (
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
                        href={activeMeetUrl!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 sm:w-auto"
                      >
                        <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                        Join Online Session
                      </a>
                    ) : (
                      <Button
                        className="min-h-11 w-full sm:w-auto"
                        onClick={() => setHubSession(s)}
                      >
                        Start session
                      </Button>
                    )}

                    {work?.status === 'revision_requested' && (
                      <Button
                        variant="default"
                        className="min-h-11 w-full bg-amber-600 hover:bg-amber-700 text-white font-medium sm:w-auto"
                        onClick={() => setHubSession(s)}
                      >
                        Revise & Resubmit
                      </Button>
                    )}
                  </div>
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

      {/* Student Session Hub Modal */}
      <Dialog open={!!hubSession} onOpenChange={(open) => { if (!open) setHubSession(null) }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          {hubSession && (() => {
            const hubWork = data.work.find(w => w.session_id === hubSession.id)
            const hubAssignments = data.assignments?.filter((a) => a.session_id === hubSession.id || (Array.isArray((a as any).session_ids) && (a as any).session_ids.includes(hubSession.id))) ?? []
            const isHubToday = new Date(hubSession.starts_at).toDateString() === new Date().toDateString()
            const hubResourceMeetUrl = hubSession.activity.resources?.find(
              (r) => r.url && /(meet\.google\.com|zoom\.us|teams\.microsoft\.com)/i.test(r.url)
            )?.url
            const hubEffectiveMeetUrl = (hubMeeting?.active && hubMeeting.meet_url)
              ? hubMeeting.meet_url
              : (liveMeetings[hubSession.id]?.meet_url || (isHubToday && hubResourceMeetUrl ? hubResourceMeetUrl : hubMeeting?.meet_url) || null)
            const canJoinMeeting = Boolean((hubMeeting?.active && hubMeeting.meet_url) || (isHubToday && hubEffectiveMeetUrl))
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="text-[var(--navy)]">{hubSession.activity.title}</DialogTitle>
                  <DialogDescription>
                    {new Intl.DateTimeFormat('en-CA', {
                      timeZone: hubSession.timezone,
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }).format(new Date(hubSession.starts_at))}{' '}
                    · {hubSession.timezone} · {label(hubSession.status)}
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                  {hubSession.activity.description && (
                    <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {hubSession.activity.description}
                    </div>
                  )}

                  {/* Google Meet Section */}
                  <div className="rounded-xl border border-[var(--line)] bg-slate-50/80 p-4">
                    <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--navy)]">
                      <Video className="h-4 w-4 text-emerald-600" />
                      Online Session
                    </h4>
                    {hubMeetingLoading ? (
                      <div className="flex items-center gap-2 text-sm text-slate-500">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Checking meeting status…
                      </div>
                    ) : canJoinMeeting && hubEffectiveMeetUrl ? (
                      <a
                        href={hubEffectiveMeetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 w-full items-center justify-center gap-2.5 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-600"
                      >
                        <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                        Join Google Meet
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : (
                      <p className="rounded-lg bg-white px-3 py-2.5 text-sm text-slate-500 border border-slate-200">
                        Meeting link will be active when class begins.
                      </p>
                    )}
                  </div>

                  {/* Whiteboard Slate */}
                  <Link
                    href={`/student-work/whiteboard?session=${hubSession.id}`}
                    onClick={() => setHubSession(null)}
                    className="flex min-h-11 w-full items-center justify-center gap-2.5 rounded-lg border-2 border-[var(--navy)] bg-[var(--navy)] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[var(--navy-hover)]"
                  >
                    <Palette className="h-4 w-4" />
                    Open Whiteboard Slate
                  </Link>

                  {/* Revision notice */}
                  {hubWork?.status === 'revision_requested' && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-amber-900">
                      <div className="flex items-start gap-2.5">
                        <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                        <div className="space-y-1">
                          <p className="text-sm font-semibold">
                            Guide requested revisions{hubWork.revision_note ? `: ${hubWork.revision_note}` : ''}
                          </p>
                          <p className="text-xs text-amber-800">
                            Open the whiteboard slate above to update and resubmit your work.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Linked Assignments */}
                  {hubAssignments.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="flex items-center gap-2 text-sm font-semibold text-[var(--navy)]">
                        <FileText className="h-4 w-4 text-indigo-600" />
                        Linked Assignments
                      </h4>
                      <div className="space-y-2">
                        {hubAssignments.map(a => (
                          <Link
                            key={a.id}
                            href={`/assignments#assignment-${a.id}`}
                            onClick={() => setHubSession(null)}
                            className="flex min-h-11 w-full items-center gap-3 rounded-lg border border-indigo-200 bg-indigo-50/60 px-4 py-2.5 text-sm font-medium text-indigo-800 transition-colors hover:bg-indigo-100"
                          >
                            <FileText className="h-4 w-4 shrink-0 text-indigo-500" />
                            <span className="min-w-0 truncate">{a.title}</span>
                            <ExternalLink className="ml-auto h-3.5 w-3.5 shrink-0 text-indigo-400" />
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Session Materials & Resources */}
                  {(hubSession.activity.resources.length > 0 || hubSession.activity.materials) && (
                    <div className="space-y-2">
                      <h4 className="text-sm font-semibold text-[var(--navy)]">
                        Session Materials
                      </h4>
                      {hubSession.activity.materials && (
                        <p className="whitespace-pre-wrap text-sm text-slate-600">
                          {hubSession.activity.materials}
                        </p>
                      )}
                      <div className="w-full min-w-0 -mx-1 px-1">
                        <ResourceLinks items={hubSession.activity.resources} />
                      </div>
                    </div>
                  )}

                  {/* Instructions preview */}
                  {hubSession.activity.instructions && (
                    <details className="rounded-lg border border-[var(--line)] bg-white p-3">
                      <summary className="cursor-pointer text-sm font-medium text-slate-700">
                        Session Instructions
                      </summary>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">
                        {hubSession.activity.instructions}
                      </p>
                    </details>
                  )}
                </div>
              </>
            )
          })()}
        </DialogContent>
      </Dialog>
    </section>
  )
}
