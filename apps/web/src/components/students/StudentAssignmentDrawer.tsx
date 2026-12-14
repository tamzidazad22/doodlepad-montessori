'use client'

import React, { useState } from 'react'
import {
  X,
  MapPin,
  CheckCircle2,
  Video,
  Camera,
  FileText,
  Globe,
  ExternalLink,
  Eye,
  Building,
  Bookmark,
  Copy as CopyIcon,
  PenLine,
  Mic,
  PenTool,
  Upload,
  Folder,
  Trash2,
} from 'lucide-react'
import type { AuditChecklist } from '@/types/assignments'
import { getTemplateBadgeInfo, type TemplateMaterial } from '@/lib/template-doctor'
import StudentAssignmentSlate from '@/components/student/StudentAssignmentSlate'
import { AssignmentReview, AssignmentRevisionNotice } from '@/components/students/AssignmentReview'
import StudentCanvas from '@/components/student/StudentCanvas'
import VoiceRecorder from '@/components/student/VoiceRecorder'
import CameraSnapshot from '@/components/student/CameraSnapshot'

export type AssignmentDrawerProps = {
  assignment: {
    id: string
    title: string
    className?: string
    subject?: string
    instructions?: string
    objectives?: string[]
    due_date?: string | null
    allow_peer_showcase?: boolean
    submission_types?: string[]
    template_materials?: TemplateMaterial[]
  }
  studentId?: string
  studentName?: string
  existingSubmission?: any
  isOpen: boolean
  onClose: () => void
  onSubmitSuccess?: (submission: unknown) => void
  onOpenShowcase?: () => void
}

