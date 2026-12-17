'use client'

import React, { useState } from 'react'
import {
  X,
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
  Palette,
  PenLine,
  Mic,
  PenTool,
  Upload,
  Trash2,
  HelpCircle,
} from 'lucide-react'
import type { AuditChecklist } from '@/types/assignments'
import { getTemplateBadgeInfo, isConvertibleToSlate, type TemplateMaterial } from '@/lib/template-doctor'
import StudentAssignmentSlate from '@/components/student/StudentAssignmentSlate'
import { AssignmentReview, AssignmentRevisionNotice } from '@/components/students/AssignmentReview'
import VoiceRecorder from '@/components/student/VoiceRecorder'
import CameraSnapshot from '@/components/student/CameraSnapshot'
import VideoCameraRecorder from '@/components/student/VideoCameraRecorder'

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
    quiz_questions?: Array<{
      id?: string
      question?: string
      prompt?: string
      options?: string[]
      choices?: string[]
    }>
    type?: string
  }
  studentId?: string
  studentName?: string
  existingSubmission?: any
  isOpen: boolean
  onClose: () => void
  onSubmitSuccess?: (submission: unknown) => void
  onOpenShowcase?: () => void
}

export type SubmissionTab = 'type' | 'slate' | 'file' | 'link' | 'voice' | 'video' | 'quiz'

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
  // Consolidated Response Mode Tab
  const [responseTab, setResponseTab] = useState<SubmissionTab | null>('type')

  const cancelSubmissionMethod = () => {
    if (responseTab === 'type') {
      setReflectionText('')
    }
    setResponseTab(null)
  }

  // Selected background for Slate inside "Open My Slate"
  const [selectedBackgroundId, setSelectedBackgroundId] = useState<string>('blank')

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
  const [linkInputUrl, setLinkInputUrl] = useState('')
  const [linkInputTitle, setLinkInputTitle] = useState('')
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({})
  const [attachedFiles, setAttachedFiles] = useState<
    Array<{ name: string; url: string; type?: string; size?: number }>
  >([])

  const [submitting, setSubmitting] = useState(false)
  const [photoUploading, setPhotoUploading] = useState(false)
  const [fileUploading, setFileUploading] = useState(false)
  const [videoUploading, setVideoUploading] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitSuccess, setSubmitSuccess] = useState(false)
  const [draftLink, setDraftLink] = useState('')
  const [draftSaving, setDraftSaving] = useState(false)
  const [draftSaved, setDraftSaved] = useState(false)
  const [slateOpen, setSlateOpen] = useState(false)
  const [slateMaterial, setSlateMaterial] = useState<TemplateMaterial | null>(null)
  const [currentSubmission, setCurrentSubmission] = useState<any>(existingSubmission || null)
  const [submissionLookup, setSubmissionLookup] = useState<{ key: string; failed: boolean } | null>(null)
  const [lookupAttempt, setLookupAttempt] = useState(0)
  const submissionKey = `${assignment.id}:${studentId ?? ''}`

  React.useEffect(() => {
    if (existingSubmission) {
      setCurrentSubmission(existingSubmission)
      if (existingSubmission.quiz_answers?._work_link) {
        setDraftLink(existingSubmission.quiz_answers._work_link)
      }
      if (existingSubmission.response) {
        setReflectionText(existingSubmission.response)
      }
      if (existingSubmission.quiz_answers) {
        setQuizAnswers(
          Object.fromEntries(
            Object.entries(existingSubmission.quiz_answers).filter(([k]) => !k.startsWith('_')),
          ) as Record<string, string>,
        )
      }
      return
    }
    if (isOpen && assignment.id) {
      const controller = new AbortController()
      fetch(`/api/assignments/${assignment.id}/submit${studentId ? `?studentId=${studentId}` : ''}`, { signal: controller.signal })
        .then((res) => {
          if (!res.ok) throw new Error('Submission could not be loaded.')
          return res.json()
        })
        .then((data) => {
          if (controller.signal.aborted) return
          setCurrentSubmission(data?.submission ?? null)
          setSubmissionLookup({ key: submissionKey, failed: false })
          if (data?.submission) {
            if (data.submission.quiz_answers?._work_link) {
              setDraftLink(data.submission.quiz_answers._work_link)
            }
            if (data.submission.response) {
              setReflectionText(data.submission.response)
            }
            if (data.submission.quiz_answers) {
              setQuizAnswers(
                Object.fromEntries(
                  Object.entries(data.submission.quiz_answers).filter(([k]) => !k.startsWith('_')),
                ) as Record<string, string>,
              )
            }
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setSubmissionLookup({ key: submissionKey, failed: true })
        })
      return () => controller.abort()
    }
  }, [isOpen, assignment.id, studentId, existingSubmission, submissionKey, lookupAttempt])

  if (!isOpen) return null

  const isRealTimeCollab =
    assignment.submission_types?.includes('real_time_collab') ||
    (assignment as any).type === 'real_time_collab'

  const lookupFailed = submissionLookup?.key === submissionKey && submissionLookup.failed
  const submissionReady = existingSubmission || (submissionLookup?.key === submissionKey && !lookupFailed)
  if ((isRealTimeCollab || slateOpen) && !submissionReady) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-4">
        <div className="max-w-sm space-y-3 rounded-[13px] border border-slate-200 bg-white p-5 shadow-lg">
          <p role="status" className="text-sm text-slate-700">
            {lookupFailed ? 'Your saved work couldn’t be loaded.' : 'Loading your saved work…'}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                if (isRealTimeCollab) onClose()
                else setSlateOpen(false)
              }}
              className="rounded-[9px] border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            {lookupFailed && (
              <button
                type="button"
                onClick={() => {
                  setSubmissionLookup(null)
                  setLookupAttempt((attempt) => attempt + 1)
                }}
                className="rounded-[9px] bg-[var(--navy)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--navy-hover)]"
              >
                Try again
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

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
        templateMaterials={assignment.template_materials}
        existingDoc={currentSubmission?.quiz_answers?._board_doc || currentSubmission?.response}
        existingSubmission={currentSubmission}
        onClose={onClose}
        onDraftSaved={setCurrentSubmission}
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

  const handleAttachVoice = async (file: File) => {
    await handleUploadFile(file, 'Voice Memo')
  }

  const handleAttachPhoto = async (file: File) => {
    const url = await handleUploadFile(file, 'Photo Evidence')
    if (url) setPhotoUrl(url)
  }

  const handleAttachVideo = async (file: File) => {
    const url = await handleUploadFile(file, 'Video Recording')
    if (url) setVideoUrl(url)
  }

  const handleAddLink = () => {
    const trimmed = linkInputUrl.trim()
    if (!trimmed) return
    const fullUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    const name = linkInputTitle.trim() || fullUrl
    setAttachedFiles((prev) => [...prev, { name, url: fullUrl, type: 'link' }])
    setLinkInputUrl('')
    setLinkInputTitle('')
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
    if (linkInputUrl.trim() && !allAttachments.some((a) => a.url.includes(linkInputUrl.trim()))) {
      const link = linkInputUrl.trim().startsWith('http') ? linkInputUrl.trim() : `https://${linkInputUrl.trim()}`
      allAttachments.push({
        name: linkInputTitle.trim() || link,
        url: link,
        type: 'link',
      })
    }

    const inferredType =
      videoUrl || allAttachments.some((a) => a.type?.startsWith('video/') || a.name.includes('Video'))
        ? 'recorded_video'
        : photoUrl || allAttachments.some((a) => a.type?.startsWith('image/') || a.name.includes('Photo'))
          ? 'photo_evidence'
          : allAttachments.some((a) => a.type?.startsWith('audio/') || a.name.includes('Voice'))
            ? 'voice_memo'
            : allAttachments.some((a) => a.name.includes('Drawing') || a.name.includes('Sketch')) ||
                currentSubmission?.quiz_answers?._board_doc
              ? 'whiteboard_drawing'
              : allAttachments.some(
                    (a) =>
                      a.type?.includes('pdf') ||
                      a.type?.includes('document') ||
                      a.type?.includes('word'),
                  )
                ? 'document_pdf'
                : allAttachments.some((a) => a.type === 'link')
                  ? 'project_link'
                  : 'text'

    const payload = {
      submission_type: inferredType,
      content: reflectionText.trim(),
      attachments: allAttachments,
      video_url: videoUrl.trim() || undefined,
      audit_checklist: locationName.trim() && cityCountry.trim() ? auditChecklist : undefined,
      quiz_answers: Object.keys(quizAnswers).length > 0 ? quizAnswers : undefined,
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

  // Quiz condition check
  const hasQuiz = Boolean(
    (assignment.quiz_questions && assignment.quiz_questions.length > 0) ||
      (assignment as any).type === 'quiz' ||
      assignment.submission_types?.includes('live_quiz'),
  )

  // Consolidated submission option tabs
  const allowedTypes = Array.isArray(assignment.submission_types) && assignment.submission_types.length > 0 ? (assignment.submission_types as string[]) : ['text_journal', 'document_pdf'];
  const isVideoAllowed = allowedTypes.includes('recorded_video') || allowedTypes.includes('video');
  const isFileAllowed = allowedTypes.includes('document_pdf') || allowedTypes.includes('file') || allowedTypes.includes('document') || allowedTypes.includes('pdf');
  const isPhotoAllowed = allowedTypes.includes('photo_evidence') || allowedTypes.includes('photo') || allowedTypes.includes('image');
  const isLinkAllowed = allowedTypes.includes('project_link') || allowedTypes.includes('link') || allowedTypes.includes('url');
  const isVoiceAllowed = allowedTypes.includes('voice_memo') || allowedTypes.includes('voice') || allowedTypes.includes('audio');
  const isSlateAllowed = allowedTypes.includes('whiteboard_drawing') || allowedTypes.includes('draw') || allowedTypes.includes('real_time_collab');

  const submissionTabs: Array<{ id: SubmissionTab; label: string; icon: React.ReactNode }> = [
    { id: 'type', label: 'Type', icon: <PenLine className="h-4 w-4" /> },
    ...(isSlateAllowed ? [{ id: 'slate' as const, label: 'Open My Slate', icon: <PenTool className="h-4 w-4" /> }] : []),
    ...(isFileAllowed || isPhotoAllowed ? [{ id: 'file' as const, label: 'Upload File', icon: <Upload className="h-4 w-4" /> }] : []),
    ...(isLinkAllowed ? [{ id: 'link' as const, label: 'Add Link', icon: <Globe className="h-4 w-4" /> }] : []),
    ...(isVoiceAllowed ? [{ id: 'voice' as const, label: 'Record Voice', icon: <Mic className="h-4 w-4" /> }] : []),
    ...(isVideoAllowed ? [{ id: 'video' as const, label: 'Record Video', icon: <Video className="h-4 w-4" /> }] : []),
    ...(hasQuiz ? [{ id: 'quiz' as const, label: 'Quiz', icon: <HelpCircle className="h-4 w-4" /> }] : []),
  ]

  // Slate canvas background choices
  const availableBackgrounds = [
    { id: 'blank', title: 'Blank Canvas', url: '' },
    ...((assignment.template_materials || [])
      .filter((m) => m && m.url)
      .map((m) => ({ id: m.id, title: m.title, url: m.url }))),
  ]

  // Calculation of total added items for Added Submissions section
  const hasTextResponse = reflectionText.trim().length > 0
  const hasSlateDraft = Boolean(
    currentSubmission?.quiz_answers?._board_doc &&
      !attachedFiles.some((f) => f.name.includes('Drawing') || f.name.includes('Sketch')),
  )
  const hasStandalonePhoto = Boolean(
    photoUrl.trim() && !attachedFiles.some((f) => f.url === photoUrl.trim()),
  )
  const hasStandaloneVideo = Boolean(
    videoUrl.trim() && !attachedFiles.some((f) => f.url === videoUrl.trim()),
  )

  const totalAddedCount =
    (hasTextResponse ? 1 : 0) +
    (hasSlateDraft ? 1 : 0) +
    attachedFiles.length +
    (hasStandalonePhoto ? 1 : 0) +
    (hasStandaloneVideo ? 1 : 0)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-xs">
      <div className="relative flex max-h-[calc(100dvh-1rem)] sm:max-h-[92vh] w-full max-w-2xl flex-col rounded-[14px] border border-slate-200 bg-white shadow-2xl overflow-hidden">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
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
            aria-label="Close assignment drawer"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 active:bg-slate-200 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body or Graded Review View */}
        {currentSubmission?.status === 'reviewed' ? (
          <div className="flex-1 space-y-5 overflow-y-auto overflow-x-hidden p-4 sm:p-6">
            <AssignmentReview
              submission={currentSubmission}
              assignmentTitle={assignment.title}
              points={(assignment as any).points}
            />
            <div className="sticky bottom-0 z-10 -mx-4 -mb-4 sm:-mx-6 sm:-mb-6 mt-6 flex items-center justify-end border-t border-slate-200 bg-white/95 px-4 py-3 sm:px-6 sm:py-3.5 backdrop-blur-xs">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center rounded-[11px] bg-[var(--navy)] px-6 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[var(--navy-hover)]"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto overflow-x-hidden p-4 sm:p-6">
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

            {/* Template Materials Cards (Download/View only - Slate Launch moved to consolidated options) */}
            {assignment.template_materials && assignment.template_materials.length > 0 && (
              <div className="space-y-3">
                {assignment.template_materials.map((mat) => {
                  const badge = getTemplateBadgeInfo(mat.type)
                  return (
                    <div
                      key={mat.id}
                      className="rounded-[12px] border border-blue-100 bg-gradient-to-br from-blue-50 to-slate-50 p-4"
                    >
                      <div className="flex items-center gap-2 mb-3">
                        <span
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white shadow-xs text-xs font-bold border border-slate-200"
                          style={{ color: badge.color }}
                        >
                          {badge.label.slice(0, 2)}
                        </span>
                        <span className="text-sm font-bold text-slate-900">{mat.title}</span>
                        <span className="ml-auto rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {badge.label}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {isConvertibleToSlate(mat.url, mat.title) && (
                          <button
                            type="button"
                            onClick={() => {
                              setSlateMaterial(mat)
                              setSlateOpen(true)
                            }}
                            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[11px] bg-[var(--navy)] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[var(--navy-hover)]"
                          >
                            <PenTool className="h-4 w-4 shrink-0" />
                            <div className="text-left">
                              <div>Open in Slate (Annotate &amp; Solve)</div>
                              <div className="text-[10px] font-normal opacity-80">
                                Converts slides &amp; pages into interactive canvas
                              </div>
                            </div>
                          </button>
                        )}
                        {(mat.allow_copy || mat.url || mat.doctored_url) && (
                          <a
                            href={mat.doctored_url || mat.url}
                            target="_blank"
                            rel="noreferrer"
                            className={`inline-flex min-h-11 ${
                              isConvertibleToSlate(mat.url, mat.title) ? 'w-auto px-3.5' : 'flex-1 px-4'
                            } items-center justify-center gap-2 rounded-[11px] ${
                              isConvertibleToSlate(mat.url, mat.title)
                                ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                : 'bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]'
                            } py-2.5 text-sm font-semibold shadow-xs`}
                          >
                            <CopyIcon className="h-4 w-4 shrink-0" />
                            <div className="text-left">
                              <div>
                                {mat.type === 'pdf' || mat.type === 'image' || mat.type === 'generic'
                                  ? 'Open / Download File'
                                  : isConvertibleToSlate(mat.url, mat.title)
                                    ? 'Open in Google Drive'
                                    : 'Open My Copy'}
                              </div>
                              <div className="text-[10px] font-normal opacity-80">
                                {mat.type === 'pdf' || mat.type === 'image' || mat.type === 'generic'
                                  ? 'View or download worksheet'
                                  : isConvertibleToSlate(mat.url, mat.title)
                                    ? 'Optional external copy'
                                    : 'Creates your personal copy'}
                              </div>
                            </div>
                          </a>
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
                    onClick={() => {
                      setDraftLink('')
                      setDraftSaved(false)
                    }}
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
                    onChange={(e) => {
                      setDraftLink(e.target.value)
                      setDraftSaved(false)
                    }}
                    onBlur={(e) => {
                      const v = e.target.value.trim()
                      if (v && !/^https?:\/\//i.test(v)) {
                        setDraftLink(`https://${v}`)
                        setDraftSaved(false)
                      }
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
            {/* Consolidated Submission Section: How do you want to answer? */}
            {/* ----------------------------------------------------------------- */}
            <div className="space-y-4" data-testid="consolidated-submission-section">
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold tracking-wider text-slate-700 uppercase">
                    How do you want to answer?
                  </label>
                  {responseTab && (
                    <button
                      type="button"
                      onClick={cancelSubmissionMethod}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-50 hover:text-slate-700 transition-colors"
                      aria-label="Remove or deselect submission method"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Remove / Deselect</span>
                    </button>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {submissionTabs.map((tab) => {
                    const isActive = responseTab === tab.id
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        disabled={submitting}
                        onClick={() => setResponseTab(isActive ? null : tab.id)}
                        className={`inline-flex min-h-11 items-center gap-2 rounded-[11px] border px-4 py-2 text-xs font-semibold transition-all ${
                          isActive
                            ? 'border-[var(--navy)] bg-slate-50 font-bold text-slate-900 shadow-2xs'
                            : 'border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {tab.icon}
                        <span>{tab.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Dynamic Underlying Work Area */}
              <div className="rounded-[12px] border border-slate-200 bg-white p-4">
                {responseTab === null && (
                  <div className="py-2 text-xs text-slate-500">
                    <span>No response method selected. You can submit only your attached photo/files below, or select a method above.</span>
                  </div>
                )}
                {/* 1. Type */}
                {responseTab === 'type' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-700">
                        Written Response / Journal Reflection
                      </label>
                      <div className="text-[11px] font-medium text-slate-400">
                        <span>
                          {reflectionText.trim() ? reflectionText.trim().split(/\s+/).length : 0} words
                        </span>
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

                {/* 2. Open My Slate */}
                {responseTab === 'slate' && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Choose Canvas Background or Worksheet:
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {availableBackgrounds.map((bg) => (
                          <button
                            key={bg.id}
                            type="button"
                            onClick={() => setSelectedBackgroundId(bg.id)}
                            className={`inline-flex min-h-11 items-center gap-1.5 rounded-[11px] border px-3.5 py-2 text-xs font-medium transition ${
                              selectedBackgroundId === bg.id
                                ? 'border-[var(--navy)] bg-[var(--navy)] text-white shadow-2xs font-semibold'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {bg.id === 'blank' ? <><Palette className="h-3.5 w-3.5" /> Blank Slate</> : <><FileText className="h-3.5 w-3.5" /> {bg.title}</>}
                          </button>
                        ))}
                      </div>
                    </div>

                    {currentSubmission?.quiz_answers?._board_doc && (
                      <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>You have saved interactive slate draft in cloud.</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const chosen =
                          selectedBackgroundId === 'blank'
                            ? ({
                                id: 'blank',
                                title: 'Blank Canvas',
                                type: 'generic',
                                url: '',
                                doctored_url: '',
                                allow_copy: false,
                                allow_whiteboard_annotation: true,
                              } as TemplateMaterial)
                            : assignment.template_materials?.find((m) => m.id === selectedBackgroundId) ||
                              ({
                                id: 'blank',
                                title: 'Blank Canvas',
                                type: 'generic',
                                url: '',
                                doctored_url: '',
                                allow_copy: false,
                                allow_whiteboard_annotation: true,
                              } as TemplateMaterial)

                        setSlateMaterial(chosen)
                        setSlateOpen(true)
                      }}
                      className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[var(--navy)] px-3.5 text-xs font-semibold text-white shadow-2xs hover:bg-[var(--navy-hover)] transition"
                    >
                      <PenTool className="h-4 w-4 shrink-0" />
                      <span>
                        {currentSubmission?.quiz_answers?._board_doc || currentSubmission?.response
                          ? 'Resume My Slate'
                          : 'Open My Slate'}
                      </span>
                    </button>
                  </div>
                )}

                {/* 3. Upload File */}
                {responseTab === 'file' && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Upload Document, PDF, or Image
                      </label>
                      <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center rounded-[11px] border border-dashed border-slate-300 bg-slate-50 p-4 text-center hover:bg-slate-100 transition">
                        <Upload className="h-5 w-5 text-slate-500 mb-1" />
                        <span className="text-xs font-semibold text-slate-700">
                          {fileUploading ? 'Uploading file…' : 'Attach PDF, Word document, or image'}
                        </span>
                        <span className="text-[11px] text-slate-400 mt-0.5">
                          Supports .pdf, .doc, .docx, .txt, and image files
                        </span>
                        <input
                          type="file"
                          accept=".pdf,.doc,.docx,.txt,image/*"
                          className="hidden"
                          disabled={fileUploading || submitting}
                          onChange={(e) => {
                            const file = e.target.files?.[0]
                            if (file) handleUploadFile(file, file.name)
                          }}
                        />
                      </label>
                    </div>

                    <div className="border-t border-slate-100 pt-3">
                      <div className="flex items-center gap-1.5 mb-2">
                        <Camera className="h-3.5 w-3.5 text-slate-600" />
                        <span className="text-xs font-semibold text-slate-700">
                          Take a Photo of Physical Work
                        </span>
                      </div>
                      <CameraSnapshot
                        onUsePhoto={handleAttachPhoto}
                        onBusyChange={setPhotoUploading}
                        disabled={submitting}
                      />
                    </div>
                  </div>
                )}

                {/* 4. Add Link */}
                {responseTab === 'link' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Web Link / Resource URL
                      </label>
                      <div className="mt-1 flex items-center gap-1.5">
                        <input
                          type="text"
                          inputMode="url"
                          placeholder="https://... (Google Doc, Loom, YouTube)"
                          value={linkInputUrl}
                          onChange={(e) => setLinkInputUrl(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              handleAddLink()
                            }
                          }}
                          className="w-full rounded-[9px] border border-slate-200 px-3 py-2 text-xs text-slate-800 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Link Title (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. My Presentation Slides or Research Link"
                        value={linkInputTitle}
                        onChange={(e) => setLinkInputTitle(e.target.value)}
                        className="mt-1 w-full rounded-[9px] border border-slate-200 px-3 py-2 text-xs text-slate-800 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                      />
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={handleAddLink}
                        disabled={!linkInputUrl.trim()}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-[11px] bg-[var(--navy)] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[var(--navy-hover)] disabled:opacity-50"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Add Link</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 5. Record Voice */}
                {responseTab === 'voice' && (
                  <div className="space-y-3">
                    <label className="block text-xs font-semibold text-slate-700">
                      Spoken Reflection / Voice Memo
                    </label>
                    <VoiceRecorder onAttach={handleAttachVoice} disabled={submitting} />
                  </div>
                )}

                {/* 6. Record Video */}
                {responseTab === 'video' && (
                  <div className="space-y-3">
                    <label className="block text-xs font-semibold text-slate-700">
                      Record Video or Upload Video File
                    </label>
                    <VideoCameraRecorder
                      onUseVideo={handleAttachVideo}
                      onBusyChange={setVideoUploading}
                      disabled={submitting}
                    />
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[11px] border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50">
                        <Upload className="h-4 w-4 text-slate-500" />
                        <span>{fileUploading ? 'Uploading video…' : 'Or upload video file from computer'}</span>
                        <input
                          type="file"
                          accept="video/*"
                          className="hidden"
                          disabled={fileUploading || videoUploading || submitting}
                          onChange={(e) => {
                            const file = e.target.files?.[0]
                            if (file) handleAttachVideo(file)
                          }}
                        />
                      </label>
                    </div>
                  </div>
                )}

                {/* 7. Quiz */}
                {responseTab === 'quiz' && (
                  <div className="space-y-3">
                    <div className="rounded-[9px] border border-blue-100 bg-blue-50/50 p-3">
                      <p className="text-xs font-semibold text-blue-900">Quiz Questions</p>
                      <p className="text-[11px] text-blue-700">
                        Answer each question below before submitting your work.
                      </p>
                    </div>
                    {(assignment.quiz_questions || []).map((q: any, qIdx: number) => {
                      const qId = q.id || `q_${qIdx}`
                      const prompt = q.question || q.prompt || `Question ${qIdx + 1}`
                      const options = q.options || q.choices
                      const currentVal = quizAnswers[qId]

                      return (
                        <div key={qId} className="space-y-2 rounded-[9px] border border-slate-200 p-3">
                          <p className="text-xs font-semibold text-slate-800">
                            {qIdx + 1}. {prompt}
                          </p>
                          {Array.isArray(options) && options.length > 0 ? (
                            <div className="space-y-1.5 pl-1">
                              {options.map((opt: string, optIdx: number) => (
                                <label
                                  key={optIdx}
                                  className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                                >
                                  <input
                                    type="radio"
                                    name={qId}
                                    value={opt}
                                    checked={currentVal === opt}
                                    onChange={() =>
                                      setQuizAnswers((prev) => ({
                                        ...prev,
                                        [qId]: opt,
                                      }))
                                    }
                                    className="h-3.5 w-3.5 border-slate-300 text-[var(--navy)] focus:ring-[var(--navy)]"
                                  />
                                  <span>{opt}</span>
                                </label>
                              ))}
                            </div>
                          ) : (
                            <input
                              type="text"
                              placeholder="Type your answer here..."
                              value={typeof currentVal === 'string' ? currentVal : ''}
                              onChange={(e) =>
                                setQuizAnswers((prev) => ({
                                  ...prev,
                                  [qId]: e.target.value,
                                }))
                              }
                              className="w-full rounded-[9px] border border-slate-200 px-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                            />
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* ----------------------------------------------------------------- */}
            {/* Dedicated "Added Submissions" Section */}
            {/* ----------------------------------------------------------------- */}
            <div className="rounded-[12px] border border-slate-200 bg-white p-4" data-testid="added-submissions-section">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Added Submissions
                  </h4>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                    ({totalAddedCount})
                  </span>
                </div>
              </div>

              <div className="mt-3 space-y-2">
                {totalAddedCount === 0 ? (
                  <p className="py-2 text-center text-xs text-slate-400">
                    No items added yet. Select an option above to attach your work.
                  </p>
                ) : (
                  <>
                    {/* Written reflection item */}
                    {hasTextResponse && (
                      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-800">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="h-4 w-4 shrink-0 text-indigo-600" />
                          <div className="min-w-0">
                            <p className="font-semibold truncate">Written Reflection</p>
                            <p className="text-[11px] text-slate-500">
                              {reflectionText.trim().split(/\s+/).length} words • {reflectionText.length} characters
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 ml-2">
                          <button
                            type="button"
                            onClick={() => setResponseTab('type')}
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setReflectionText('')}
                            className="rounded-md p-1 text-slate-400 hover:text-rose-600"
                            title="Remove text response"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Slate / Drawing item */}
                    {hasSlateDraft && (
                      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-800">
                        <div className="flex items-center gap-2 min-w-0">
                          <PenTool className="h-4 w-4 shrink-0 text-emerald-600" />
                          <div className="min-w-0">
                            <p className="font-semibold truncate">Interactive Slate Work</p>
                            <p className="text-[11px] text-slate-500">
                              Saved slate drawing in cloud
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 ml-2">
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
                            className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                          >
                            Open Slate
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCurrentSubmission((prev: any) => {
                                if (!prev) return prev
                                const next = { ...prev }
                                if (next.quiz_answers) {
                                  next.quiz_answers = { ...next.quiz_answers, _board_doc: null }
                                }
                                return next
                              })
                            }}
                            className="rounded-md p-1 text-slate-400 hover:text-rose-600"
                            title="Remove slate work"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Standalone Photo item */}
                    {hasStandalonePhoto && (
                      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-800">
                        <div className="flex items-center gap-2 min-w-0">
                          <Camera className="h-4 w-4 shrink-0 text-blue-600" />
                          <div className="min-w-0">
                            <p className="font-semibold truncate">Photo Evidence</p>
                            <a
                              href={photoUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] text-blue-600 hover:underline truncate block"
                            >
                              {photoUrl}
                            </a>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPhotoUrl('')}
                          className="rounded-md p-1 text-slate-400 hover:text-rose-600 shrink-0 ml-2"
                          title="Remove photo"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Standalone Video item */}
                    {hasStandaloneVideo && (
                      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-800">
                        <div className="flex items-center gap-2 min-w-0">
                          <Video className="h-4 w-4 shrink-0 text-purple-600" />
                          <div className="min-w-0">
                            <p className="font-semibold truncate">Video Recording</p>
                            <a
                              href={videoUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] text-blue-600 hover:underline truncate block"
                            >
                              {videoUrl}
                            </a>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setVideoUrl('')}
                          className="rounded-md p-1 text-slate-400 hover:text-rose-600 shrink-0 ml-2"
                          title="Remove video"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Attached files, links, voices, etc. */}
                    {attachedFiles.map((file, idx) => {
                      const isLink = file.type === 'link' || /^https?:\/\//i.test(file.url)
                      const isImg = file.type?.startsWith('image/') || file.name.includes('Photo')
                      const isVid = file.type?.startsWith('video/') || file.name.includes('Video')
                      const isVoice = file.type?.startsWith('audio/') || file.name.includes('Voice')
                      const isDrawing = file.name.includes('Drawing') || file.name.includes('Sketch')

                      return (
                        <div
                          key={idx}
                          className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-800"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {isLink ? (
                              <Globe className="h-4 w-4 shrink-0 text-blue-600" />
                            ) : isImg ? (
                              <Camera className="h-4 w-4 shrink-0 text-emerald-600" />
                            ) : isVid ? (
                              <Video className="h-4 w-4 shrink-0 text-purple-600" />
                            ) : isVoice ? (
                              <Mic className="h-4 w-4 shrink-0 text-amber-600" />
                            ) : isDrawing ? (
                              <PenTool className="h-4 w-4 shrink-0 text-emerald-600" />
                            ) : (
                              <FileText className="h-4 w-4 shrink-0 text-slate-600" />
                            )}

                            <div className="min-w-0">
                              {isLink ? (
                                <>
                                  <p className="font-semibold truncate">{file.name}</p>
                                  <a
                                    href={file.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[11px] text-blue-600 hover:underline truncate flex items-center gap-1"
                                  >
                                    <span>{file.url}</span>
                                    <ExternalLink className="h-2.5 w-2.5" />
                                  </a>
                                </>
                              ) : (
                                <>
                                  <p className="font-semibold truncate">{file.name}</p>
                                  {file.size ? (
                                    <p className="text-[11px] text-slate-400">
                                      {(file.size / 1024).toFixed(0)} KB
                                    </p>
                                  ) : null}
                                </>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeAttachment(idx)}
                            className="rounded-md p-1 text-slate-400 hover:text-rose-600 shrink-0 ml-2"
                            title="Remove item"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )
                    })}
                  </>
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
            <div className="sticky bottom-0 z-10 -mx-4 -mb-4 sm:-mx-6 sm:-mb-6 mt-6 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 sm:px-6 sm:py-3.5 backdrop-blur-xs">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center rounded-[11px] border border-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || photoUploading || fileUploading || videoUploading}
                className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center rounded-[11px] bg-[var(--navy)] px-6 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[var(--navy-hover)] disabled:opacity-50"
              >
                {submitting
                  ? 'Submitting Work...'
                  : currentSubmission?.status === 'revision_requested'
                    ? 'Resubmit Revised Work'
                    : 'Submit Work'}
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
          templateMaterials={assignment.template_materials}
          existingDoc={currentSubmission?.quiz_answers?._board_doc || currentSubmission?.response}
          existingSubmission={currentSubmission}
          onClose={() => {
            setSlateOpen(false)
            setSlateMaterial(null)
          }}
          onDraftSaved={setCurrentSubmission}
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
