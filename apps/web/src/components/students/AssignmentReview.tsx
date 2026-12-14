'use client'

import React, { useMemo, useRef, useState } from 'react'
import {
  AlertTriangle, Bookmark, CheckCircle2, ExternalLink, FileText, MessageSquare, Mic, Video, X, ZoomIn,
} from 'lucide-react'
import { MiniBoard } from '@/components/whiteboard/WhiteboardCanvas'
import { getAssignmentFeedback, MASTERY_LEVELS, type AssignmentReviewDetails } from '@/lib/assignment-grading'
import { deserializeBoard } from '@/lib/whiteboard'

export type ReviewedSubmission = AssignmentReviewDetails & {
  id?: string
  assignment_id?: string
  student_id?: string
  status?: string
  submission_type?: string
  response?: string
  attachments?: unknown[]
  quiz_answers?: Record<string, unknown>
  mastery_rating?: number | null
  score?: number | null
  submitted_at?: string | null
  [key: string]: unknown
}

function safeLink(value: unknown): string | undefined {
  if (typeof value !== 'string') return
  const url = value.trim()
  if (url.includes('\\') || /[\u0000-\u001f\u007f]/.test(url)) return
  if (/^\/api\/learning-files\/[a-z0-9_-]+(?:\?[^#]*)?(?:#.*)?$/i.test(url)) return url
  if (!/^https?:\/\//i.test(url)) return
  try {
    const parsed = new URL(url)
    if (parsed.hostname && !parsed.username && !parsed.password) return url
  } catch {
    return
  }
}

function safeImage(value: unknown): string | undefined {
  if (typeof value !== 'string') return
  const str = value.trim()
  if (str.startsWith('data:image/')) {
    const commaIndex = str.indexOf(',')
    if (commaIndex > 0) {
      const header = str.slice(0, commaIndex)
      if (/^data:image\/[a-zA-Z0-9.+-]+(;[a-zA-Z0-9.+=_-]+)*$/i.test(header)) {
        return str
      }
    }
  }
  return safeLink(str)
}

function getPreviewFiles(attachments: unknown[] = []) {
  return attachments.flatMap((attachment) => {
    if (!attachment || typeof attachment !== 'object') return []
    const file = attachment as Record<string, unknown>
    const nameValue = file.name || file.file_name
    const name = typeof nameValue === 'string' && nameValue.trim() ? nameValue.trim() : 'Submitted file'
    const typeValue = file.type || file.mime_type
    const type = typeof typeValue === 'string' ? typeValue.toLowerCase() : ''
    const image = type.startsWith('image/') || /\.(png|jpe?g|gif|webp)$/i.test(name)
      || (typeof file.url === 'string' && file.url.startsWith('data:image/'))
    const audio = type === 'audio' || type.startsWith('audio/') || /\.(aac|m4a|mp3|oga|ogg|wav)$/i.test(name)
    const url = image ? safeImage(file.url) : safeLink(file.url)
    return url ? [{ name, url, image, audio }] : []
  })
}

function SubmissionLink({ url, label, project }: { url: string; label: string; project?: boolean }) {
  const Icon = project ? Bookmark : FileText
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
    >
      <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-500" />
      <span className="min-w-0 flex-1 break-words">{label}</span>
      <ExternalLink aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-slate-500" />
    </a>
  )
}

function ZoomableImage({
  src,
  label,
  fallback,
}: {
  src: string
  label: string
  fallback?: React.ReactNode
}) {
  const [loadError, setLoadError] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)

  if (loadError) {
    if (fallback) return <>{fallback}</>
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
        <AlertTriangle className="h-4 w-4 text-slate-400" />
        <span>Unable to display image preview.</span>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="group relative block w-full cursor-zoom-in overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
        aria-label={`Enlarge ${label}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={label}
          loading="lazy"
          onError={() => setLoadError(true)}
          className="max-h-80 w-full object-contain"
        />
        <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs group-hover:bg-slate-50">
          <ZoomIn aria-hidden="true" className="h-3.5 w-3.5" /> Enlarge
        </span>
      </button>
      <dialog
        ref={dialog}
        aria-label={label}
        className="m-auto max-h-[94dvh] max-w-[94vw] overflow-auto rounded-[13px] border border-slate-200 bg-white p-3 shadow-xl backdrop:bg-slate-900/75"
      >
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-slate-900">{label}</span>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close enlarged preview" className="rounded-full p-2 text-slate-500 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={label}
          loading="lazy"
          onError={() => setLoadError(true)}
          className="max-h-[80dvh] max-w-full object-contain"
        />
      </dialog>
    </div>
  )
}

export function AssignmentRevisionNotice({ submission }: { submission: AssignmentReviewDetails }) {
  const instruction = submission.revision_note?.trim() || submission.feedback?.trim()
  return (
    <section className="flex items-start gap-3 rounded-[13px] border border-amber-200 bg-amber-50 p-4 text-amber-950" aria-label="Revision requested">
      <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
      <div className="min-w-0 space-y-1">
        <h3 className="text-sm font-bold">Revision Requested by Teacher</h3>
        {instruction && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{instruction}</p>}
      </div>
    </section>
  )
}

export function GradedAssignmentWork({
  submission,
  points,
  assignmentTitle,
}: {
  submission: ReviewedSubmission
  points?: number | null
  assignmentTitle?: string
}) {
  const attempts = useMemo(() => {
    const atts = submission.quiz_answers?._attempts
    return Array.isArray(atts) ? (atts as Array<Record<string, unknown>>) : []
  }, [submission.quiz_answers?._attempts])

  const [selectedAttemptIdx, setSelectedAttemptIdx] = useState<number | null>(null)

  const currentAttempt = selectedAttemptIdx !== null && attempts[selectedAttemptIdx] ? attempts[selectedAttemptIdx] : null

  const effectiveSubmission: ReviewedSubmission = useMemo(() => {
    if (!currentAttempt) return submission
    return {
      ...submission,
      submitted_at: (currentAttempt.submitted_at as string | null) || submission.submitted_at,
      response: (currentAttempt.response as string | undefined) ?? submission.response,
      attachments: (currentAttempt.attachments as unknown[] | undefined) ?? submission.attachments,
      submission_type: (currentAttempt.submission_type as string | undefined) || submission.submission_type,
      status: (currentAttempt.status as string | undefined) || submission.status,
      score: (currentAttempt.score as number | null | undefined) ?? submission.score,
      mastery_rating: (currentAttempt.mastery_rating as number | null | undefined) ?? submission.mastery_rating,
      feedback: (currentAttempt.feedback as string | null | undefined) ?? submission.feedback,
      quiz_answers: (currentAttempt.quiz_answers as Record<string, unknown> | undefined) ?? submission.quiz_answers,
    }
  }, [submission, currentAttempt])

  const feedback = getAssignmentFeedback(effectiveSubmission)
  const feedbackAudio = safeLink(effectiveSubmission.feedback_audio_url)
  const feedbackVideo = safeLink(effectiveSubmission.feedback_video_url)
  const mastery = MASTERY_LEVELS.find((level) => level.score === effectiveSubmission.mastery_rating)
  const submittedDate = effectiveSubmission.submitted_at ? new Date(effectiveSubmission.submitted_at) : null
  const validDate = submittedDate && !Number.isNaN(submittedDate.getTime())

  const answers = effectiveSubmission.quiz_answers
  const response = effectiveSubmission.response?.trim()
  const responseLink = safeLink(response)
  const voiceMemo = effectiveSubmission.submission_type === 'voice_memo' ? responseLink : undefined
  const projectLinks = [...new Set([
    safeLink(answers?._work_link),
    safeLink(effectiveSubmission.student_work_link),
    effectiveSubmission.submission_type === 'project_link' ? responseLink : undefined,
  ].filter((url): url is string => Boolean(url)))]
  const snapshot = safeImage(answers?._snapshot_url)
  const files = getPreviewFiles(effectiveSubmission.attachments)
  const drawing = files.find((file) => file.image)
  const isDrawing = effectiveSubmission.submission_type === 'whiteboard_drawing' || effectiveSubmission.submission_type === 'real_time_collab'
  const boardSource = answers?._board_doc || (isDrawing && response?.startsWith('{') ? response : null)
  const board = boardSource ? deserializeBoard(boardSource) : null
  const boardObjects = board?.objects.filter((object) => object.type !== 'image' || safeImage(object.url)) ?? []
  const hasBoard = Boolean(board && (boardObjects.length > 0 || board.backgroundUrl))
  const writtenResponse = !voiceMemo && !projectLinks.includes(response ?? '') && !(isDrawing && response?.startsWith('{'))
    ? response
    : undefined

  const miniBoardPreview = hasBoard && board ? (
    <MiniBoard
      template={board.template || 'blank'}
      templatePrompts={board.templatePrompts}
      backgroundUrl={safeImage(board.backgroundUrl) || board.backgroundUrl}
      layers={[boardObjects]}
      label="Student annotated worksheet"
    />
  ) : null

  return (
    <article className="overflow-hidden rounded-[13px] border border-slate-200 bg-white shadow-xs">
      <header className="space-y-3 border-b border-emerald-100 bg-emerald-50/60 p-4 sm:p-5">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-sm font-bold text-emerald-800">
          <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-emerald-600" /> Graded &amp; Approved
        </div>
        {assignmentTitle && (
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800/80">{assignmentTitle}</p>
        )}
        <h3 className="text-lg font-bold text-slate-900">Graded Work &amp; Teacher Feedback</h3>
        {(effectiveSubmission.mastery_rating != null || effectiveSubmission.score != null) && (
          <div className="flex flex-wrap gap-2 text-xs font-semibold text-slate-800">
            {effectiveSubmission.mastery_rating != null && (
              <span className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5">
                Mastery: Level {effectiveSubmission.mastery_rating}/4{mastery && ` · ${mastery.label}`}
              </span>
            )}
            {effectiveSubmission.score != null && (
              <span className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 tabular-nums">
                {effectiveSubmission.score} / {points || 100} pts
              </span>
            )}
          </div>
        )}
      </header>

      {attempts.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-emerald-100 bg-emerald-50/40 px-4 py-2.5 sm:px-5">
          <span className="text-xs font-semibold text-slate-600">Attempts ({attempts.length}):</span>
          <div className="flex flex-wrap gap-1.5">
            {attempts.map((att, idx) => {
              const isSelected = selectedAttemptIdx === idx || (selectedAttemptIdx === null && idx === attempts.length - 1)
              const isLatest = idx === attempts.length - 1
              const timeStr = att.submitted_at
                ? new Date(att.submitted_at as string).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  })
                : `Attempt ${(att.attempt_number as number) || idx + 1}`

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedAttemptIdx(idx)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    isSelected
                      ? 'bg-emerald-700 text-white shadow-2xs'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  <span>Attempt {(att.attempt_number as number) || idx + 1}</span>
                  <span className={isSelected ? 'text-emerald-200' : 'text-slate-400'}>• {timeStr}</span>
                  {isLatest && (
                    <span
                      className={`rounded-sm px-1 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                        isSelected ? 'bg-emerald-800 text-emerald-100' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      Latest
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="divide-y divide-slate-100">
        <section className="space-y-3 p-4 sm:p-5">
          <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <MessageSquare aria-hidden="true" className="h-4 w-4 text-emerald-700" /> Teacher Feedback
          </h4>
          {feedback && (
            <blockquote className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 text-sm leading-relaxed whitespace-pre-wrap break-words text-slate-800">
              {feedback}
            </blockquote>
          )}
          {feedbackAudio && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <Mic aria-hidden="true" className="h-4 w-4" /> Teacher Voice Feedback
              </p>
              <audio controls preload="auto" playsInline crossOrigin="anonymous" aria-label="Teacher Voice Feedback" className="w-full" onError={(e) => { const el = e.currentTarget; if (!el.dataset.retried) { el.dataset.retried = '1'; el.load() } }}>
                <source src={feedbackAudio} type="audio/webm" />
                <source src={feedbackAudio} type="audio/mp4" />
                <source src={feedbackAudio} />
              </audio>
              <a href={feedbackAudio} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-700">Audio not playing? Open in new tab</a>
            </div>
          )}
          {feedbackVideo && (
            <a href={feedbackVideo} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50">
              <Video aria-hidden="true" className="h-4 w-4 text-slate-500" /> Teacher Video Feedback
              <ExternalLink aria-hidden="true" className="h-3.5 w-3.5 text-slate-500" />
            </a>
          )}
          {!feedback && !feedbackAudio && !feedbackVideo && (
            <p className="text-sm text-slate-600">Your teacher approved this work without adding a comment.</p>
          )}
        </section>

        <section className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <FileText aria-hidden="true" className="h-4 w-4 text-slate-500" /> Your Submission
            </h4>
            {validDate && (
              <time className="text-xs text-slate-500" dateTime={submittedDate.toISOString()}>
                Submitted {submittedDate.toLocaleDateString(undefined, { dateStyle: 'medium' })}
              </time>
            )}
          </div>
          {writtenResponse && (
            <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed whitespace-pre-wrap break-words text-slate-800">
              {writtenResponse}
            </p>
          )}
          {snapshot ? (
            <ZoomableImage src={snapshot} label="Submitted drawing" fallback={miniBoardPreview} />
          ) : hasBoard ? (
            miniBoardPreview
          ) : null}
          {projectLinks.map((url) => <SubmissionLink key={url} url={url} label="Open submitted project or document" project />)}
          {voiceMemo && !files.some((file) => file.audio && file.url === voiceMemo) && (
            <audio controls preload="auto" playsInline crossOrigin="anonymous" aria-label="Your submitted voice memo" className="w-full" onError={(e) => { const el = e.currentTarget; if (!el.dataset.retried) { el.dataset.retried = '1'; el.load() } }}>
              <source src={voiceMemo} type="audio/webm" />
              <source src={voiceMemo} type="audio/mp4" />
              <source src={voiceMemo} />
            </audio>
          )}
          {files.map((file, index) => {
            if (file.url === snapshot || projectLinks.includes(file.url)) return null
            return (
              <div key={`${file.url}-${index}`} className="space-y-2">
                {file.image && <ZoomableImage src={file.url} label={file.name} fallback={miniBoardPreview} />}
                {file.audio && (
                  <audio controls preload="auto" playsInline crossOrigin="anonymous" aria-label={file.name} className="w-full" onError={(e) => { const el = e.currentTarget; if (!el.dataset.retried) { el.dataset.retried = '1'; el.load() } }}>
                    <source src={file.url} type="audio/webm" />
                    <source src={file.url} type="audio/mp4" />
                    <source src={file.url} />
                  </audio>
                )}
                {!file.url.startsWith('data:') && <SubmissionLink url={file.url} label={file.name} />}
              </div>
            )
          })}
          {!writtenResponse && !snapshot && !hasBoard && !projectLinks.length && !voiceMemo && !files.length && (
            <p className="text-sm text-slate-600">A preview isn’t available for this submission.</p>
          )}
        </section>
      </div>
    </article>
  )
}

export function AssignmentReview({
  submission,
  points,
  assignmentTitle,
}: {
  submission: ReviewedSubmission
  points?: number | null
  assignmentTitle?: string
}) {
  return (
    <GradedAssignmentWork
      submission={submission}
      points={points}
      assignmentTitle={assignmentTitle}
    />
  )
}

export default AssignmentReview