export default function StudentAssignmentDrawer({
  assignment,
  studentId,
  studentName,
  existingSubmission,
  isOpen,
  onClose,
  onSubmitSuccess,
  onOpenShowcase,
}: AssignmentDrawerProps) {
  // Unified Response Mode Tab: Type, Draw, Voice
  const [responseTab, setResponseTab] = useState<'type' | 'draw' | 'voice'>('type')

  // Audit Checklist State
  const [locationName, setLocationName] = useState('')
  const [cityCountry, setCityCountry] = useState('')
  const [wheelchairAccess, setWheelchairAccess] = useState(false)
  const [tactilePaving, setTactilePaving] = useState(false)
  const [sensoryFriendly, setSensoryFriendly] = useState(false)
  const [multilingualSigns, setMultilingualSigns] = useState(false)
  const [freePublicAccess, setFreePublicAccess] = useState(false)

  // Media / Reflection State
  const [videoUrl, setVideoUrl] = useState('')
  const [photoUrl, setPhotoUrl] = useState('')
  const [reflectionText, setReflectionText] = useState('')
  const [customLink, setCustomLink] = useState('')
  const [attachedFiles, setAttachedFiles] = useState<
    Array<{ name: string; url: string; type?: string; size?: number }>
  >([])

  const [submitting, setSubmitting] = useState(false)
  const [photoUploading, setPhotoUploading] = useState(false)
  const [fileUploading, setFileUploading] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitSuccess, setSubmitSuccess] = useState(false)
  const [draftLink, setDraftLink] = useState('')
  const [draftSaving, setDraftSaving] = useState(false)
  const [draftSaved, setDraftSaved] = useState(false)
  const [slateOpen, setSlateOpen] = useState(false)
  const [slateMaterial, setSlateMaterial] = useState<TemplateMaterial | null>(null)
  const [currentSubmission, setCurrentSubmission] = useState<any>(existingSubmission || null)

  React.useEffect(() => {
    if (existingSubmission) {
      setCurrentSubmission(existingSubmission)
      if (existingSubmission.quiz_answers?._work_link) {
        setDraftLink(existingSubmission.quiz_answers._work_link)
      }
      if (existingSubmission.response) {
        setReflectionText(existingSubmission.response)
      }
      return
    }
    if (isOpen && assignment.id) {
      fetch(`/api/assignments/${assignment.id}/submit${studentId ? `?studentId=${studentId}` : ''}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.submission) {
            setCurrentSubmission(data.submission)
            if (data.submission.quiz_answers?._work_link) {
              setDraftLink(data.submission.quiz_answers._work_link)
            }
            if (data.submission.response) {
              setReflectionText(data.submission.response)
            }
          }
        })
        .catch(() => {})
    }
  }, [isOpen, assignment.id, studentId, existingSubmission])

  if (!isOpen) return null

  const isRealTimeCollab =
    assignment.submission_types?.includes('real_time_collab') ||
    (assignment as any).type === 'real_time_collab'

  if (isRealTimeCollab) {
    const effectiveMaterial =
      slateMaterial ||
      assignment.template_materials?.[0] ||
      ({
        id: 'blank',
        title: 'Blank Canvas',
        url: '',
        type: 'blank',
        allow_copy: false,
        allow_whiteboard_annotation: true,
        doctored_url: '',
      } as unknown as TemplateMaterial)

    return (
      <StudentAssignmentSlate
        assignment={assignment}
        templateMaterial={effectiveMaterial.url ? effectiveMaterial : undefined}
        existingDoc={currentSubmission?.quiz_answers?._board_doc || currentSubmission?.response}
        existingSubmission={currentSubmission}
        onClose={onClose}
        onSubmitted={(newSub) => {
          setCurrentSubmission(newSub)
          onSubmitSuccess?.(newSub)
          onClose()
        }}
      />
    )
  }

  const handleSaveDraftLink = async () => {
    if (!draftLink.trim()) return
    setDraftSaving(true)
    try {
      await fetch(`/api/assignments/${assignment.id}/submissions/draft`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentWorkLink: draftLink.trim() }),
      })
      setDraftSaved(true)
    } catch {
      // silent
    } finally {
      setDraftSaving(false)
    }
  }

  const handleUploadFile = async (file: File, typeLabel: string) => {
    setFileUploading(true)
    setSubmitError(null)
    try {
      const form = new FormData()
      form.set('file', file)
      form.set('assignment_id', assignment.id)
      const res = await fetch('/api/learning-files', { method: 'POST', body: form })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'The file could not be uploaded.')
      const fileId = typeof data.file?.id === 'string' ? data.file.id : ''
      if (!fileId) throw new Error('The uploaded file could not be attached.')
      const url = `/api/learning-files/${fileId}?preview=1`
      const newAttachment = {
        name: file.name || typeLabel,
        url,
        type: file.type || 'application/octet-stream',
        size: file.size,
      }
      setAttachedFiles((prev) => [...prev, newAttachment])
      return url
    } catch (err) {
      console.error('Upload error:', err)
      setSubmitError(err instanceof Error ? err.message : 'The file could not be uploaded.')
      return null
    } finally {
      setFileUploading(false)
    }
  }

  const handleAttachDrawing = async (file: File) => {
    await handleUploadFile(file, 'Drawing / Sketch')
  }

  const handleAttachVoice = async (file: File) => {
    await handleUploadFile(file, 'Voice Memo')
  }

  const handleAttachPhoto = async (file: File) => {
    const url = await handleUploadFile(file, 'Photo Evidence')
    if (url) setPhotoUrl(url)
  }

  const removeAttachment = (idx: number) => {
    setAttachedFiles((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setSubmitError(null)

    const auditChecklist: AuditChecklist = {
      location_name: locationName.trim(),
      city_country: cityCountry.trim(),
      wheelchair_access: Boolean(wheelchairAccess),
      tactile_paving: Boolean(tactilePaving),
      sensory_friendly: Boolean(sensoryFriendly),
      multilingual_signs: Boolean(multilingualSigns),
      free_public_access: Boolean(freePublicAccess),
    }

    const allAttachments = [...attachedFiles]
    if (photoUrl.trim() && !allAttachments.some((a) => a.url === photoUrl.trim())) {
      allAttachments.push({
        name: 'Community Site Photo',
        url: photoUrl.trim(),
        type: 'image/jpeg',
      })
    }
    if (videoUrl.trim() && !allAttachments.some((a) => a.url === videoUrl.trim())) {
      allAttachments.push({
        name: 'Accessibility Walkthrough Video',
        url: videoUrl.trim(),
        type: 'video',
      })
    }
    if (customLink.trim() && !allAttachments.some((a) => a.url === customLink.trim())) {
      const link = customLink.trim().startsWith('http') ? customLink.trim() : `https://${customLink.trim()}`
      allAttachments.push({
        name: 'Resource Link',
        url: link,
        type: 'link',
      })
    }

    const inferredType = videoUrl
      ? 'recorded_video'
      : photoUrl
        ? 'photo_evidence'
        : attachedFiles.some((a) => a.type?.startsWith('audio/') || a.name.includes('Voice'))
          ? 'voice_memo'
          : attachedFiles.some((a) => a.name.includes('Drawing') || a.name.includes('Sketch'))
            ? 'whiteboard_drawing'
            : 'text'

    const payload = {
      submission_type: inferredType,
      content: reflectionText.trim(),
      attachments: allAttachments,
      video_url: videoUrl.trim() || undefined,
      audit_checklist: locationName.trim() && cityCountry.trim() ? auditChecklist : undefined,
      studentId: studentId,
    }

    try {
      const res = await fetch(`/api/assignments/${assignment.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit work.')
      }

      setSubmitSuccess(true)
      onSubmitSuccess?.(data.submission)
      setTimeout(() => {
        onClose()
      }, 1200)
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Submission failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="relative flex max-h-[92vh] w-full max-w-2xl flex-col rounded-[14px] border border-slate-200 bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                {assignment.className || 'Student Assignment'}
              </span>
              {assignment.allow_peer_showcase && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  <Eye className="h-3 w-3" /> Peer Showcase Enabled
                </span>
              )}
            </div>
            <h2 className="text-base font-bold text-slate-900">{assignment.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body or Graded Review View */}
        {currentSubmission?.status === 'reviewed' ? (
          <div className="flex-1 space-y-5 overflow-y-auto p-6">
            <AssignmentReview
              submission={currentSubmission}
              assignmentTitle={assignment.title}
              points={(assignment as any).points}
            />
            <div className="flex items-center justify-end border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-[11px] bg-[var(--navy)] px-6 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--navy-hover)]"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-6">
            {currentSubmission?.status === 'revision_requested' && (
              <AssignmentRevisionNotice submission={currentSubmission} />
            )}
            {submitSuccess && (
              <div className="flex items-center gap-2 rounded-[11px] border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Work submitted successfully! Your submission has been sent to your guide.
              </div>
            )}

          {submitError && (
            <div className="rounded-[11px] border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
              {submitError}
            </div>
          )}

          {/* Peer Showcase Banner */}
          {assignment.allow_peer_showcase && (
            <div className="flex items-center justify-between rounded-[11px] border border-emerald-100 bg-emerald-50/50 p-3">
              <div className="flex items-center gap-2 text-xs text-emerald-900">
                <Globe className="h-4 w-4 text-emerald-600" />
                <span>
                  This assignment is published to the <strong>Global Peer Showcase</strong>. Your classmates can see your work and photos after submitting!
                </span>
              </div>
              {onOpenShowcase && (
                <button
                  type="button"
                  onClick={onOpenShowcase}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-bold text-emerald-800 shadow-2xs hover:bg-emerald-50"
                >
                  <Eye className="h-3 w-3" /> View Gallery
                </button>
              )}
            </div>
          )}

          {/* Instructions */}
          {assignment.instructions && (
            <div className="rounded-[11px] border border-slate-100 bg-slate-50 p-3.5">
              <div className="text-[11px] font-bold text-slate-500 uppercase">Instructions</div>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">
                {assignment.instructions}
              </p>
            </div>
          )}

          {/* Real-Time Collab Blank Canvas Hero Card (When No Template Materials) */}
          {(assignment.submission_types?.includes('real_time_collab') ||
            (assignment as any).type === 'real_time_collab') &&
            (!assignment.template_materials || assignment.template_materials.length === 0) && (
              <div className="rounded-[13px] border border-blue-100 bg-gradient-to-br from-blue-50 to-slate-50 p-4">
                <div className="flex items-center gap-2 mb-3">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white shadow-xs text-xs font-bold border border-slate-200 text-indigo-600">
                    ⚡
                  </span>
                  <span className="text-sm font-bold text-slate-900">Interactive Slate Canvas</span>
                  <span className="ml-auto rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">Live Collab</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSlateMaterial({
                      id: 'blank',
                      title: 'Blank Canvas',
                      type: 'generic',
                      url: '',
                      doctored_url: '',
                      allow_copy: false,
                      allow_whiteboard_annotation: true,
                    })
                    setSlateOpen(true)
                  }}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[11px] border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-100 shadow-2xs transition"
                >
                  <PenLine className="h-4 w-4 shrink-0 text-emerald-700" />
                  <div className="text-left">
                    <div>
                      {currentSubmission?.quiz_answers?._board_doc || currentSubmission?.response || currentSubmission
                        ? '✏️ Resume My Slate'
                        : '🎨 Start Working on My Slate'}
                    </div>
                    <div className="text-[10px] font-normal opacity-70">Draw &amp; annotate directly on your live canvas</div>
                  </div>
                </button>
              </div>
            )}

          {/* Template Materials Hero Cards */}
          {assignment.template_materials && assignment.template_materials.length > 0 && (
            <div className="space-y-3">
              {assignment.template_materials.map((mat) => {
                const badge = getTemplateBadgeInfo(mat.type)
                return (
                  <div key={mat.id} className="rounded-[12px] border border-blue-100 bg-gradient-to-br from-blue-50 to-slate-50 p-4">
                    <div className="flex items-center gap-2 mb-3">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white shadow-xs text-xs font-bold border border-slate-200" style={{ color: badge.color }}>
                        {badge.label.slice(0, 2)}
                      </span>
                      <span className="text-sm font-bold text-slate-900">{mat.title}</span>
                      <span className="ml-auto rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600">{badge.label}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {mat.allow_copy && (
                        <a
                          href={mat.doctored_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[11px] bg-[var(--navy)] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[var(--navy-hover)]"
                        >
                          <CopyIcon className="h-4 w-4 shrink-0" />
                          <div className="text-left">
                            <div>{mat.type === 'pdf' || mat.type === 'image' || mat.type === 'generic' ? 'Open / Download File' : 'Open My Copy'}</div>
                            <div className="text-[10px] font-normal opacity-80">{mat.type === 'pdf' || mat.type === 'image' || mat.type === 'generic' ? 'View or download worksheet' : 'Creates your personal copy'}</div>
                          </div>
                        </a>
                      )}
                      {(mat.allow_whiteboard_annotation ||
                        mat.type === 'pdf' ||
                        mat.type === 'image' ||
                        assignment.submission_types?.includes('whiteboard_drawing')) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSlateMaterial(mat)
                            setSlateOpen(true)
                          }}
                          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[11px] border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-100 shadow-2xs"
                        >
                          <PenLine className="h-4 w-4 shrink-0" />
                          <div className="text-left">
                            <div>
                              {currentSubmission?.quiz_answers?._board_doc || currentSubmission?.response || currentSubmission
                                ? '✏️ Resume My Slate'
                                : '🎨 Start Working on My Slate'}
                            </div>
                            <div className="text-[10px] font-normal opacity-70">Draw &amp; annotate directly in-app</div>
                          </div>
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* My Saved Work */}
          <div className="rounded-[12px] border border-amber-100 bg-amber-50/60 p-4">
            <div className="flex items-center gap-2 mb-2.5">
              <Bookmark className="h-4 w-4 text-amber-600" />
              <span className="text-sm font-bold text-slate-900">My Saved Work</span>
            </div>
            {draftLink ? (
              <div className="flex items-center gap-2">
                <a
                  href={draftLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex flex-1 items-center gap-1.5 rounded-[9px] border border-amber-200 bg-white px-3 py-2 text-xs font-medium text-amber-900 hover:bg-amber-50"
                >
                  <FileText className="h-3.5 w-3.5 text-amber-500" />
                  <span className="truncate">{draftLink}</span>
                  <ExternalLink className="ml-auto h-3 w-3 shrink-0 text-slate-400" />
                </a>
                <button
                  type="button"
                  onClick={() => { setDraftLink(''); setDraftSaved(false) }}
                  className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="url"
                  placeholder="Paste your Google Doc / Slide link to save it here…"
                  value={draftLink}
                  onChange={(e) => { setDraftLink(e.target.value); setDraftSaved(false) }}
                  onBlur={(e) => {
                    const v = e.target.value.trim()
                    if (v && !/^https?:\/\//i.test(v)) { setDraftLink(`https://${v}`); setDraftSaved(false) }
                  }}
                  className="min-h-11 flex-1 rounded-[9px] border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={handleSaveDraftLink}
                  disabled={!draftLink.trim() || draftSaving}
                  className="min-h-11 inline-flex items-center gap-1.5 rounded-[9px] bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                >
                  {draftSaving ? 'Saving…' : draftSaved ? 'Saved!' : 'Save Link'}
                </button>
              </div>
            )}
            <p className="mt-1.5 text-[11px] text-slate-500">
              Your link is bookmarked here — find it again any time without searching Google Drive.
            </p>
          </div>

          {/* ----------------------------------------------------------------- */}
          {/* Unified Student Submission UI: How do you want to answer? */}
          {/* ----------------------------------------------------------------- */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold tracking-wider text-slate-700 uppercase">
                How do you want to answer?
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setResponseTab('type')}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-[11px] border px-4 py-2 text-xs font-semibold transition-all ${
                    responseTab === 'type'
                      ? 'border-[var(--navy)] bg-slate-50 font-bold text-slate-900 shadow-2xs'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <span className="font-serif font-bold text-sm">T</span>
                  <span>Type</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setResponseTab('draw')}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-[11px] border px-4 py-2 text-xs font-semibold transition-all ${
                    responseTab === 'draw'
                      ? 'border-[var(--navy)] bg-slate-50 font-bold text-slate-900 shadow-2xs'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <PenTool className="h-3.5 w-3.5" />
                  <span>Draw</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setResponseTab('voice')}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-[11px] border px-4 py-2 text-xs font-semibold transition-all ${
                    responseTab === 'voice'
                      ? 'border-[var(--navy)] bg-slate-50 font-bold text-slate-900 shadow-2xs'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <Mic className="h-3.5 w-3.5" />
                  <span>Record voice</span>
                </button>
              </div>
            </div>

            {/* Hand-In Response Work Area */}
            <div className="rounded-[12px] border border-slate-200 bg-white p-4">
              {responseTab === 'type' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-700">
                      Written Response / Journal Reflection
                    </label>
                    <div className="text-[11px] font-medium text-slate-400">
                      <span>{reflectionText.trim() ? reflectionText.trim().split(/\s+/).length : 0} words</span>
                      <span className="mx-1">•</span>
                      <span>{reflectionText.length} characters</span>
                    </div>
                  </div>
                  <textarea
                    rows={5}
                    placeholder="Write your response, findings, or reflection here..."
                    value={reflectionText}
                    onChange={(e) => setReflectionText(e.target.value)}
                    className="w-full rounded-[10px] border border-slate-200 p-3 text-xs leading-relaxed text-slate-900 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                  />
                </div>
              )}

              {responseTab === 'draw' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-700">
                      Sketch, diagram, or write your math model
                    </label>
                    <span className="text-[11px] text-slate-500">Draw below and click Attach to work</span>
                  </div>
                  <StudentCanvas onAttach={handleAttachDrawing} disabled={submitting} />
                </div>
              )}

              {responseTab === 'voice' && (
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-slate-700">
                    Spoken Reflection / Voice Memo
                  </label>
                  <VoiceRecorder onAttach={handleAttachVoice} disabled={submitting} />
                </div>
              )}
            </div>

            {/* Photo of Physical Work Section */}
            <div className="space-y-3 rounded-[12px] border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-[var(--navy)]" />
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Photo of physical work
                </h4>
              </div>
              <CameraSnapshot
                onUsePhoto={handleAttachPhoto}
                onBusyChange={setPhotoUploading}
                disabled={submitting}
              />
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[11px] border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50">
                  <Upload className="h-4 w-4 text-slate-500" />
                  <span>{fileUploading ? 'Uploading photo…' : 'Or upload image from computer'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/heic,image/*"
                    className="hidden"
                    disabled={fileUploading || photoUploading}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) handleAttachPhoto(file)
                    }}
                  />
                </label>
              </div>
            </div>

            {/* Resources and Files Section */}
            <div className="space-y-3 rounded-[12px] border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2">
                <Folder className="h-4 w-4 text-[var(--navy)]" />
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Resources and files
                </h4>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Add Web Link / Video Link
                  </label>
                  <div className="mt-1 flex items-center gap-1.5">
                    <input
                      type="text"
                      inputMode="url"
                      placeholder="https://... (Google Doc, Loom, YouTube)"
                      value={customLink}
                      onChange={(e) => setCustomLink(e.target.value)}
                      className="w-full rounded-[9px] border border-slate-200 px-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Upload Document or File
                  </label>
                  <label className="mt-1 flex min-h-9 cursor-pointer items-center justify-center gap-2 rounded-[9px] border border-dashed border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
                    <Upload className="h-3.5 w-3.5 text-slate-500" />
                    <span>{fileUploading ? 'Uploading…' : 'Attach PDF, Doc or Video'}</span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.txt,video/*,image/*"
                      className="hidden"
                      disabled={fileUploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) handleUploadFile(file, file.name)
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Attached files summary */}
              {attachedFiles.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Attached Items ({attachedFiles.length}):</div>
                  <div className="space-y-1">
                    {attachedFiles.map((file, fIdx) => (
                      <div key={fIdx} className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800">
                        <span className="truncate font-medium">{file.name}</span>
                        <button
                          type="button"
                          onClick={() => removeAttachment(fIdx)}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ----------------------------------------------------------------- */}
          {/* Interactive Community Accessibility Audit Template */}
          {/* ----------------------------------------------------------------- */}
          <div className="rounded-[12px] border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
              <Building className="h-4 w-4 text-[var(--navy)]" />
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Community Accessibility Audit Checklist
              </h3>
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Location / Public Facility Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Tokyo Metropolitan Central Library"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  className="mt-1 w-full rounded-[9px] border border-slate-200 px-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  City & Country
                </label>
                <input
                  type="text"
                  placeholder="e.g. Tokyo, Japan or Toronto, Canada"
                  value={cityCountry}
                  onChange={(e) => setCityCountry(e.target.value)}
                  className="mt-1 w-full rounded-[9px] border border-slate-200 px-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                />
              </div>
            </div>

            {/* Accessibility Checkboxes */}
            <div className="mt-4 space-y-2">
              <div className="text-[11px] font-bold text-slate-500 uppercase">
                Observed Accessibility Features:
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex items-center gap-2 rounded-[9px] border border-slate-200 p-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wheelchairAccess}
                    onChange={(e) => setWheelchairAccess(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[var(--navy)] focus:ring-[var(--navy)]"
                  />
                  <span>Wheelchair Accessible Ramp / Entrance</span>
                </label>

                <label className="flex items-center gap-2 rounded-[9px] border border-slate-200 p-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tactilePaving}
                    onChange={(e) => setTactilePaving(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[var(--navy)] focus:ring-[var(--navy)]"
                  />
                  <span>Tactile Ground Surface Paving</span>
                </label>

                <label className="flex items-center gap-2 rounded-[9px] border border-slate-200 p-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sensoryFriendly}
                    onChange={(e) => setSensoryFriendly(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[var(--navy)] focus:ring-[var(--navy)]"
                  />
                  <span>Sensory-Friendly / Low-Stimulus Area</span>
                </label>

                <label className="flex items-center gap-2 rounded-[9px] border border-slate-200 p-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={multilingualSigns}
                    onChange={(e) => setMultilingualSigns(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[var(--navy)] focus:ring-[var(--navy)]"
                  />
                  <span>Multilingual Signs / Wayfinding</span>
                </label>

                <label className="flex items-center gap-2 rounded-[9px] border border-slate-200 p-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={freePublicAccess}
                    onChange={(e) => setFreePublicAccess(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[var(--navy)] focus:ring-[var(--navy)]"
                  />
                  <span>Free Public Access without Gating</span>
                </label>
              </div>
            </div>
          </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="rounded-[11px] border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || photoUploading || fileUploading}
                className="rounded-[11px] bg-[var(--navy)] px-6 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--navy-hover)] disabled:opacity-50"
              >
                {submitting ? 'Submitting Work...' : currentSubmission?.status === 'revision_requested' ? 'Resubmit Revised Work' : 'Submit Work'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 1-Click Interactive Student Assignment Slate Modal */}
      {slateOpen && slateMaterial && (
        <StudentAssignmentSlate
          assignment={assignment}
          templateMaterial={slateMaterial}
          existingDoc={currentSubmission?.quiz_answers?._board_doc || currentSubmission?.response}
          existingSubmission={currentSubmission}
          onClose={() => {
            setSlateOpen(false)
            setSlateMaterial(null)
          }}
          onSubmitted={(newSub) => {
            setSlateOpen(false)
            setSlateMaterial(null)
            setCurrentSubmission(newSub)
            setSubmitSuccess(true)
            onSubmitSuccess?.(newSub)
          }}
        />
      )}
    </div>
  )
}
