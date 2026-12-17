'use client'

import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import {
  HelpCircle,
  Video,
  Camera,
  FileText,
  PenTool,
  Mic,
  Globe,
  BookOpen,
  Plus,
  Search,
  Clock,
  CheckCircle2,
  RotateCcw,
  Circle,
  AlertCircle,
  X,
  ChevronRight,
  ChevronLeft,
  Calendar,
  Award,
  Check,
  ExternalLink,
  Edit2,
  Trash2,
  User,
  Filter,
  ArrowRight,
  Maximize2,
  Send,
  Play,
  Volume2,
  Copy,
  Copy as CopyIcon,
  PenLine,
  Link as LinkIcon,
  Layers,
  Upload,
  Square,
  RefreshCw,
  Paperclip,
  ZoomIn,
  Download,
  Zap,
  Folder,
  LayoutGrid,
  GalleryHorizontal,
} from 'lucide-react'
import { createTemplateMaterial, detectTemplateType, getTemplateBadgeInfo, doctorTemplateUrl, type TemplateMaterial } from '@/lib/template-doctor'
import {
  extractSlateSlideInfo,
  getSlideBoardDoc,
  formatSlidePageBadge,
  type SlateSlideInfo,
} from '@/lib/assignment-slate-slides'
import CommunityPinboard from '@/components/students/CommunityPinboard'
import CameraSnapshot from '@/components/student/CameraSnapshot'
import VideoCameraRecorder from '@/components/student/VideoCameraRecorder'
import StudentAssignmentSlate from '@/components/student/StudentAssignmentSlate'
import { MiniBoard } from '@/components/whiteboard/WhiteboardCanvas'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { useToast } from '@/components/ui/ToastProvider'
import { hasActiveDraftSlate } from '@/lib/whiteboard'
import { formatGalleryCard } from '@/types/assignments'
import { AssignmentReview, AssignmentRevisionNotice } from '@/components/students/AssignmentReview'
import { DatePicker } from '@/components/ui/DatePicker'
import { TimeDropdown } from '@/components/ui/TimeDropdown'
import {
  type SubmissionMethodType,
  isSubmissionMethodValid,
  formatBytes,
  formatAudioSeconds,
  autoPrefixUrl,
} from '@/lib/assignment-submission-methods'

export {
  type SubmissionMethodType,
  isSubmissionMethodValid,
  formatBytes,
  formatAudioSeconds,
  autoPrefixUrl,
}

async function downloadMediaBlob(url: string, filename: string) {
  try {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const blob = await res.blob()
    const blobUrl = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = blobUrl
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000)
  } catch {
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.target = '_blank'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }
}

function SpeedGraderSlateReview({
  snapshotUrl,
  boardDoc,
  isDraft,
  onEnlarge,
  onDownload,
}: {
  snapshotUrl?: string
  boardDoc?: any
  isDraft?: boolean
  onEnlarge: (url: string) => void
  onDownload: (url: string, filename: string) => void
}) {
  const [imgError, setImgError] = useState(false)
  const slideInfo = useMemo(() => extractSlateSlideInfo(boardDoc), [boardDoc])
  const [selectedSlideIndex, setSelectedSlideIndex] = useState(slideInfo.activeSlideIndex)

  useEffect(() => {
    setSelectedSlideIndex(slideInfo.activeSlideIndex)
    setImgError(false)
  }, [boardDoc, slideInfo.activeSlideIndex])

  const safeSlideIndex = Math.max(0, Math.min(selectedSlideIndex, slideInfo.slides.length - 1))
  const isStudentActiveSlide = safeSlideIndex === slideInfo.activeSlideIndex
  const currentSlideBoardDoc = useMemo(
    () => (slideInfo.hasMultiplePages ? getSlideBoardDoc(boardDoc, safeSlideIndex, slideInfo.slides) : boardDoc),
    [boardDoc, safeSlideIndex, slideInfo.hasMultiplePages, slideInfo.slides]
  )
  const effectiveSnapshotUrl = isStudentActiveSlide ? snapshotUrl : undefined
  const hasBoardDoc = Boolean(
    currentSlideBoardDoc &&
      (Boolean(currentSlideBoardDoc.backgroundUrl) ||
        (Array.isArray(currentSlideBoardDoc.objects) && currentSlideBoardDoc.objects.length > 0))
  )

  const slideHeader = slideInfo.hasMultiplePages ? (
    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 mb-2">
      <div className="flex items-center gap-2">
        <span className="text-xs font-bold text-slate-800">
          Slide {safeSlideIndex + 1} of {slideInfo.pageCount}
        </span>
        {isStudentActiveSlide && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Active Slide
          </span>
        )}
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={safeSlideIndex <= 0}
          onClick={() => setSelectedSlideIndex((prev) => Math.max(0, prev - 1))}
          className="rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed shadow-2xs"
          title="Previous Slide"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <span className="text-[11px] font-semibold text-slate-500 px-1">
          {safeSlideIndex + 1} / {slideInfo.pageCount}
        </span>
        <button
          type="button"
          disabled={safeSlideIndex >= slideInfo.pageCount - 1}
          onClick={() => setSelectedSlideIndex((prev) => Math.min(slideInfo.pageCount - 1, prev + 1))}
          className="rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed shadow-2xs"
          title="Next Slide"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  ) : null

  const slideFilmstrip = slideInfo.hasMultiplePages ? (
    <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
      {slideInfo.slides.map((s, idx) => {
        const isSelected = idx === safeSlideIndex
        const isStudent = idx === slideInfo.activeSlideIndex
        const strokes = Array.isArray(s.objects) ? s.objects.length : 0
        return (
          <button
            key={idx}
            type="button"
            onClick={() => setSelectedSlideIndex(idx)}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition border ${
              isSelected
                ? 'bg-[var(--navy)] text-white border-[var(--navy)] shadow-2xs'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {isStudent && (
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isSelected ? 'bg-emerald-300' : 'bg-emerald-500'
                }`}
              />
            )}
            <span>Slide {idx + 1}</span>
            {strokes > 0 && (
              <span
                className={`text-[10px] rounded px-1 ${
                  isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {strokes}
              </span>
            )}
          </button>
        )
      })}
    </div>
  ) : null

  if (effectiveSnapshotUrl && !imgError) {
    return (
      <div className="space-y-3">
        {slideHeader}
        {isDraft && (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
            <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
            Work in Progress (Draft Slate)
          </div>
        )}
        <div className="relative group overflow-hidden rounded-[11px] border border-slate-200 bg-slate-50">
          <img
            src={effectiveSnapshotUrl}
            alt="Student Annotated Worksheet"
            onError={() => setImgError(true)}
            className="max-h-96 w-full object-contain cursor-zoom-in bg-white"
            onClick={() => onEnlarge(effectiveSnapshotUrl)}
          />
          <div className="absolute right-3 top-3">
            <button
              type="button"
              onClick={() => onEnlarge(effectiveSnapshotUrl)}
              className="inline-flex items-center gap-1 rounded-md bg-slate-900/75 px-2.5 py-1 text-[11px] font-medium text-white shadow-sm backdrop-blur-xs hover:bg-slate-900"
            >
              <ZoomIn className="h-3 w-3" />
              Enlarge
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onEnlarge(effectiveSnapshotUrl)}
            className="inline-flex items-center gap-1.5 rounded-[9px] border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ZoomIn className="h-3.5 w-3.5" />
            Zoom
          </button>
          <button
            type="button"
            onClick={() => onDownload(effectiveSnapshotUrl, `annotated_worksheet_slide_${safeSlideIndex + 1}.png`)}
            className="inline-flex items-center gap-1.5 rounded-[9px] bg-[var(--navy)] px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-[var(--navy-hover)]"
          >
            <Download className="h-3.5 w-3.5" />
            Download Annotated Worksheet
          </button>
        </div>
        {slideFilmstrip}
      </div>
    )
  }

  if (hasBoardDoc) {
    return (
      <div className="space-y-3">
        {slideHeader}
        {isDraft && (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
            <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
            Work in Progress (Draft Slate)
          </div>
        )}
        <div className="overflow-hidden rounded-[11px] border border-slate-200 bg-white p-2">
          <MiniBoard
            template={currentSlideBoardDoc.template || 'blank'}
            templatePrompts={currentSlideBoardDoc.templatePrompts}
            backgroundUrl={currentSlideBoardDoc.backgroundUrl}
            layers={[currentSlideBoardDoc.objects || []]}
            label={`Student annotated worksheet - Slide ${safeSlideIndex + 1}`}
          />
        </div>
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Live preview rendered from student&apos;s auto-saved vector strokes (
            {Array.isArray(currentSlideBoardDoc.objects) ? currentSlideBoardDoc.objects.length : 0} objects)
          </span>
          {currentSlideBoardDoc.backgroundUrl && (
            <a
              href={currentSlideBoardDoc.backgroundUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium"
            >
              <ExternalLink className="h-3 w-3" /> View Source Worksheet
            </a>
          )}
        </div>
        {slideFilmstrip}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {slideHeader}
      <div className="flex h-72 items-center justify-center rounded-[11px] border border-slate-200 bg-slate-50 text-slate-600">
        <div className="text-center">
          <PenTool className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-xs font-medium">
            {slideInfo.hasMultiplePages ? `Slide ${safeSlideIndex + 1} Canvas Drawing` : 'Whiteboard Canvas Drawing'}
          </p>
          <p className="text-[11px] text-slate-400">No drawing data available yet</p>
        </div>
      </div>
      {slideFilmstrip}
    </div>
  )
}

function StudentSlateImagePreview({
  snapshotUrl,
  boardDoc,
  label,
  className = 'h-full w-full object-contain',
  containerClassName = 'h-full w-full',
  emptyMessage,
}: {
  snapshotUrl?: string
  boardDoc?: any
  label: string
  className?: string
  containerClassName?: string
  emptyMessage?: { title: string; subtitle?: string }
}) {
  const [loadError, setLoadError] = useState(false)
  const hasBoardDoc = Boolean(
    boardDoc &&
      (Boolean(boardDoc.backgroundUrl) ||
        (Array.isArray(boardDoc.objects) && boardDoc.objects.length > 0))
  )

  if (snapshotUrl && !loadError) {
    return (
      <img
        src={snapshotUrl}
        alt={label}
        onError={() => setLoadError(true)}
        className={className}
      />
    )
  }

  if (hasBoardDoc) {
    return (
      <div className={containerClassName}>
        <MiniBoard
          template={boardDoc.template || 'blank'}
          templatePrompts={boardDoc.templatePrompts}
          backgroundUrl={boardDoc.backgroundUrl}
          layers={[boardDoc.objects || []]}
          label={label}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center justify-center p-6 text-center">
      <PenLine className="h-8 w-8 text-slate-300 mb-2" />
      <p className="text-xs font-semibold text-slate-500">
        {emptyMessage?.title || 'Blank Canvas'}
      </p>
      {emptyMessage?.subtitle && (
        <p className="text-[11px] text-slate-400 mt-1">{emptyMessage.subtitle}</p>
      )}
    </div>
  )
}

export const SUBMISSION_METHODS: Array<{
  id: SubmissionMethodType
  label: string
  icon: React.ComponentType<{ className?: string }>
  desc: string
}> = [
  { id: 'recorded_video', label: 'Video Record', icon: Video, desc: 'Camera recording or video upload' },
  { id: 'photo_evidence', label: 'Photo Evidence', icon: Camera, desc: 'Photo capture or image upload' },
  { id: 'document_pdf', label: 'Document/PDF', icon: FileText, desc: 'PDF or written document' },
  { id: 'whiteboard_drawing', label: 'Whiteboard', icon: PenTool, desc: 'Whiteboard or digital drawing' },
  { id: 'live_quiz', label: 'Live Quiz', icon: HelpCircle, desc: 'Interactive quiz' },
  { id: 'voice_memo', label: 'Voice Memo', icon: Mic, desc: 'Audio voice recording' },
  { id: 'project_link', label: 'Web Link', icon: Globe, desc: 'Google Doc, Slides, Canva, or project link' },
  { id: 'text_journal', label: 'Text Journal', icon: BookOpen, desc: 'Written text or journal entry' },
]

export const MASTERY_LEVELS = [
  { score: 0, label: 'Beginning', cue: 'Requires foundational guidance' },
  { score: 1, label: 'Developing', cue: 'Basic familiarity' },
  { score: 2, label: 'Approaching', cue: 'Applies with minor gaps' },
  { score: 3, label: 'Meets', cue: 'Solid mastery of objectives' },
  { score: 4, label: 'Exemplary', cue: 'Deep mastery & extension' },
] as const

export type AssignmentData = {
  id: string
  school_id: string
  class_id: string | null
  className?: string
  session_id: string | null
  session_ids?: string[]
  sessionTitle?: string
  title: string
  subject: string
  instructions: string
  objectives: string[]
  submission_types: string[]
  grading_type: 'mastery' | 'points' | 'complete'
  points: number
  due_date: string | null
  status: 'draft' | 'published' | 'archived'
  quiz_data?: unknown[]
  quiz_questions?: unknown[]
  allow_peer_showcase?: boolean
  template_materials?: TemplateMaterial[]
  created_by: string | null
  created_at: string
  updated_at: string
  stats?: {
    totalStudents: number
    submittedCount: number
    needsReviewCount: number
    approvedCount: number
    revisionCount: number
  }
}

export type SubmissionData = {
  id: string
  assignment_id: string
  student_id: string
  studentName?: string
  school_id: string
  submission_type: string
  response: string
  attachments: Array<{ name: string; url: string; size?: number; type?: string }>
  quiz_answers: Record<string, unknown>
  status: 'submitted' | 'reviewed' | 'returned' | 'revision_requested' | 'draft' | 'not_submitted'
  score: number | null
  mastery_rating: number | null
  feedback: string | null
  notes?: string | null
  revision_note: string | null
  submitted_at: string
  reviewed_at: string | null
  reviewed_by: string | null
}

export type ClassOption = {
  id: string
  name: string
  student_ids?: string[] | null
}

export type SessionOption = {
  id: string
  class_id: string
  title: string
  starts_at: string
  ends_at?: string | null
}

export type StudentRosterItem = {
  id: string
  name: string
  classId?: string
}

export type AssignmentsClientProps = {
  role: 'operator' | 'teacher_guide' | 'student'
  studentProfile?: { id: string; name: string }
  classes: ClassOption[]
  sessions: SessionOption[]
  students: StudentRosterItem[]
  initialAssignments: AssignmentData[]
  initialSubmissions: SubmissionData[]
}

function formatSessionDateTime(startsAt?: string | null, endsAt?: string | null) {
  if (!startsAt) return ''
  try {
    const start = new Date(startsAt)
    if (isNaN(start.getTime())) return ''
    const datePart = start.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
    const startTime = start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    if (endsAt) {
      const end = new Date(endsAt)
      if (!isNaN(end.getTime())) {
        const endTime = end.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
        return `${datePart} · ${startTime} – ${endTime}`
      }
    }
    return `${datePart} · ${startTime}`
  } catch {
    return ''
  }
}

function formatDue(dateStr: string | null) {
  if (!dateStr) return 'No due date'
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return 'No due date'
    const now = new Date()
    const isToday = d.toDateString() === now.toDateString()
    const tomorrow = new Date(now)
    tomorrow.setDate(tomorrow.getDate() + 1)
    const isTomorrow = d.toDateString() === tomorrow.toDateString()

    const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    if (isToday) return `Due Today, ${time}`
    if (isTomorrow) return `Due Tomorrow, ${time}`
    const month = d.toLocaleDateString([], { month: 'short', day: 'numeric' })
    return `Due ${month}, ${time}`
  } catch {
    return 'No due date'
  }
}

export default function AssignmentsClient({
  role,
  studentProfile,
  classes,
  sessions,
  students,
  initialAssignments,
  initialSubmissions,
}: AssignmentsClientProps) {
  const isStudent = role === 'student'
  const confirmDialog = useConfirm()
  const { toast } = useToast()

  const [assignments, setAssignments] = useState<AssignmentData[]>(initialAssignments)
  const [submissions, setSubmissions] = useState<SubmissionData[]>(initialSubmissions)

  // Filters
  const [activeTab, setActiveTab] = useState<'all' | 'needs_review' | 'active' | 'archived'>('all')
  const [selectedClassId, setSelectedClassId] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState<string>('')

  // Builder Drawer State (2-Step Flow)
  const [isBuilderOpen, setIsBuilderOpen] = useState(false)
  const [builderStep, setBuilderStep] = useState<1 | 2>(1)
  const [builderAssignmentType, setBuilderAssignmentType] = useState<'standard' | 'real_time_collab'>('standard')
  const [editingAssignment, setEditingAssignment] = useState<AssignmentData | null>(null)
  const [builderTitle, setBuilderTitle] = useState('')
  const [builderSubject, setBuilderSubject] = useState('General')
  const [builderClassId, setBuilderClassId] = useState<string>('')
  const [builderSessionId, setBuilderSessionId] = useState<string>('')
  const [builderSessionIds, setBuilderSessionIds] = useState<string[]>([])
  const [builderDueDate, setBuilderDueDate] = useState('')
  const [builderDueTime, setBuilderDueTime] = useState('17:00')
  const [builderMaxSubmissions, setBuilderMaxSubmissions] = useState<number | 'unlimited'>('unlimited')
  const [builderGradingStyle, setBuilderGradingStyle] = useState<'mastery' | 'points'>('mastery')
  const [builderPoints, setBuilderPoints] = useState(100)
  const [builderAllowedMethods, setBuilderAllowedMethods] = useState<SubmissionMethodType[]>([
    'recorded_video',
    'photo_evidence',
    'whiteboard_drawing',
  ])
  const [builderInstructions, setBuilderInstructions] = useState('')
  const [builderAllowPeerShowcase, setBuilderAllowPeerShowcase] = useState(false)
  const [builderTemplateMaterials, setBuilderTemplateMaterials] = useState<TemplateMaterial[]>([])
  const [builderTplUrl, setBuilderTplUrl] = useState('')
  const [builderTplTitle, setBuilderTplTitle] = useState('')
  const [builderTplAllowCopy, setBuilderTplAllowCopy] = useState(true)
  const [builderTplAllowAnnotate, setBuilderTplAllowAnnotate] = useState(false)
  const [builderSubmitting, setBuilderSubmitting] = useState(false)
  const [builderError, setBuilderError] = useState<string | null>(null)
  const [builderFileUploading, setBuilderFileUploading] = useState(false)
  const builderFileInputRef = useRef<HTMLInputElement>(null)

  // Live Collab Grid State
  const [collabAssignment, setCollabAssignment] = useState<AssignmentData | null>(null)
  const [collabSubmissions, setCollabSubmissions] = useState<SubmissionData[]>([])
  const [collabSearch, setCollabSearch] = useState('')
  const [collabFilter, setCollabFilter] = useState<'all' | 'active' | 'working' | 'submitted' | 'not_started'>('all')
  const [collabViewMode, setCollabViewMode] = useState<'grid' | 'slide'>('grid')
  const [collabGridColumns, setCollabGridColumns] = useState<2 | 3>(3)
  const [collabSlideIndex, setCollabSlideIndex] = useState(0)
  const [collabInspectStudent, setCollabInspectStudent] = useState<StudentRosterItem | null>(null)
  const [collabInspectSlideIndex, setCollabInspectSlideIndex] = useState(0)
  const [cardSlideIndices, setCardSlideIndices] = useState<Record<string, number>>({})
  const [collabGradeMastery, setCollabGradeMastery] = useState<number | null>(null)
  const [collabGradeScore, setCollabGradeScore] = useState<number | string>('')
  const [collabGradeFeedback, setCollabGradeFeedback] = useState('')
  const [collabGradeSubmitting, setCollabGradeSubmitting] = useState(false)

  // Peer Showcase Modal State
  const [showcaseAssignment, setShowcaseAssignment] = useState<AssignmentData | null>(null)
  const [showcaseSubmissions, setShowcaseSubmissions] = useState<SubmissionData[]>([])
  const [loadingShowcase, setLoadingShowcase] = useState(false)
  const [showcaseError, setShowcaseError] = useState<string | null>(null)

  useEffect(() => {
    if (!showcaseAssignment) {
      setShowcaseSubmissions([])
      setShowcaseError(null)
      return
    }
    let active = true
    setLoadingShowcase(true)
    setShowcaseError(null)

    fetch(`/api/assignments/${showcaseAssignment.id}/submissions?showcase=true`)
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Failed to load peer showcase submissions')
        if (active) {
          setShowcaseSubmissions(data.submissions || [])
        }
      })
      .catch((err) => {
        if (active) {
          setShowcaseError(err.message || 'Could not load showcase submissions.')
        }
      })
      .finally(() => {
        if (active) setLoadingShowcase(false)
      })

    return () => {
      active = false
    }
  }, [showcaseAssignment])

  // 2.5s Polling for Real-Time Collab Grid
  useEffect(() => {
    if (!collabAssignment) {
      setCollabSubmissions([])
      setCollabInspectStudent(null)
      return
    }

    let active = true

    const fetchCollabData = async () => {
      try {
        const res = await fetch(`/api/assignments/${collabAssignment.id}/submissions`)
        if (!res.ok) return
        const data = await res.json()
        if (active && Array.isArray(data.submissions)) {
          setCollabSubmissions(data.submissions)
        }
      } catch (err) {
        console.error('Error polling collab submissions:', err)
      }
    }

    fetchCollabData()
    const interval = setInterval(fetchCollabData, 2500)

    return () => {
      active = false
      clearInterval(interval)
    }
  }, [collabAssignment])

  const showcaseCards = useMemo(() => {
    if (!showcaseAssignment) return []
    return showcaseSubmissions.map((sub) => {
      const student = students.find((s) => s.id === sub.student_id)
      return formatGalleryCard(sub, student?.name || 'Classmate')
    })
  }, [showcaseSubmissions, students, showcaseAssignment])

  // Review Tray (SpeedGrader) State
  const [reviewAssignment, setReviewAssignment] = useState<AssignmentData | null>(null)
  const [reviewFilter, setReviewFilter] = useState<'needs_review' | 'all'>('needs_review')
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null)
  const [gradeScore, setGradeScore] = useState<number | ''>('')
  const [gradeMastery, setGradeMastery] = useState<number | null>(null)
  const [gradeFeedback, setGradeFeedback] = useState<string>('')
  const [gradeSubmitting, setGradeSubmitting] = useState(false)
  const [reviewSelectedAttemptIdx, setReviewSelectedAttemptIdx] = useState<number | null>(null)

  // Student Submission Station State
  const [studentActiveAssignment, setStudentActiveAssignment] = useState<AssignmentData | null>(null)
  const [studentSelectedMethod, setStudentSelectedMethod] = useState<SubmissionMethodType>('text_journal')
  const [studentTextResponse, setStudentTextResponse] = useState('')
  const [studentLinkUrl, setStudentLinkUrl] = useState('')
  const [studentAttachmentName, setStudentAttachmentName] = useState('')
  const [studentAttachmentUrl, setStudentAttachmentUrl] = useState('')
  const [studentAttachmentSize, setStudentAttachmentSize] = useState<number | null>(null)
  const [studentAttachmentType, setStudentAttachmentType] = useState<string | null>(null)
  const [studentVoiceAttachment, setStudentVoiceAttachment] = useState<{
    name: string
    url: string
    type?: string
    size?: number
  } | null>(null)
  const [studentVideoAttachment, setStudentVideoAttachment] = useState<{
    name: string
    url: string
    type?: string
    size?: number
  } | null>(null)
  const [studentPhotoAttachment, setStudentPhotoAttachment] = useState<{
    name: string
    url: string
    type?: string
    size?: number
  } | null>(null)
  const [studentFileAttachment, setStudentFileAttachment] = useState<{
    name: string
    url: string
    type?: string
    size?: number
  } | null>(null)
  const [studentDrawAttachment, setStudentDrawAttachment] = useState<{
    name: string
    url: string
    type?: string
    size?: number
  } | null>(null)
  const [studentFileUploading, setStudentFileUploading] = useState(false)

  // Voice recording state & refs
  const [isRecordingAudio, setIsRecordingAudio] = useState(false)
  const [audioRecordingDuration, setAudioRecordingDuration] = useState(0)
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioStreamRef = useRef<MediaStream | null>(null)
  const audioTimerRef = useRef<NodeJS.Timeout | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const [studentQuizAnswers, setStudentQuizAnswers] = useState<Record<string, unknown>>({})
  const [studentPhotoUploading, setStudentPhotoUploading] = useState(false)
  const [studentSubmitting, setStudentSubmitting] = useState(false)
  const [studentSubmitSuccess, setStudentSubmitSuccess] = useState(false)
  const [studentSubmitError, setStudentSubmitError] = useState<string | null>(null)
  const [slateOpen, setSlateOpen] = useState(false)
  const [slateMaterial, setSlateMaterial] = useState<{
    id: string
    title: string
    url: string
    type: string
    doctored_url?: string
    allow_copy?: boolean
    allow_whiteboard_annotation?: boolean
  } | null>(null)
  const [enlargedImageUrl, setEnlargedImageUrl] = useState<string | null>(null)

  const existingSubmission = useMemo(() => {
    if (!studentActiveAssignment) return null
    return submissions.find((s) => s.assignment_id === studentActiveAssignment.id) ?? null
  }, [studentActiveAssignment, submissions])

  useEffect(() => {
    function getTargetAssignmentId(): string | null {
      if (typeof window === 'undefined') return null
      const hash = window.location.hash
      if (hash.startsWith('#assignment-')) return hash.replace('#assignment-', '')
      const params = new URLSearchParams(window.location.search)
      return params.get('assignment') || null
    }

    function openTargetAssignment() {
      const targetId = getTargetAssignmentId()
      if (!targetId) return
      const target = assignments.find((a) => a.id === targetId)
      if (!target) return

      if (isStudent) {
        openStudentStation(target)
      } else {
        openReviewTray(target)
      }
    }

    openTargetAssignment()

    const onHashChange = () => openTargetAssignment()
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignments, isStudent])

  // Derived filtered assignments
  const filteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (activeTab === 'needs_review') {
        const subs = submissions.filter((s) => s.assignment_id === a.id)
        const hasNeedsReview = subs.some((s) => s.status === 'submitted')
        if (!hasNeedsReview) return false
      } else if (activeTab === 'active') {
        if (a.status !== 'published') return false
      } else if (activeTab === 'archived') {
        if (a.status !== 'archived') return false
      } else {
        // 'all' shows draft and published by default, archived only under archived tab
        if (a.status === 'archived') return false
      }

      if (selectedClassId !== 'all' && a.class_id !== selectedClassId) {
        return false
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matchTitle = a.title.toLowerCase().includes(q)
        const matchSubject = a.subject.toLowerCase().includes(q)
        const matchObjectives = a.objectives.some((o) => o.toLowerCase().includes(q))
        if (!matchTitle && !matchSubject && !matchObjectives) return false
      }

      return true
    })
  }, [assignments, submissions, activeTab, selectedClassId, searchQuery])

  // Counts for tabs
  const tabCounts = useMemo(() => {
    const active = assignments.filter((a) => a.status === 'published').length
    const archived = assignments.filter((a) => a.status === 'archived').length
    const needsReview = assignments.filter((a) => {
      const subs = submissions.filter((s) => s.assignment_id === a.id)
      return subs.some((s) => s.status === 'submitted')
    }).length
    const all = assignments.filter((a) => a.status !== 'archived').length
    return { all, needsReview, active, archived }
  }, [assignments, submissions])

  // Open builder for new assignment
  const handleOpenCollabGrid = (assignment: AssignmentData) => {
    setCollabAssignment(assignment)
    setCollabSearch('')
    setCollabFilter('all')
    setCollabSlideIndex(0)
    setCollabInspectStudent(null)
  }

  const closeCollabGrid = () => {
    setCollabAssignment(null)
    setCollabInspectStudent(null)
    setCollabInspectSlideIndex(0)
    setCardSlideIndices({})
  }

  const handleSelectCollabStudent = (student: StudentRosterItem, initialSlideIndex?: number) => {
    setCollabInspectStudent(student)
    const sub = collabSubmissions.find((s) => s.student_id === student.id)
    const bDoc = sub?.quiz_answers?._board_doc as any
    const sInfo = extractSlateSlideInfo(bDoc, collabAssignment?.template_materials)
    setCollabInspectSlideIndex(
      typeof initialSlideIndex === 'number'
        ? initialSlideIndex
        : (cardSlideIndices[student.id] ?? sInfo.activeSlideIndex)
    )
    setCollabGradeMastery(typeof sub?.mastery_rating === 'number' ? sub.mastery_rating : null)
    setCollabGradeScore(typeof sub?.score === 'number' ? sub.score : '')
    setCollabGradeFeedback(sub?.feedback || sub?.revision_note || '')
  }

  const handleCollabGrade = async (status: 'reviewed' | 'revision_requested') => {
    if (!collabAssignment || !collabInspectStudent) return
    setCollabGradeSubmitting(true)

    const sub = collabSubmissions.find((s) => s.student_id === collabInspectStudent.id)
    const payload = {
      submissionId: sub?.id || null,
      studentId: collabInspectStudent.id,
      status,
      score: collabGradeScore !== '' ? Number(collabGradeScore) : null,
      masteryRating: collabGradeMastery !== null ? Number(collabGradeMastery) : null,
      feedback: collabGradeFeedback.trim() || null,
      revisionNote: status === 'revision_requested' ? collabGradeFeedback.trim() : null,
    }

    try {
      const res = await fetch(`/api/assignments/${collabAssignment.id}/submissions`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to grade submission')
      const updatedSub = data.submission

      setCollabSubmissions((prev) => {
        const exists = prev.some((s) => s.id === updatedSub.id || s.student_id === updatedSub.student_id)
        if (exists) {
          return prev.map((s) =>
            s.id === updatedSub.id || s.student_id === updatedSub.student_id ? { ...s, ...updatedSub } : s,
          )
        }
        return [updatedSub, ...prev]
      })

      setSubmissions((prev) => {
        const exists = prev.some((s) => s.id === updatedSub.id)
        if (exists) {
          return prev.map((s) => (s.id === updatedSub.id ? { ...s, ...updatedSub } : s))
        }
        return [updatedSub, ...prev]
      })
    } catch (err) {
      console.error('Error grading in collab grid:', err)
      toast({ title: 'Error', description: err instanceof Error ? err.message : 'Error grading submission', type: 'error' })
    } finally {
      setCollabGradeSubmitting(false)
    }
  }

  const handleOpenNewBuilder = () => {
    setEditingAssignment(null)
    setBuilderStep(1)
    setBuilderAssignmentType('standard')
    setBuilderTitle('')
    setBuilderSubject('General')
    setBuilderClassId(classes[0]?.id ?? '')
    setBuilderSessionId('')
    setBuilderSessionIds([])
    setBuilderDueDate('')
    setBuilderDueTime('17:00')
    setBuilderMaxSubmissions('unlimited')
    setBuilderGradingStyle('mastery')
    setBuilderPoints(100)
    setBuilderAllowedMethods(['recorded_video', 'photo_evidence', 'whiteboard_drawing'])
    setBuilderInstructions('')
    setBuilderAllowPeerShowcase(false)
    setBuilderTemplateMaterials([])
    setBuilderTplUrl('')
    setBuilderTplTitle('')
    setBuilderTplAllowCopy(true)
    setBuilderTplAllowAnnotate(false)
    setBuilderError(null)
    setIsBuilderOpen(true)
  }

  // Open builder to edit assignment
  const handleOpenEditBuilder = (a: AssignmentData) => {
    setEditingAssignment(a)
    setBuilderStep(1)
    const isCollab =
      a.submission_types?.includes('real_time_collab') ||
      (a as any).type === 'real_time_collab'
    setBuilderAssignmentType(isCollab ? 'real_time_collab' : 'standard')
    setBuilderTitle(a.title)
    setBuilderSubject(a.subject)
    setBuilderClassId(a.class_id ?? '')
    const linked = Array.isArray(a.session_ids) && a.session_ids.length > 0
      ? a.session_ids
      : (() => {
          if (Array.isArray(a.quiz_data)) {
            const found = (a.quiz_data as any[]).find(
              (q: any) => q?.type === 'linked_sessions' && Array.isArray(q?.session_ids),
            )
            if (found) return found.session_ids as string[]
          }
          return a.session_id ? [a.session_id] : []
        })()
    setBuilderSessionIds(linked)
    setBuilderSessionId(linked[0] ?? a.session_id ?? '')
    if (a.due_date) {
      const d = new Date(a.due_date)
      if (!isNaN(d.getTime())) {
        const hh = String(d.getHours()).padStart(2, '0')
        const mm = String(d.getMinutes()).padStart(2, '0')
        setBuilderDueTime(`${hh}:${mm}`)
        setBuilderDueDate(d.toISOString().slice(0, 10))
      } else {
        setBuilderDueDate('')
        setBuilderDueTime('17:00')
      }
    } else {
      setBuilderDueDate('')
      setBuilderDueTime('17:00')
    }
    const settingsObj = (Array.isArray(a.quiz_data) ? (a.quiz_data as any[]) : []).find(
      (q: any) => q?.type === 'settings' && typeof q?.max_submissions === 'number',
    )
    const existingMax = settingsObj?.max_submissions ?? (a as any)?.max_submissions
    setBuilderMaxSubmissions(typeof existingMax === 'number' && existingMax > 0 ? existingMax : 'unlimited')
    setBuilderGradingStyle(a.grading_type === 'points' ? 'points' : 'mastery')
    setBuilderPoints(a.points || 100)
    setBuilderAllowedMethods((a.submission_types as SubmissionMethodType[]) || ['text_journal'])
    setBuilderInstructions(a.instructions || '')
    setBuilderAllowPeerShowcase(a.allow_peer_showcase ?? false)
    setBuilderTemplateMaterials(a.template_materials || [])
    setBuilderError(null)
    setIsBuilderOpen(true)
  }

  // Open builder to duplicate assignment
  const handleDuplicateAssignment = (a: AssignmentData) => {
    setEditingAssignment(null)
    setBuilderStep(1)
    const isCollab =
      a.submission_types?.includes('real_time_collab') ||
      (a as any).type === 'real_time_collab'
    setBuilderAssignmentType(isCollab ? 'real_time_collab' : 'standard')
    setBuilderTitle(`${a.title} (Copy)`)
    setBuilderSubject(a.subject || 'General')
    setBuilderClassId(a.class_id ?? '')
    const linked = Array.isArray(a.session_ids) && a.session_ids.length > 0
      ? a.session_ids
      : (() => {
          if (Array.isArray(a.quiz_data)) {
            const found = (a.quiz_data as any[]).find(
              (q: any) => q?.type === 'linked_sessions' && Array.isArray(q?.session_ids),
            )
            if (found) return found.session_ids as string[]
          }
          return a.session_id ? [a.session_id] : []
        })()
    setBuilderSessionIds(linked)
    setBuilderSessionId(linked[0] ?? a.session_id ?? '')
    if (a.due_date) {
      const d = new Date(a.due_date)
      if (!isNaN(d.getTime())) {
        const hh = String(d.getHours()).padStart(2, '0')
        const mm = String(d.getMinutes()).padStart(2, '0')
        setBuilderDueTime(`${hh}:${mm}`)
        setBuilderDueDate(d.toISOString().slice(0, 10))
      } else {
        setBuilderDueDate('')
        setBuilderDueTime('17:00')
      }
    } else {
      setBuilderDueDate('')
      setBuilderDueTime('17:00')
    }
    const settingsObj = (Array.isArray(a.quiz_data) ? (a.quiz_data as any[]) : []).find(
      (q: any) => q?.type === 'settings' && typeof q?.max_submissions === 'number',
    )
    const existingMax = settingsObj?.max_submissions ?? (a as any)?.max_submissions
    setBuilderMaxSubmissions(typeof existingMax === 'number' && existingMax > 0 ? existingMax : 'unlimited')
    setBuilderGradingStyle(a.grading_type === 'points' ? 'points' : 'mastery')
    setBuilderPoints(a.points || 100)
    setBuilderAllowedMethods((a.submission_types as SubmissionMethodType[]) || ['text_journal'])
    setBuilderInstructions(a.instructions || '')
    setBuilderAllowPeerShowcase(a.allow_peer_showcase ?? false)
    setBuilderTemplateMaterials(a.template_materials || [])
    setBuilderError(null)
    setIsBuilderOpen(true)
  }

  const handleToggleMethod = (methodId: SubmissionMethodType) => {
    if (builderAllowedMethods.includes(methodId)) {
      if (builderAllowedMethods.length > 1) {
        setBuilderAllowedMethods(builderAllowedMethods.filter((m) => m !== methodId))
      }
    } else {
      setBuilderAllowedMethods([...builderAllowedMethods, methodId])
    }
  }

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (builderSubmitting || builderFileUploading) return
    if (!builderTitle.trim()) {
      setBuilderError('Please provide an assignment title.')
      setBuilderStep(1)
      return
    }

    let dueDateIso: string | null = null
    if (builderDueDate) {
      dueDateIso = new Date(`${builderDueDate}T${builderDueTime || '17:00'}:00`).toISOString()
    }

    setBuilderSubmitting(true)
    setBuilderError(null)

    const submissionTypes =
      builderAssignmentType === 'real_time_collab'
        ? ['real_time_collab', 'whiteboard_drawing']
        : builderAllowedMethods

    const primarySessionId = builderSessionIds[0] || builderSessionId || null
    const payload = {
      title: builderTitle.trim(),
      subject: builderSubject.trim() || 'General',
      classId: builderClassId || null,
      sessionId: primarySessionId,
      sessionIds: builderSessionIds,
      session_ids: builderSessionIds,
      instructions: builderInstructions.trim(),
      objectives: [],
      submissionTypes,
      gradingType: builderGradingStyle,
      points: builderGradingStyle === 'points' ? Number(builderPoints) : 100,
      dueDate: dueDateIso,
      status: 'published',
      allowPeerShowcase: builderAssignmentType === 'standard' ? builderAllowPeerShowcase : false,
      templateMaterials: builderTemplateMaterials,
      quizData: (() => {
        const existingQuiz = Array.isArray(editingAssignment?.quiz_data)
          ? (editingAssignment.quiz_data as any[]).filter(
              (q: any) => q?.type !== 'settings' && q?.type !== 'linked_sessions',
            )
          : []
        const clean = [...existingQuiz]
        if (builderMaxSubmissions !== 'unlimited') {
          clean.push({ type: 'settings', max_submissions: Number(builderMaxSubmissions) })
        }
        if (builderSessionIds.length > 0) {
          clean.push({ type: 'linked_sessions', session_ids: builderSessionIds })
        }
        return clean
      })(),
    }

    try {
      if (editingAssignment) {
        const res = await fetch(`/api/assignments/${editingAssignment.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Failed to update assignment')
        const updated = data.assignment
        setAssignments((prev) =>
          prev.map((item) =>
            item.id === updated.id
              ? {
                  ...item,
                  ...updated,
                  className: classes.find((c) => c.id === updated.class_id)?.name ?? 'Class',
                }
              : item,
          ),
        )
      } else {
        const res = await fetch('/api/assignments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Failed to create assignment')
        const created = data.assignment
        setAssignments((prev) => [
          {
            ...created,
            className: classes.find((c) => c.id === created.class_id)?.name ?? 'Class',
            stats: {
              totalStudents: 0,
              submittedCount: 0,
              needsReviewCount: 0,
              approvedCount: 0,
              revisionCount: 0,
            },
          },
          ...prev,
        ])
      }
      setIsBuilderOpen(false)
    } catch (err: unknown) {
      setBuilderError(err instanceof Error ? err.message : 'Error saving assignment')
    } finally {
      setBuilderSubmitting(false)
    }
  }

  const handleArchiveAssignment = async (id: string) => {
    if (!(await confirmDialog({ title: 'Archive this assignment?', description: 'Students will no longer see this assignment.', variant: 'warning', confirmLabel: 'Archive' }))) return
    try {
      const res = await fetch(`/api/assignments/${id}`, { method: 'DELETE' })
      if (res.ok) {
        setAssignments((prev) =>
          prev.map((a) => (a.id === id ? { ...a, status: 'archived' } : a)),
        )
      }
    } catch (err) {
      console.error('Error archiving assignment:', err)
    }
  }

  const handleUnarchiveAssignment = async (id: string) => {
    if (
      !(await confirmDialog({
        title: 'Un-archive this assignment?',
        description: 'This assignment will be restored to active status and visible to students.',
        variant: 'info',
        confirmLabel: 'Un-archive',
      }))
    )
      return
    try {
      const res = await fetch(`/api/assignments/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'published' }),
      })
      if (res.ok) {
        setAssignments((prev) =>
          prev.map((a) => (a.id === id ? { ...a, status: 'published' } : a)),
        )
      }
    } catch (err) {
      console.error('Error un-archiving assignment:', err)
    }
  }

  // Sessions filtered by chosen class in builder, sorted chronologically by starts_at ascending
  const availableSessions = useMemo(() => {
    const list = builderClassId ? sessions.filter((s) => s.class_id === builderClassId) : sessions
    return [...list].sort((a, b) => {
      const timeA = a.starts_at ? new Date(a.starts_at).getTime() : 0
      const timeB = b.starts_at ? new Date(b.starts_at).getTime() : 0
      return timeA - timeB
    })
  }, [sessions, builderClassId])

  // Review Tray Helpers
  const openReviewTray = (assignment: AssignmentData) => {
    setReviewAssignment(assignment)
    setReviewFilter('needs_review')
    setReviewSelectedAttemptIdx(null)
    // Pick first student needing review or first student in class
    const assignmentSubmissions = submissions.filter((s) => s.assignment_id === assignment.id)
    const needsReviewSub = assignmentSubmissions.find((s) => s.status === 'submitted')
    if (needsReviewSub) {
      setSelectedStudentId(needsReviewSub.student_id)
      setGradeMastery(needsReviewSub.mastery_rating)
      setGradeScore(needsReviewSub.score ?? '')
      setGradeFeedback(needsReviewSub.feedback ?? '')
    } else {
      const firstSub = assignmentSubmissions[0]
      if (firstSub) {
        setSelectedStudentId(firstSub.student_id)
        setGradeMastery(firstSub.mastery_rating)
        setGradeScore(firstSub.score ?? '')
        setGradeFeedback(firstSub.feedback ?? '')
      } else {
        setSelectedStudentId(students[0]?.id ?? null)
        setGradeMastery(null)
        setGradeScore('')
        setGradeFeedback('')
      }
    }
  }

  const closeReviewTray = () => {
    setReviewAssignment(null)
    setSelectedStudentId(null)
    setReviewSelectedAttemptIdx(null)
  }

  // Active assignment student roster in Review Tray
  const reviewRoster = useMemo(() => {
    if (!reviewAssignment) return []
    const assignmentClass = classes.find((c) => c.id === reviewAssignment.class_id)
    const classStudentIds = assignmentClass?.student_ids ?? students.map((s) => s.id)
    const assignmentSubmissions = submissions.filter((s) => s.assignment_id === reviewAssignment.id)

    const roster = classStudentIds.map((sId) => {
      const studentObj = students.find((st) => st.id === sId)
      const sub = assignmentSubmissions.find((s) => s.student_id === sId)
      return {
        studentId: sId,
        studentName: studentObj?.name ?? 'Student',
        submission: sub ?? null,
        status: sub ? sub.status : 'not_submitted',
      }
    })

    if (reviewFilter === 'needs_review') {
      return roster.filter((r) => r.status === 'submitted')
    }
    return roster
  }, [reviewAssignment, classes, students, submissions, reviewFilter])

  // When selected student changes in Review Tray
  const activeReviewItem = useMemo(() => {
    if (!reviewAssignment || !selectedStudentId) return null
    const sub = submissions.find(
      (s) => s.assignment_id === reviewAssignment.id && s.student_id === selectedStudentId,
    )
    const st = students.find((s) => s.id === selectedStudentId)
    return {
      studentId: selectedStudentId,
      studentName: st?.name ?? 'Student',
      submission: sub ?? null,
      status: sub ? sub.status : 'not_submitted',
    }
  }, [reviewAssignment, selectedStudentId, submissions, students])

  useEffect(() => {
    setReviewSelectedAttemptIdx(null)
  }, [selectedStudentId])

  const reviewAttempts: any[] = useMemo(() => {
    const atts = activeReviewItem?.submission?.quiz_answers?._attempts
    return Array.isArray(atts) ? atts : []
  }, [activeReviewItem?.submission?.quiz_answers?._attempts])

  const displayedReviewSubmission = useMemo(() => {
    if (!activeReviewItem?.submission) return null
    if (reviewSelectedAttemptIdx !== null && reviewAttempts[reviewSelectedAttemptIdx]) {
      const att = reviewAttempts[reviewSelectedAttemptIdx]
      return {
        ...activeReviewItem.submission,
        submitted_at: att.submitted_at || activeReviewItem.submission.submitted_at,
        response: att.response ?? activeReviewItem.submission.response,
        attachments: att.attachments ?? activeReviewItem.submission.attachments,
        submission_type: att.submission_type || activeReviewItem.submission.submission_type,
        status: att.status || activeReviewItem.submission.status,
        score: att.score ?? activeReviewItem.submission.score,
        mastery_rating: att.mastery_rating ?? activeReviewItem.submission.mastery_rating,
        feedback: att.feedback ?? activeReviewItem.submission.feedback,
        quiz_answers: att.quiz_answers ?? activeReviewItem.submission.quiz_answers,
      }
    }
    return activeReviewItem.submission
  }, [activeReviewItem?.submission, reviewSelectedAttemptIdx, reviewAttempts])

  useEffect(() => {
    if (displayedReviewSubmission) {
      setGradeMastery(displayedReviewSubmission.mastery_rating ?? null)
      setGradeScore(displayedReviewSubmission.score ?? '')
      setGradeFeedback(
        displayedReviewSubmission.feedback ??
        (displayedReviewSubmission as any).notes ??
        (displayedReviewSubmission as any).revision_note ??
        ''
      )
    } else {
      setGradeMastery(null)
      setGradeScore('')
      setGradeFeedback('')
    }
  }, [displayedReviewSubmission])

  // Grade action (Approve or Request Revision)
  const handleGradeSubmission = async (status: 'reviewed' | 'revision_requested') => {
    if (!reviewAssignment || !activeReviewItem?.submission) return
    setGradeSubmitting(true)

    const payload = {
      submissionId: activeReviewItem.submission.id,
      status,
      score: gradeScore !== '' ? Number(gradeScore) : null,
      masteryRating: gradeMastery !== null ? Number(gradeMastery) : null,
      feedback: gradeFeedback.trim() || null,
      revisionNote: status === 'revision_requested' ? gradeFeedback.trim() : null,
    }

    try {
      const res = await fetch(`/api/assignments/${reviewAssignment.id}/submissions`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to grade submission')
      const updatedSub = data.submission

      setSubmissions((prev) =>
        prev.map((s) => (s.id === updatedSub.id ? { ...s, ...updatedSub } : s)),
      )

      // Auto advance to next unreviewed
      const remainingUnreviewed = reviewRoster.filter(
        (r) => r.studentId !== selectedStudentId && r.status === 'submitted',
      )
      if (remainingUnreviewed.length > 0) {
        setSelectedStudentId(remainingUnreviewed[0].studentId)
      }
    } catch (err) {
      console.error('Error grading:', err)
      toast({ title: 'Error', description: err instanceof Error ? err.message : 'Error grading submission', type: 'error' })
    } finally {
      setGradeSubmitting(false)
    }
  }

  // Keyboard navigation for SpeedGrader
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!reviewAssignment || isBuilderOpen) return
      // Ignore if typing in text inputs
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return

      if (e.key === 'a' || e.key === 'A') {
        e.preventDefault()
        handleGradeSubmission('reviewed')
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault()
        handleGradeSubmission('revision_requested')
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        const currentIdx = reviewRoster.findIndex((r) => r.studentId === selectedStudentId)
        if (currentIdx < reviewRoster.length - 1) {
          setSelectedStudentId(reviewRoster[currentIdx + 1].studentId)
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        const currentIdx = reviewRoster.findIndex((r) => r.studentId === selectedStudentId)
        if (currentIdx > 0) {
          setSelectedStudentId(reviewRoster[currentIdx - 1].studentId)
        }
      }
    },
    [reviewAssignment, isBuilderOpen, reviewRoster, selectedStudentId],
  )

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  // Student Station Helpers
  const cancelAudioRecording = useCallback(() => {
    if (audioTimerRef.current) {
      clearInterval(audioTimerRef.current)
      audioTimerRef.current = null
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop()
      } catch {
        // ignore
      }
    }
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((t) => t.stop())
      audioStreamRef.current = null
    }
    mediaRecorderRef.current = null
    audioChunksRef.current = []
    setIsRecordingAudio(false)
    setAudioRecordingDuration(0)
  }, [])

  const handleStudentFileUpload = async (file: File, typeLabel?: string) => {
    if (!studentActiveAssignment) return
    if (file.size > 10 * 1024 * 1024) {
      setStudentSubmitError('File is too large. Maximum allowed size is 10 MB.')
      return
    }

    setStudentFileUploading(true)
    setStudentSubmitError(null)

    try {
      const form = new FormData()
      form.set('file', file)
      form.set('assignment_id', studentActiveAssignment.id)
      const res = await fetch('/api/learning-files', { method: 'POST', body: form })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'The file could not be uploaded.')
      const fileId = typeof data.file?.id === 'string' ? data.file.id : ''
      if (!fileId) throw new Error('The uploaded file could not be attached.')

      const fileName = file.name || typeLabel || 'Uploaded File'
      const attachment = {
        name: fileName,
        url: `/api/learning-files/${fileId}?preview=1`,
        size: file.size,
        type: file.type || 'application/octet-stream',
      }
      setStudentAttachmentName(fileName)
      setStudentAttachmentUrl(attachment.url)
      setStudentAttachmentSize(file.size)
      setStudentAttachmentType(attachment.type ?? null)

      if (typeLabel === 'Voice Memo' || attachment.type?.startsWith('audio/')) {
        setStudentVoiceAttachment(attachment)
      } else if (typeLabel === 'Recorded Video' || attachment.type?.startsWith('video/')) {
        setStudentVideoAttachment(attachment)
      } else if (typeLabel === 'Photo Evidence' || attachment.type?.startsWith('image/')) {
        setStudentPhotoAttachment(attachment)
      } else if (typeLabel === 'Whiteboard Drawing') {
        setStudentDrawAttachment(attachment)
      } else {
        setStudentFileAttachment(attachment)
      }
    } catch (err) {
      console.error('File upload error:', err)
      setStudentSubmitError(err instanceof Error ? err.message : 'The file could not be uploaded.')
    } finally {
      setStudentFileUploading(false)
    }
  }

  const startAudioRecording = async () => {
    if (typeof window === 'undefined') return
    if (!navigator.mediaDevices?.getUserMedia) {
      setStudentSubmitError('Audio recording is not supported in this browser.')
      return
    }

    try {
      setStudentSubmitError(null)
      cancelAudioRecording()

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      audioStreamRef.current = stream

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : ''

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      mediaRecorderRef.current = recorder
      audioChunksRef.current = []

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data)
        }
      }

      recorder.onstop = async () => {
        const audioMime = recorder.mimeType || 'audio/webm'
        const ext = audioMime.includes('mp4') ? 'mp4' : 'webm'
        const audioBlob = new Blob(audioChunksRef.current, { type: audioMime })
        audioChunksRef.current = []

        if (audioBlob.size > 0) {
          const previewUrl = URL.createObjectURL(audioBlob)
          setAudioPreviewUrl(previewUrl)
          const audioFile = new File([audioBlob], `voice-memo-${Date.now()}.${ext}`, {
            type: audioMime,
          })
          await handleStudentFileUpload(audioFile, 'Voice Memo')
        }
      }

      recorder.start(250)
      setIsRecordingAudio(true)
      setAudioRecordingDuration(0)

      audioTimerRef.current = setInterval(() => {
        setAudioRecordingDuration((prev) => prev + 1)
      }, 1000)
    } catch (err) {
      console.error('Microphone error:', err)
      setStudentSubmitError('Could not access microphone. Please check your browser permissions.')
      cancelAudioRecording()
    }
  }

  const stopAudioRecording = () => {
    if (audioTimerRef.current) {
      clearInterval(audioTimerRef.current)
      audioTimerRef.current = null
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop()
      } catch {
        // ignore
      }
    }
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((t) => t.stop())
      audioStreamRef.current = null
    }
    setIsRecordingAudio(false)
  }

  const handleRemoveAttachment = () => {
    setStudentAttachmentName('')
    setStudentAttachmentUrl('')
    setStudentAttachmentSize(null)
    setStudentAttachmentType(null)
    if (audioPreviewUrl) {
      try {
        URL.revokeObjectURL(audioPreviewUrl)
      } catch {}
      setAudioPreviewUrl(null)
    }
  }

  useEffect(() => {
    return () => {
      cancelAudioRecording()
      if (audioPreviewUrl) {
        try {
          URL.revokeObjectURL(audioPreviewUrl)
        } catch {}
      }
    }
  }, [cancelAudioRecording, audioPreviewUrl])

  const openStudentStation = (assignment: AssignmentData) => {
    cancelAudioRecording()
    if (audioPreviewUrl) {
      try {
        URL.revokeObjectURL(audioPreviewUrl)
      } catch {}
      setAudioPreviewUrl(null)
    }

    // Direct opening for Real-Time Collab assignments
    if (
      assignment.submission_types?.includes('real_time_collab') ||
      (assignment as any).type === 'real_time_collab'
    ) {
      setStudentActiveAssignment(assignment)
      const template = assignment.template_materials?.[0] || {
        id: 'blank',
        title: 'Blank Canvas',
        url: '',
        type: 'blank',
      }
      setSlateMaterial(template)
      setSlateOpen(true)
      return
    }

    setStudentActiveAssignment(assignment)
    const allowed = (assignment.submission_types as SubmissionMethodType[]) || ['text_journal']
    const hasQuizQuestions = Array.isArray(assignment.quiz_questions) && assignment.quiz_questions.length > 0
    const firstMethod = allowed[0] ?? 'text_journal'
    const defaultMethod = firstMethod === 'live_quiz' && !hasQuizQuestions
      ? (allowed.find((m) => m !== 'live_quiz') ?? 'text_journal')
      : firstMethod
    setStudentSelectedMethod(defaultMethod)

    // Prefill existing submission if any
    const existing = submissions.find((s) => s.assignment_id === assignment.id)
    if (existing) {
      const responseText = existing.response || ''
      let textToSet = responseText
      if (responseText.trim().startsWith('{')) {
        try {
          const v = JSON.parse(responseText)
          if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
            textToSet = ''
          }
        } catch {
          // keep as-is if not valid JSON
        }
      }
      setStudentTextResponse(textToSet)
      setStudentLinkUrl(existing.response?.startsWith('http') ? existing.response : '')

      let voiceAtt: { name: string; url: string; type?: string; size?: number } | null = null
      let videoAtt: { name: string; url: string; type?: string; size?: number } | null = null
      let photoAtt: { name: string; url: string; type?: string; size?: number } | null = null
      let fileAtt: { name: string; url: string; type?: string; size?: number } | null = null
      let drawAtt: { name: string; url: string; type?: string; size?: number } | null = null

      if (Array.isArray(existing.attachments)) {
        for (const att of existing.attachments) {
          const t = (att.type || '').toLowerCase()
          const n = (att.name || '').toLowerCase()
          if (t.startsWith('audio/') || n.includes('voice') || n.includes('audio')) {
            if (!voiceAtt) voiceAtt = att
          } else if (t.startsWith('video/') || n.includes('video')) {
            if (!videoAtt) videoAtt = att
          } else if (t.startsWith('image/') || n.includes('photo')) {
            if (!photoAtt) photoAtt = att
          } else if (n.includes('whiteboard') || n.includes('drawing') || n.includes('slate')) {
            if (!drawAtt) drawAtt = att
          } else {
            if (!fileAtt) fileAtt = att
          }
        }
      }
      setStudentVoiceAttachment(voiceAtt)
      setStudentVideoAttachment(videoAtt)
      setStudentPhotoAttachment(photoAtt)
      setStudentFileAttachment(fileAtt)
      setStudentDrawAttachment(drawAtt)

      if (existing.attachments?.[0]) {
        setStudentAttachmentName(existing.attachments[0].name)
        setStudentAttachmentUrl(existing.attachments[0].url)
        setStudentAttachmentSize(existing.attachments[0].size ?? null)
        setStudentAttachmentType(existing.attachments[0].type ?? null)
      } else {
        setStudentAttachmentName('')
        setStudentAttachmentUrl('')
        setStudentAttachmentSize(null)
        setStudentAttachmentType(null)
      }
      setStudentQuizAnswers(existing.quiz_answers || {})
    } else {
      setStudentTextResponse('')
      setStudentLinkUrl('')
      setStudentVoiceAttachment(null)
      setStudentVideoAttachment(null)
      setStudentPhotoAttachment(null)
      setStudentFileAttachment(null)
      setStudentDrawAttachment(null)
      setStudentAttachmentName('')
      setStudentAttachmentUrl('')
      setStudentAttachmentSize(null)
      setStudentAttachmentType(null)
      setStudentQuizAnswers({})
    }
    setStudentSubmitSuccess(false)
    setStudentSubmitError(null)
  }

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!studentActiveAssignment || !studentProfile || studentPhotoUploading || studentFileUploading) return

    const effectiveMethod = (studentAttachmentUrl && studentSelectedMethod === 'text_journal' && !studentTextResponse.trim())
      ? (studentAttachmentType?.startsWith('image/') || studentAttachmentName?.includes('Photo') ? 'photo_evidence' : 'document_pdf')
      : studentSelectedMethod

    const activeAttachmentUrl =
      effectiveMethod === 'voice_memo'
        ? studentVoiceAttachment?.url || studentAttachmentUrl
        : effectiveMethod === 'recorded_video'
          ? studentVideoAttachment?.url || studentAttachmentUrl
          : effectiveMethod === 'photo_evidence'
            ? studentPhotoAttachment?.url || studentAttachmentUrl
            : effectiveMethod === 'whiteboard_drawing'
              ? studentDrawAttachment?.url || studentAttachmentUrl
              : studentFileAttachment?.url || studentAttachmentUrl

    if (
      !isSubmissionMethodValid(effectiveMethod, {
        attachmentUrl: activeAttachmentUrl,
        linkUrl: studentLinkUrl,
        textResponse: studentTextResponse,
        quizAnswers: studentQuizAnswers,
      })
    ) {
      if (effectiveMethod === 'photo_evidence' || studentSelectedMethod === 'photo_evidence') {
        setStudentSubmitError('Take or choose a photo before you submit your work.')
      } else if (effectiveMethod === 'document_pdf') {
        setStudentSubmitError('Please attach a document or write a response before submitting.')
      } else if (effectiveMethod === 'voice_memo') {
        setStudentSubmitError('Please record or upload an audio memo before submitting.')
      } else if (effectiveMethod === 'recorded_video') {
        setStudentSubmitError('Please upload a video or paste a video link before submitting.')
      } else if (effectiveMethod === 'project_link') {
        setStudentSubmitError('Please provide a valid project link before submitting.')
      } else if (effectiveMethod === 'text_journal') {
        setStudentSubmitError('Please write your journal reflection before submitting.')
      } else if (effectiveMethod === 'whiteboard_drawing') {
        setStudentSubmitError('Please attach your drawing or provide notes before submitting.')
      } else if (effectiveMethod === 'live_quiz') {
        setStudentSubmitError('Please complete the quiz questions or provide your answers before submitting.')
      } else {
        setStudentSubmitError('Please complete your submission before submitting.')
      }
      return
    }

    setStudentSubmitError(null)
    setStudentSubmitting(true)

    const attachments = [
      studentVoiceAttachment,
      studentVideoAttachment,
      studentPhotoAttachment,
      studentFileAttachment,
      studentDrawAttachment,
    ].filter(Boolean) as Array<{ name: string; url: string; size?: number; type?: string }>

    if (attachments.length === 0 && studentAttachmentUrl) {
      attachments.push({
        name: studentAttachmentName || 'Submission File',
        url: studentAttachmentUrl,
        ...(studentAttachmentSize ? { size: studentAttachmentSize } : {}),
        ...(studentAttachmentType
          ? { type: studentAttachmentType }
          : effectiveMethod === 'photo_evidence'
            ? { type: 'image/jpeg' }
            : effectiveMethod === 'voice_memo'
              ? { type: 'audio/webm' }
              : effectiveMethod === 'recorded_video'
                ? { type: 'video/mp4' }
                : effectiveMethod === 'document_pdf'
                  ? { type: 'application/pdf' }
                  : {}),
      })
    }

    if (
      studentLinkUrl.trim() &&
      !attachments.some((a) => a.url === studentLinkUrl.trim() || a.url === autoPrefixUrl(studentLinkUrl))
    ) {
      attachments.push({
        name: effectiveMethod === 'recorded_video' ? 'Video Link' : 'Project Link',
        url: autoPrefixUrl(studentLinkUrl),
        type: effectiveMethod === 'recorded_video' ? 'video/external' : 'external/link',
      })
    }

    const payload = {
      studentId: studentProfile.id,
      submissionType: effectiveMethod,
      response:
        studentTextResponse ||
        (effectiveMethod === 'project_link' ? autoPrefixUrl(studentLinkUrl) : studentLinkUrl) ||
        '',
      attachments,
      quizAnswers: studentQuizAnswers,
    }

    try {
      const res = await fetch(`/api/assignments/${studentActiveAssignment.id}/submissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to submit assignment')
      const savedSub = data.submission

      setSubmissions((prev) => {
        const idx = prev.findIndex((s) => s.assignment_id === savedSub.assignment_id)
        if (idx >= 0) {
          const next = [...prev]
          next[idx] = savedSub
          return next
        }
        return [savedSub, ...prev]
      })

      setStudentSubmitSuccess(true)
      setTimeout(() => {
        setStudentActiveAssignment(null)
        setStudentVoiceAttachment(null)
        setStudentVideoAttachment(null)
        setStudentPhotoAttachment(null)
        setStudentFileAttachment(null)
        setStudentDrawAttachment(null)
        setStudentSubmitSuccess(false)
      }, 1200)
    } catch (err) {
      console.error('Error submitting:', err)
      setStudentSubmitError(
        err instanceof Error ? err.message : 'Your work could not be submitted. Try again.',
      )
    } finally {
      setStudentSubmitting(false)
    }
  }

  const handleAddTemplate = () => {
    const url = builderTplUrl.trim()
    if (!url) return
    const mat = createTemplateMaterial({
      title: builderTplTitle.trim() || undefined,
      url,
      allowCopy: builderTplAllowCopy,
      allowWhiteboardAnnotation: builderTplAllowAnnotate,
    })
    setBuilderTemplateMaterials((prev) => [...prev, mat])
    setBuilderTplUrl('')
    setBuilderTplTitle('')
    setBuilderTplAllowCopy(true)
    setBuilderTplAllowAnnotate(false)
  }

  const handleBuilderFileUpload = async (files: FileList | File[]) => {
    if (builderSubmitting || builderFileUploading || !files.length) return
    const sortedFiles = Array.from(files).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }),
    )
    const materials: TemplateMaterial[] = []
    const errors: string[] = []
    setBuilderFileUploading(true)
    setBuilderError(null)
    try {
      for (const file of sortedFiles) {
        try {
          const form = new FormData()
          form.append('file', file)
          const res = await fetch('/api/learning-files', { method: 'POST', body: form })
          const data = await res.json()
          if (!res.ok) throw new Error(data.error || 'The file could not be uploaded.')
          const fileId = data.file?.id || data.resource?.file_id
          if (!fileId) throw new Error('File upload succeeded but no file ID was returned.')

          const fileName = file.name || data.file?.name || data.resource?.title || 'Uploaded Material'
          const fileUrl = `/api/learning-files/${fileId}?preview=1`
          materials.push(createTemplateMaterial({
            title: fileName,
            url: fileUrl,
            type: detectTemplateType(fileUrl, fileName),
            allowCopy: true,
            allowWhiteboardAnnotation: true,
          }))
        } catch (err) {
          console.error('Error uploading template file:', err)
          const message = err instanceof Error ? err.message : 'The file could not be uploaded.'
          errors.push(sortedFiles.length > 1 ? `${file.name}: ${message}` : message)
        }
      }

      if (materials.length) setBuilderTemplateMaterials((prev) => [...prev, ...materials])
      if (errors.length) setBuilderError(errors.join(' '))
    } finally {
      setBuilderFileUploading(false)
      if (builderFileInputRef.current) {
        builderFileInputRef.current.value = ''
      }
    }
  }

  const handleAssignmentPhoto = async (file: File) => {
    if (!studentActiveAssignment) throw new Error('Open the assignment before taking a photo.')
    setStudentSubmitError(null)
    setStudentPhotoUploading(true)
    try {
      const form = new FormData()
      form.set('file', file)
      form.set('assignment_id', studentActiveAssignment.id)
      const res = await fetch('/api/learning-files', { method: 'POST', body: form })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'The photo could not be uploaded.')
      const fileId = typeof data.file?.id === 'string' ? data.file.id : ''
      if (!fileId) throw new Error('The uploaded photo could not be attached.')
      const photoAtt = {
        name: 'Photo Evidence',
        url: `/api/learning-files/${fileId}?preview=1`,
        size: file.size,
        type: file.type || 'image/jpeg',
      }
      setStudentPhotoAttachment(photoAtt)
      setStudentAttachmentName(photoAtt.name)
      setStudentAttachmentUrl(photoAtt.url)
      setStudentAttachmentSize(file.size)
      setStudentAttachmentType(photoAtt.type)
    } finally {
      setStudentPhotoUploading(false)
    }
  }

  const handleAssignmentVideo = async (file: File) => {
    if (!studentActiveAssignment) throw new Error('Open the assignment before recording a video.')
    setStudentSubmitError(null)
    await handleStudentFileUpload(file, 'Recorded Video')
  }

  const studentPhotoMissing =
    studentSelectedMethod === 'photo_evidence' &&
    !studentPhotoAttachment?.url &&
    !studentAttachmentUrl.trim()

  const liveTplBadge = useMemo(() => {
    if (!builderTplUrl.trim()) return null
    try { new URL(builderTplUrl) } catch { return null }
    const { type } = doctorTemplateUrl(builderTplUrl)
    return getTemplateBadgeInfo(type)
  }, [builderTplUrl])

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      {/* ------------------------------------------------------------- */}
      {/* Header Bar */}
      {/* ------------------------------------------------------------- */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {isStudent ? 'My Assignments' : 'Assignments & Activities'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {isStudent
              ? 'Complete tasks, submit evidence of your learning, and review teacher feedback.'
              : 'Lean operational learning blocks with multimodal evidence and 1-click grading.'}
          </p>
        </div>

        {!isStudent && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleOpenNewBuilder}
              className="inline-flex items-center gap-1.5 rounded-[11px] bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[var(--navy-hover)]"
            >
              <Plus className="h-4 w-4" />
              <span>New Assignment</span>
            </button>
          </div>
        )}
      </div>

      {/* ------------------------------------------------------------- */}
      {/* Search & Filters */}
      {/* ------------------------------------------------------------- */}
      <div className="flex flex-col gap-3 rounded-[13px] border border-slate-200 bg-white p-3 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        {/* Status Dropdown */}
        {!isStudent ? (
          <div className="flex items-center gap-2">
            <select
              value={activeTab}
              onChange={(e) => setActiveTab(e.target.value as 'all' | 'needs_review' | 'active' | 'archived')}
              aria-label="Filter assignments by status"
              className="rounded-[9px] border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs focus:border-slate-400 focus:outline-hidden cursor-pointer"
            >
              <option value="all">All ({tabCounts.all})</option>
              <option value="needs_review">Needs Review ({tabCounts.needsReview})</option>
              <option value="active">Active ({tabCounts.active})</option>
              <option value="archived">Archived ({tabCounts.archived})</option>
            </select>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <span>
              {filteredAssignments.length === 1
                ? '1 Assignment'
                : `${filteredAssignments.length} Assignments`}
            </span>
          </div>
        )}

        {/* Search & Class Dropdown */}
        <div className={isStudent ? 'flex w-full items-center gap-2 sm:w-auto' : 'flex items-center gap-2'}>
          {!isStudent && classes.length > 0 && (
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="rounded-[9px] border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs focus:border-slate-400 focus:outline-hidden"
            >
              <option value="all">All Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          <div className={isStudent ? 'relative w-full sm:w-auto' : 'relative'}>
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search assignments..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`${isStudent ? 'min-h-11 w-full text-base sm:w-56 sm:text-xs' : 'w-44 py-1.5 text-xs sm:w-56'} rounded-[9px] border border-slate-200 bg-slate-50 pr-2.5 pl-9 text-slate-800 placeholder-slate-400 focus:border-slate-400 focus:bg-white focus:outline-hidden`}
            />
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* Assignment Cards List */}
      {/* ------------------------------------------------------------- */}
      {filteredAssignments.length === 0 ? (
        <div className="rounded-[13px] border border-dashed border-slate-200 bg-white p-12 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-slate-300" />
          <h3 className="mt-3 text-sm font-semibold text-slate-900">No assignments found</h3>
          <p className="mt-1 text-xs text-slate-500">
            {isStudent
              ? 'You have no assignments due right now.'
              : 'Create your first assignment with multimodal evidence.'}
          </p>
          {!isStudent && (
            <button
              onClick={handleOpenNewBuilder}
              className="mt-4 inline-flex items-center gap-1.5 rounded-[11px] bg-[var(--navy)] px-3.5 py-2 text-xs font-medium text-white hover:bg-[var(--navy-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Assignment</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredAssignments.map((assignment) => {
            // Find stats or compute
            const subs = submissions.filter((s) => s.assignment_id === assignment.id)
            const classObj = classes.find((c) => c.id === assignment.class_id)
            const totalStudents = classObj?.student_ids?.length || students.length || 0
            const submittedCount = subs.length
            const needsReviewCount = subs.filter((s) => s.status === 'submitted').length
            const approvedCount = subs.filter((s) => s.status === 'reviewed').length
            const revisionCount = subs.filter((s) => s.status === 'revision_requested').length

            // If student, check student's own submission
            const studentSub = isStudent
              ? submissions.find((s) => s.assignment_id === assignment.id)
              : null

            return (
              <div
                key={assignment.id}
                className={`group min-w-0 rounded-[13px] border border-slate-200 bg-white shadow-xs transition-all hover:border-slate-300 hover:shadow-sm ${isStudent ? 'p-3.5 sm:px-4 sm:py-3.5' : 'p-3.5 sm:px-4 sm:py-3.5'}`}
              >
                {/* Top Row: Meta badges and status */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                      {assignment.className || 'Class Assignment'}
                    </span>
                    {assignment.subject && (
                      <span className="text-xs text-slate-400">· {assignment.subject}</span>
                    )}
                    {assignment.grading_type === 'points' && (
                      <span className="text-xs text-slate-400">· {assignment.points || 100} pts</span>
                    )}
                    {isStudent &&
                      (assignment.submission_types?.includes('real_time_collab') ||
                        (assignment as any).type === 'real_time_collab') && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 shadow-2xs">
                        <Zap className="h-3 w-3 fill-amber-500 text-amber-600" />
                        <span>Real-Time Collab</span>
                      </span>
                    )}
                  </div>

                  <div className={`flex items-center gap-2 ${isStudent ? 'w-full flex-col sm:w-auto sm:flex-row' : ''}`}>
                    {/* Teacher Status Pills */}
                    {!isStudent && (
                      <>
                        {approvedCount > 0 && approvedCount === submittedCount ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" /> All Graded ({approvedCount}/{submittedCount})
                          </span>
                        ) : approvedCount > 0 && needsReviewCount > 0 ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> {needsReviewCount} Needs Review · <span className="text-emerald-700 font-bold">{approvedCount} Graded</span>
                          </span>
                        ) : needsReviewCount > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                            {needsReviewCount} Needs Review
                          </span>
                        ) : (
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600">
                            {submittedCount} Submitted
                          </span>
                        )}
                      </>
                    )}

                    {/* Student Status Pills */}
                    {isStudent && (
                      <>
                        {!studentSub && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                            <Circle className="h-3 w-3 text-slate-400" />
                            To Do
                          </span>
                        )}
                        {studentSub?.status === 'submitted' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                            <Clock className="h-3 w-3 text-amber-600" />
                            Submitted (Pending Review)
                          </span>
                        )}
                        {studentSub?.status === 'reviewed' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                            Approved
                            {studentSub.mastery_rating !== null &&
                              ` • Mastery ${studentSub.mastery_rating}/4`}
                            {studentSub.score !== null && ` • ${studentSub.score} pts`}
                          </span>
                        )}
                        {studentSub?.status === 'revision_requested' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-orange-800">
                            <RotateCcw className="h-3 w-3 text-orange-600" />
                            Revision Requested
                          </span>
                        )}
                      </>
                    )}

                    {assignment.due_date && !isNaN(new Date(assignment.due_date).getTime()) && (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {formatDue(assignment.due_date)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Title */}
                <h2 className="mt-1 text-sm sm:text-base font-semibold text-slate-900 group-hover:text-blue-950">
                  {assignment.title}
                </h2>

                {/* Instructions snippet */}
                {assignment.instructions && (
                  <p className="mt-0.5 line-clamp-1 sm:line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {assignment.instructions}
                  </p>
                )}

                {/* Template Materials Pills */}
                {assignment.template_materials && assignment.template_materials.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {assignment.template_materials.map((mat) => {
                      const badge = getTemplateBadgeInfo(mat.type)
                      return (
                        <span
                          key={mat.id}
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 shadow-2xs"
                          title={mat.title}
                        >
                          <span
                            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-xs bg-white text-[9px] font-bold"
                            style={{ color: badge.color }}
                          >
                            {badge.label.slice(0, 2)}
                          </span>
                          <span className="max-w-[150px] truncate sm:max-w-[200px]">{mat.title}</span>
                        </span>
                      )
                    })}
                  </div>
                )}



                {/* Linked Session Indicator */}
                {(() => {
                  const linkedIds: string[] =
                    Array.isArray(assignment.session_ids) && assignment.session_ids.length > 0
                      ? assignment.session_ids
                      : assignment.session_id
                        ? [assignment.session_id]
                        : []
                  if (!linkedIds.length) return null
                  if (linkedIds.length === 1) {
                    const sid = linkedIds[0]
                    const sTitle =
                      sessions.find((s) => s.id === sid)?.title ||
                      assignment.sessionTitle ||
                      'Linked session'
                    return (
                      <Link
                        href={`/sessions?session=${sid}`}
                        className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-800 transition-colors"
                      >
                        <Calendar className="h-3 w-3 text-slate-400" />
                        Session: {sTitle}
                      </Link>
                    )
                  }
                  return (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-slate-500">
                        Linked to {linkedIds.length} sessions:
                      </span>
                      {linkedIds.map((sid) => {
                        const sTitle =
                          sessions.find((s) => s.id === sid)?.title || 'Session'
                        return (
                          <Link
                            key={sid}
                            href={`/sessions?session=${sid}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-800 transition-colors"
                          >
                            <Calendar className="h-2.5 w-2.5 text-slate-400" />
                            {sTitle}
                          </Link>
                        )
                      })}
                    </div>
                  )
                })()}

                {/* Student Revision Notice */}
                {isStudent && studentSub?.status === 'revision_requested' && studentSub.revision_note && (
                  <div className="mt-2 rounded-[9px] border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
                    <span className="font-semibold">Teacher Revision Note: </span>
                    <span>&ldquo;{studentSub.revision_note}&rdquo;</span>
                  </div>
                )}



                {/* Bottom Action Row & Progress Bar */}
                <div className="mt-2.5 flex flex-col gap-2.5 border-t border-slate-100 pt-2.5 sm:flex-row sm:items-center sm:justify-between">
                  {/* Progress bar for teacher */}
                  {!isStudent ? (
                    <div className="flex-1 max-w-md">
                      <div className="flex items-center justify-between text-xs text-slate-500 mb-0.5">
                        <span>
                          {submittedCount}/{totalStudents || submittedCount} Submitted
                        </span>
                        <span>
                          {totalStudents > 0
                            ? `${Math.round((submittedCount / totalStudents) * 100)}%`
                            : ''}
                        </span>
                      </div>
                      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="bg-emerald-500 transition-all"
                          style={{
                            width: `${
                              totalStudents > 0 ? (approvedCount / totalStudents) * 100 : 0
                            }%`,
                          }}
                        />
                        <div
                          className="bg-amber-500 transition-all"
                          style={{
                            width: `${
                              totalStudents > 0 ? (needsReviewCount / totalStudents) * 100 : 0
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  ) : studentSub?.submitted_at ? (
                    <div className="text-xs text-slate-500">
                      {`Handed in ${new Date(studentSub.submitted_at).toLocaleDateString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}`}
                    </div>
                  ) : (
                    <div />
                  )}

                  {/* Action buttons */}
                  <div className="flex items-center gap-2">
                    {assignment.allow_peer_showcase && (
                      <button
                        type="button"
                        onClick={() => setShowcaseAssignment(assignment)}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-[11px] border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 ${isStudent ? 'min-h-11 w-full sm:w-auto' : ''}`}
                        title="Peer Showcase Gallery"
                      >
                        <Globe className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Peer Showcase</span>
                      </button>
                    )}
                    {!isStudent ? (
                      <>
                        <button
                          onClick={() => handleOpenEditBuilder(assignment)}
                          title="Edit Assignment"
                          aria-label="Edit Assignment"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDuplicateAssignment(assignment)}
                          title="Duplicate Assignment"
                          aria-label="Duplicate Assignment"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        {assignment.status !== 'archived' ? (
                          <button
                            onClick={() => handleArchiveAssignment(assignment.id)}
                            title="Archive"
                            aria-label="Archive"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleUnarchiveAssignment(assignment.id)}
                            title="Un-archive assignment"
                            aria-label="Un-archive assignment"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 hover:border-emerald-300 transition-colors shadow-2xs"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Un-archive</span>
                          </button>
                        )}
                        {(assignment.submission_types?.includes('real_time_collab') ||
                          (assignment as any).type === 'real_time_collab') && (
                          <button
                            type="button"
                            onClick={() => handleOpenCollabGrid(assignment)}
                            className="inline-flex items-center gap-1.5 rounded-[11px] bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-amber-600 transition-colors cursor-pointer"
                            title="Real-Time Collab Grid"
                          >
                            <Zap className="h-3.5 w-3.5 fill-white" />
                            <span>Live Collab Grid</span>
                          </button>
                        )}
                        <button
                          onClick={() => openReviewTray(assignment)}
                          className="inline-flex items-center gap-1.5 rounded-[11px] bg-[var(--navy)] px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-[var(--navy-hover)]"
                        >
                          <span>Review Submissions</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (() => {
                      const settingsObj = (Array.isArray(assignment.quiz_data) ? (assignment.quiz_data as any[]) : []).find(
                        (q: any) => q?.type === 'settings' && typeof q?.max_submissions === 'number'
                      )
                      const cardMaxSubmissions = settingsObj?.max_submissions ?? (assignment as any)?.max_submissions ?? null
                      const cardAttemptsCount = Array.isArray(studentSub?.quiz_answers?._attempts)
                        ? studentSub.quiz_answers._attempts.length
                        : (studentSub && studentSub.status !== 'draft' ? 1 : 0)

                      const isCardSubLimitReached = Boolean(
                        typeof cardMaxSubmissions === 'number' &&
                        cardMaxSubmissions > 0 &&
                        cardAttemptsCount >= cardMaxSubmissions &&
                        studentSub &&
                        studentSub.status !== 'draft'
                      )

                      return (
                        <button
                          onClick={() => openStudentStation(assignment)}
                          className={`inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[11px] px-3.5 py-2 text-sm font-semibold text-white shadow-2xs sm:w-auto sm:text-xs ${
                            isCardSubLimitReached || studentSub?.status === 'reviewed'
                              ? 'bg-slate-800 hover:bg-slate-900'
                              : studentSub?.status === 'revision_requested'
                              ? 'bg-amber-600 hover:bg-amber-700'
                              : studentSub
                              ? 'bg-slate-800 hover:bg-slate-900'
                              : 'bg-[var(--navy)] hover:bg-[var(--navy-hover)]'
                          }`}
                        >
                          <span>
                            {isCardSubLimitReached
                              ? 'View Submission'
                              : studentSub?.status === 'revision_requested'
                              ? 'Resubmit Work'
                              : (assignment.submission_types?.includes('real_time_collab') || (assignment as any).type === 'real_time_collab')
                              ? studentSub?.status === 'submitted'
                                ? 'View Submitted Slate'
                                : studentSub
                                ? 'Resume Live Slate'
                                : 'Open Live Slate'
                              : studentSub
                              ? 'View Submission'
                              : 'Submit Assignment'}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )
                    })()}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* Slide-over Drawer / Modal: "+ New Assignment" Builder (2-Step Flow) */}
      {/* ------------------------------------------------------------- */}
      {isBuilderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto animate-fade-in">
          <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  {editingAssignment ? 'Edit Assignment' : 'New Assignment'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsBuilderOpen(false)}
                disabled={builderFileUploading}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 2-Step Tabs Header */}
            <div className="flex border-b border-slate-200 bg-slate-50/50 px-6 pt-2">
              <button
                type="button"
                onClick={() => setBuilderStep(1)}
                className={`flex items-center gap-2 border-b-2 px-3 py-2 text-xs font-bold transition-all ${
                  builderStep === 1
                    ? 'border-[var(--navy)] text-[var(--navy)]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] ${
                    builderStep === 1 ? 'bg-[var(--navy)] text-white' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  1
                </span>
                <span>Core Details</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!builderTitle.trim()) {
                    setBuilderError('Please provide an assignment title before proceeding.')
                    return
                  }
                  setBuilderError(null)
                  setBuilderStep(2)
                }}
                className={`flex items-center gap-2 border-b-2 px-3 py-2 text-xs font-bold transition-all ${
                  builderStep === 2
                    ? 'border-[var(--navy)] text-[var(--navy)]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] ${
                    builderStep === 2 ? 'bg-[var(--navy)] text-white' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  2
                </span>
                <span>Content & Materials</span>
              </button>
            </div>

            {/* Form Body */}
            <form onSubmit={handleSaveAssignment} className="flex flex-1 flex-col overflow-hidden">
              <div role="status" className="sr-only">{builderFileUploading ? 'Uploading files…' : ''}</div>
              <div className="flex-1 space-y-5 overflow-y-auto p-6">
                {builderError && (
                  <div role="alert" className="rounded-[11px] border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                    {builderError}
                  </div>
                )}

                {/* STEP 1: CORE DETAILS */}
                {builderStep === 1 && (
                  <div className="space-y-5">
                    {/* Title */}
                    <div>
                      <label className="block text-xs font-bold tracking-wider text-slate-700 uppercase">
                        Assignment Title
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Kinetic Energy Rube Goldberg Analysis"
                        value={builderTitle}
                        onChange={(e) => setBuilderTitle(e.target.value)}
                        className="mt-1.5 w-full rounded-[11px] border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                      />
                    </div>

                    {/* Assignment Type Toggle: Standard vs Real-Time Collab */}
                    <div>
                      <label className="block text-xs font-bold tracking-wider text-slate-700 uppercase">
                        Assignment Type
                      </label>
                      <div className="mt-1.5 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setBuilderAssignmentType('standard')}
                          className={`rounded-[11px] border p-3 text-left transition-all ${
                            builderAssignmentType === 'standard'
                              ? 'border-[var(--navy)] bg-slate-50 font-semibold text-slate-900 shadow-2xs'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <div className="text-xs font-bold text-slate-900">Standard Assignment</div>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                            Student submissions via files, links, or text
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => setBuilderAssignmentType('real_time_collab')}
                          className={`rounded-[11px] border p-3 text-left transition-all ${
                            builderAssignmentType === 'real_time_collab'
                              ? 'border-amber-400 bg-amber-50/70 font-semibold text-amber-950 shadow-2xs ring-1 ring-amber-400'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                            <Zap className="h-3.5 w-3.5 fill-amber-500 text-amber-600" />
                            <span>Real-Time Collab</span>
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-amber-800/80">
                            Interactive canvas synced live to your dashboard
                          </p>
                        </button>
                      </div>
                    </div>

                    {/* Class & Session (2-column grid) */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-bold tracking-wider text-slate-700 uppercase">
                          Class
                        </label>
                        <select
                          value={builderClassId}
                          onChange={(e) => {
                            setBuilderClassId(e.target.value)
                            setBuilderSessionId('')
                          }}
                          className="mt-1.5 w-full rounded-[11px] border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-slate-400 focus:outline-hidden"
                        >
                          <option value="">School-Wide (All Classes)</option>
                          {classes.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <div className="flex items-center justify-between">
                          <label className="block text-xs font-bold tracking-wider text-slate-700 uppercase">
                            Link Sessions (Optional)
                          </label>
                          {builderSessionIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setBuilderSessionIds([])
                                setBuilderSessionId('')
                              }}
                              className="text-[11px] font-medium text-slate-500 hover:text-rose-600 transition-colors"
                            >
                              Clear ({builderSessionIds.length})
                            </button>
                          )}
                        </div>
                        {availableSessions.length === 0 ? (
                          <p className="mt-1.5 text-xs text-slate-400">No sessions scheduled for this class.</p>
                        ) : (
                          <div className="mt-1.5 max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5 space-y-1">
                            {availableSessions.map((s) => {
                              const isSelected = builderSessionIds.includes(s.id)
                              return (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => {
                                    const next = isSelected
                                      ? builderSessionIds.filter((id) => id !== s.id)
                                      : [...builderSessionIds, s.id]
                                    setBuilderSessionIds(next)
                                    setBuilderSessionId(next[0] || '')
                                  }}
                                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                                    isSelected
                                      ? 'bg-indigo-50 border border-indigo-200 text-indigo-900 font-medium'
                                      : 'hover:bg-slate-50 text-slate-700 border border-transparent'
                                  }`}
                                >
                                  <span className="truncate pr-2">{s.title}</span>
                                  <span className="shrink-0 flex items-center gap-1.5 text-[11px] text-slate-400">
                                    {formatSessionDateTime(s.starts_at, s.ends_at)}
                                    {isSelected ? (
                                      <Check className="h-3.5 w-3.5 text-indigo-600" />
                                    ) : (
                                      <span className="h-3.5 w-3.5 rounded border border-slate-300 inline-block" />
                                    )}
                                  </span>
                                </button>
                              )
                            })}
                          </div>
                        )}
                        <p className="mt-1 text-[11px] text-slate-400">
                          Select one or more sessions to link this assignment across multi-day units.
                        </p>
                      </div>
                    </div>

                    {/* Subject & Due Date (2-column grid) */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-bold tracking-wider text-slate-700 uppercase">
                          Subject
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Science, Math, Humanities"
                          value={builderSubject}
                          onChange={(e) => setBuilderSubject(e.target.value)}
                          className="mt-1.5 w-full rounded-[11px] border border-slate-200 px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold tracking-wider text-slate-700 uppercase">
                          Due Date & Time
                        </label>
                        <div className="mt-1.5 flex items-center gap-2">
                          <DatePicker
                            value={builderDueDate}
                            onChange={(val) => setBuilderDueDate(val)}
                            placeholder="Select due date..."
                            align="right"
                            className="flex-1"
                          />
                          <TimeDropdown
                            value={builderDueTime}
                            onChange={(val) => setBuilderDueTime(val)}
                            className="w-36 shrink-0 sm:w-40"
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400">Specify deadline date and exact time (e.g. 5:00 PM).</p>
                      </div>
                    </div>

                    {/* Grading Scale */}
                    <div>
                      <label className="block text-xs font-bold tracking-wider text-slate-700 uppercase">
                        Grading Scale
                      </label>
                      <div className="mt-1.5 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setBuilderGradingStyle('mastery')}
                          className={`rounded-[11px] border p-2.5 text-left text-xs transition-all ${
                            builderGradingStyle === 'mastery'
                              ? 'border-[var(--navy)] bg-slate-50 font-semibold text-slate-900'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <div className="font-semibold">0-4 Mastery Scale</div>
                          <div className="text-[11px] text-slate-500">Beginning to Exemplary</div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setBuilderGradingStyle('points')}
                          className={`rounded-[11px] border p-2.5 text-left text-xs transition-all ${
                            builderGradingStyle === 'points'
                              ? 'border-[var(--navy)] bg-slate-50 font-semibold text-slate-900'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <div className="font-semibold">Points Scoring</div>
                          <div className="text-[11px] text-slate-500">e.g. 100 points scale</div>
                        </button>
                      </div>
                      {builderGradingStyle === 'points' && (
                        <div className="mt-2 flex items-center gap-2">
                          <span className="text-xs text-slate-600">Max Points:</span>
                          <input
                            type="number"
                            min={1}
                            max={1000}
                            value={builderPoints}
                            onChange={(e) => setBuilderPoints(Number(e.target.value) || 100)}
                            className="w-20 rounded-[9px] border border-slate-200 px-2 py-1 text-xs text-slate-800 focus:border-slate-400 focus:outline-hidden"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* STEP 2: CONTENT & MATERIALS */}
                {builderStep === 2 && (
                  <div className="space-y-5">
                    {/* Real-Time Collab Slate Note */}
                    {builderAssignmentType === 'real_time_collab' && (
                      <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-900">
                        <Zap className="h-3.5 w-3.5 shrink-0 fill-amber-500 text-amber-600" />
                        <span>Students draw on this canvas (or a blank canvas if no worksheet is attached). Progress syncs live.</span>
                      </div>
                    )}

                    {/* Instructions / Prompt */}
                    <div>
                      <label className="block text-xs font-bold tracking-wider text-slate-700 uppercase">
                        Instructions / Prompt
                      </label>
                      <textarea
                        rows={4}
                        placeholder="Outline the steps, questions, or requirements for this assignment..."
                        value={builderInstructions}
                        onChange={(e) => setBuilderInstructions(e.target.value)}
                        className="mt-1.5 w-full rounded-[11px] border border-slate-200 px-3.5 py-2 text-xs leading-relaxed text-slate-900 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                      />
                    </div>

                    {/* Worksheet & Template Materials */}
                    <div>
                      <label className="block text-xs font-bold tracking-wider text-slate-700 uppercase">
                        Worksheet & Template Materials
                      </label>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Attach Google Slides, Docs, Sheets, PDFs, or images. Students can annotate directly on the canvas.
                      </p>

                      {/* File upload */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <input
                          type="file"
                          ref={builderFileInputRef}
                          multiple
                          disabled={builderSubmitting || builderFileUploading}
                          accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.png,.jpg,.jpeg,.webp,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.ms-powerpoint"
                          className="hidden"
                          onChange={(e) => {
                            const files = e.currentTarget.files
                            if (files?.length) void handleBuilderFileUpload(files)
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => builderFileInputRef.current?.click()}
                          disabled={builderSubmitting || builderFileUploading}
                          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-[11px] bg-[var(--navy)] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[var(--navy-hover)] disabled:opacity-50 cursor-pointer"
                        >
                          {builderFileUploading ? (
                            <>
                              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                              <span>Uploading files…</span>
                            </>
                          ) : (
                            <>
                              <Paperclip className="h-3.5 w-3.5" />
                              <span>Upload files</span>
                            </>
                          )}
                        </button>
                        <span className="text-[11px] text-slate-400">or paste a link below</span>
                      </div>

                      {/* URL + live badge */}
                      <div className="mt-2.5 flex items-center gap-2">
                        <div className="relative flex-1">
                          <input
                            type="url"
                            placeholder="Paste Google Slides, Doc, Sheet, PDF or image URL…"
                            value={builderTplUrl}
                            onChange={(e) => setBuilderTplUrl(e.target.value)}
                            className="w-full rounded-[11px] border border-slate-200 px-3.5 py-2 pr-28 text-xs text-slate-900 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                          />
                          {liveTplBadge && (
                            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                              {liveTplBadge.label}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-2 flex gap-2">
                        <input
                          type="text"
                          placeholder="Title (optional — auto-fills)"
                          value={builderTplTitle}
                          onChange={(e) => setBuilderTplTitle(e.target.value)}
                          className="flex-1 rounded-[11px] border border-slate-200 px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                        />
                        <button
                          type="button"
                          onClick={handleAddTemplate}
                          disabled={!builderTplUrl.trim()}
                          className="rounded-[11px] border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                        >
                          Add
                        </button>
                      </div>

                      {/* Toggles */}
                      <div className="mt-2.5 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setBuilderTplAllowCopy((v) => !v)}
                          className={`flex items-center gap-2 rounded-[11px] border p-2.5 text-left text-xs transition-all ${builderTplAllowCopy ? 'border-[var(--navy)] bg-slate-50 font-semibold text-slate-900' : 'border-slate-200 text-slate-500'}`}
                        >
                          <CopyIcon className="h-4 w-4 shrink-0 text-blue-500" />
                          <span>Make a copy for each student</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setBuilderTplAllowAnnotate((v) => !v)}
                          className={`flex items-center gap-2 rounded-[11px] border p-2.5 text-left text-xs transition-all ${builderTplAllowAnnotate ? 'border-[var(--navy)] bg-slate-50 font-semibold text-slate-900' : 'border-slate-200 text-slate-500'}`}
                        >
                          <PenLine className="h-4 w-4 shrink-0 text-purple-500" />
                          <span>Allow Whiteboard Annotation</span>
                        </button>
                      </div>

                      {/* Attached template list */}
                      {builderTemplateMaterials.length > 0 && (
                        <div className="mt-3 space-y-1.5">
                          {builderTemplateMaterials.map((mat) => {
                            const badge = getTemplateBadgeInfo(mat.type)
                            return (
                              <div key={mat.id} className="flex items-center gap-2 rounded-[11px] border border-slate-200 bg-slate-50 px-3 py-2">
                                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white text-xs font-bold" style={{ color: badge.color }}>
                                  {badge.label.slice(0, 2)}
                                </span>
                                <span className="flex-1 truncate text-xs font-medium text-slate-800">{mat.title}</span>
                                <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-500">{badge.label}</span>
                                {mat.allow_copy && <CopyIcon className="h-3.5 w-3.5 shrink-0 text-blue-400" aria-label="Copy per student" />}
                                {mat.allow_whiteboard_annotation && <PenLine className="h-3.5 w-3.5 shrink-0 text-purple-400" aria-label="Whiteboard annotation" />}
                                <button
                                  type="button"
                                  onClick={() => setBuilderTemplateMaterials((prev) => prev.filter((m) => m.id !== mat.id))}
                                  className="ml-1 rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    {/* Peer Showcase Toggle (Standard assignments only) */}
                    {builderAssignmentType === 'standard' && (
                      <div className="rounded-[11px] border border-slate-200 bg-slate-50/70 p-3.5">
                        <label className="flex items-start gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={builderAllowPeerShowcase}
                            onChange={(e) => setBuilderAllowPeerShowcase(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[var(--navy)] focus:ring-[var(--navy)]"
                          />
                          <div>
                            <span className="text-xs font-bold text-slate-900">
                              Enable Peer Showcase & Community Gallery
                            </span>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                              When enabled, students can view classmates&apos; submissions in the gallery after submitting.
                            </p>
                          </div>
                        </label>
                      </div>
                    )}

                    {/* Allowed Submission Methods Grid (Standard only) */}
                    {builderAssignmentType === 'standard' && (
                      <div>
                        <label className="block text-xs font-bold tracking-wider text-slate-700 uppercase">
                          Allowed Submission Methods <span className="font-normal text-slate-400">(select 1 or more)</span>
                        </label>
                        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {SUBMISSION_METHODS.map((method) => {
                            const isSelected = builderAllowedMethods.includes(method.id)
                            const Icon = method.icon
                            return (
                              <button
                                key={method.id}
                                type="button"
                                onClick={() => handleToggleMethod(method.id)}
                                className={`flex flex-col items-center justify-center rounded-[11px] border p-2.5 text-center text-xs transition-all ${
                                  isSelected
                                    ? 'border-[var(--navy)] bg-slate-50 font-semibold text-slate-900 shadow-2xs'
                                    : 'border-slate-200 text-slate-500 hover:border-slate-300'
                                }`}
                              >
                                <div className="relative">
                                  <Icon className={`h-5 w-5 ${isSelected ? 'text-slate-900' : 'text-slate-400'}`} />
                                  {isSelected && (
                                    <span className="absolute -top-1 -right-2 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[var(--navy)] text-white">
                                      <Check className="h-2 w-2" />
                                    </span>
                                  )}
                                </div>
                                <span className="mt-1.5 text-[11px] leading-tight">{method.label}</span>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    {/* Submission Attempts Selector */}
                    <div>
                      <label className="block text-xs font-bold tracking-wider text-slate-700 uppercase">
                        Submission Attempts
                      </label>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setBuilderMaxSubmissions('unlimited')}
                          className={`rounded-[11px] border p-2.5 text-left text-xs transition-all ${
                            builderMaxSubmissions === 'unlimited'
                              ? 'border-[var(--navy)] bg-slate-50 font-semibold text-slate-900 shadow-2xs'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <div className="font-semibold">Unlimited Attempts</div>
                          <div className="text-[11px] text-slate-500">Students can resubmit work freely</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (builderMaxSubmissions === 'unlimited') {
                              setBuilderMaxSubmissions(1)
                            }
                          }}
                          className={`rounded-[11px] border p-2.5 text-left text-xs transition-all ${
                            builderMaxSubmissions !== 'unlimited'
                              ? 'border-[var(--navy)] bg-slate-50 font-semibold text-slate-900 shadow-2xs'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <div className="font-semibold">Limit Attempts</div>
                          <div className="text-[11px] text-slate-500">Cap the maximum number of submissions allowed</div>
                        </button>
                      </div>

                      {builderMaxSubmissions !== 'unlimited' && (
                        <div className="mt-2.5 flex items-center gap-2 rounded-[11px] border border-slate-200 bg-slate-50/60 p-2.5">
                          <label htmlFor="builder-attempt-limit" className="text-xs font-medium text-slate-700">
                            Maximum attempts allowed:
                          </label>
                          <select
                            id="builder-attempt-limit"
                            value={builderMaxSubmissions}
                            onChange={(e) => setBuilderMaxSubmissions(Number(e.target.value))}
                            className="h-8 rounded-[9px] border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 shadow-2xs focus:border-[var(--navy)] focus:outline-hidden cursor-pointer"
                          >
                            <option value={1}>1 Attempt (Single attempt only)</option>
                            <option value={2}>2 Attempts</option>
                            <option value={3}>3 Attempts</option>
                            <option value={4}>4 Attempts</option>
                            <option value={5}>5 Attempts</option>
                            <option value={10}>10 Attempts</option>
                            {![1, 2, 3, 4, 5, 10].includes(Number(builderMaxSubmissions)) && (
                              <option value={Number(builderMaxSubmissions)}>
                                {builderMaxSubmissions} Attempts
                              </option>
                            )}
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Sticky Footer */}
              <div className="border-t border-slate-200 bg-white p-4">
                {builderStep === 1 ? (
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setIsBuilderOpen(false)}
                      disabled={builderFileUploading}
                      className="rounded-[11px] border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!builderTitle.trim()) {
                          setBuilderError('Please provide an assignment title.')
                          return
                        }
                        setBuilderError(null)
                        setBuilderStep(2)
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[11px] bg-[var(--navy)] px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[var(--navy-hover)]"
                    >
                      <span>Next: Content & Materials →</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setBuilderStep(1)}
                      className="inline-flex items-center gap-1.5 rounded-[11px] border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <span>← Back</span>
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsBuilderOpen(false)}
                        disabled={builderFileUploading}
                        className="rounded-[11px] border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={builderSubmitting || builderFileUploading}
                        className="rounded-[11px] bg-[var(--navy)] px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[var(--navy-hover)] disabled:opacity-50"
                      >
                        {builderSubmitting
                          ? 'Saving...'
                          : editingAssignment
                          ? editingAssignment.status === 'archived'
                            ? 'Un-archive & Save'
                            : 'Save Changes'
                          : 'Create Assignment'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* Teacher Review & Grading Tray (SpeedGrader Style) */}
      {/* ------------------------------------------------------------- */}
      {reviewAssignment && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/60 backdrop-blur-xs">
          {/* Top Bar */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3.5 shadow-2xs">
            <div className="flex items-center gap-3">
              <button
                onClick={closeReviewTray}
                className="inline-flex items-center gap-1 rounded-[9px] border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
              <div className="h-4 w-px bg-slate-200" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">{reviewAssignment.title}</h2>
                <p className="text-[11px] text-slate-500">
                  {reviewAssignment.className || 'Class'} • {reviewAssignment.subject}
                </p>
              </div>
            </div>

            {/* Mode Switcher: Submissions List vs Live Student Screens */}
            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 shadow-2xs">
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1 text-xs font-semibold text-slate-900 shadow-2xs"
              >
                <FileText className="h-3.5 w-3.5 text-slate-600" />
                <span>Submissions List</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const a = reviewAssignment
                  closeReviewTray()
                  handleOpenCollabGrid(a)
                }}
                className="inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-white/60 transition"
                title="Switch to Live Student Screens"
              >
                <Zap className="h-3.5 w-3.5 fill-amber-500 text-amber-600" />
                <span>Live Student Screens</span>
              </button>
            </div>

            {/* Quick hotkey indicators */}
            <div className="hidden items-center gap-4 text-xs text-slate-400 sm:flex">
              <span>
                Press <kbd className="rounded border bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-700">A</kbd> Approve
              </span>
              <span>
                Press <kbd className="rounded border bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-700">R</kbd> Revision
              </span>
              <span>
                <kbd className="rounded border bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-700">←</kbd> <kbd className="rounded border bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-700">→</kbd> Switch Student
              </span>
            </div>

            <button
              onClick={closeReviewTray}
              className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Split View Content Area */}
          <div className="flex flex-1 overflow-hidden bg-slate-100">
            {/* Left Roster Panel */}
            <div className="flex w-80 flex-col border-r border-slate-200 bg-white">
              {/* Roster Filter */}
              <div className="flex border-b border-slate-200 p-2">
                <button
                  onClick={() => setReviewFilter('needs_review')}
                  className={`flex-1 rounded-[7px] py-1 text-center text-xs font-semibold transition-all ${
                    reviewFilter === 'needs_review'
                      ? 'bg-amber-100 text-amber-900'
                      : 'text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  Needs Review
                </button>
                <button
                  onClick={() => setReviewFilter('all')}
                  className={`flex-1 rounded-[7px] py-1 text-center text-xs font-semibold transition-all ${
                    reviewFilter === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  All Roster
                </button>
              </div>

              {/* Roster Items List */}
              <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                {reviewRoster.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    No submissions in this filter.
                  </div>
                ) : (
                  reviewRoster.map((item) => {
                    const isSelected = item.studentId === selectedStudentId
                    return (
                      <button
                        key={item.studentId}
                        onClick={() => setSelectedStudentId(item.studentId)}
                        className={`flex w-full items-start gap-3 p-3.5 text-left transition-colors ${
                          isSelected ? 'bg-slate-100' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-700">
                          {item.studentName.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <div className="truncate text-xs font-semibold text-slate-900">
                              {item.studentName}
                            </div>
                            {(() => {
                              const attemptsCount = Array.isArray(item.submission?.quiz_answers?._attempts)
                                ? item.submission.quiz_answers._attempts.length
                                : 0
                              if (attemptsCount > 1) {
                                return (
                                  <span className="shrink-0 rounded-full bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                    {attemptsCount} attempts
                                  </span>
                                )
                              }
                              return null
                            })()}
                          </div>
                          <div className="mt-1 flex items-center gap-1.5">
                            {item.status === 'submitted' && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.2 text-[10px] font-semibold text-amber-700">
                                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                Needs Review
                              </span>
                            )}
                            {item.status === 'reviewed' && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                <CheckCircle2 className="h-2.5 w-2.5 text-emerald-600" />
                                <span>
                                  ✓ Graded{item.submission?.mastery_rating !== null && item.submission?.mastery_rating !== undefined ? ` · Level ${item.submission.mastery_rating}` : item.submission?.score !== null && item.submission?.score !== undefined ? ` · ${item.submission.score} pts` : ''}
                                </span>
                              </span>
                            )}
                            {item.status === 'revision_requested' && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.2 text-[10px] font-semibold text-orange-700">
                                <RotateCcw className="h-2.5 w-2.5 text-orange-600" />
                                Revision
                              </span>
                            )}
                            {item.status === 'not_submitted' && (
                              hasActiveDraftSlate(item.submission) ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.2 text-[10px] font-semibold text-blue-700">
                                  <PenLine className="h-2.5 w-2.5 text-blue-600" />
                                  Draft Slate
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400">Not Submitted</span>
                              )
                            )}
                          </div>
                        </div>
                      </button>
                    )
                  })
                )}
              </div>
            </div>

            {/* Right Preview & Rapid Evaluation Panel */}
            <div className="flex flex-1 flex-col overflow-y-auto">
              {!activeReviewItem ? (
                <div className="flex flex-1 items-center justify-center p-12 text-slate-400">
                  Select a student from the roster to evaluate their submission.
                </div>
              ) : !activeReviewItem.submission ? (
                <div className="flex flex-1 flex-col items-center justify-center p-12 text-center text-slate-500">
                  <User className="h-10 w-10 text-slate-300" />
                  <h3 className="mt-3 text-sm font-semibold text-slate-900">
                    {activeReviewItem.studentName}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    This student has not submitted work for this assignment yet.
                  </p>
                </div>
              ) : (
                <div className="flex flex-1 flex-col justify-between p-6">
                  {/* Submission Preview Container */}
                  <div className="space-y-4">
                    {/* Header info */}
                    <div className="space-y-3 rounded-[13px] border border-slate-200 bg-white p-4 shadow-xs">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">
                            {activeReviewItem.studentName}
                          </h3>
                          <p className="text-xs text-slate-500">
                            Submitted on{' '}
                            {displayedReviewSubmission?.submitted_at
                              ? new Date(displayedReviewSubmission.submitted_at).toLocaleString([], {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                })
                              : 'Unknown date'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {reviewAttempts.length > 1 && (
                            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                              {reviewAttempts.length} Total Attempts
                            </span>
                          )}
                          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 uppercase">
                            {(displayedReviewSubmission || activeReviewItem.submission).submission_type.replace('_', ' ')}
                          </span>
                        </div>
                      </div>

                      {/* Multi-attempt selector pills */}
                      {reviewAttempts.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                          <span className="text-[11px] font-semibold text-slate-500">Submission Attempts:</span>
                          <div className="flex flex-wrap gap-1.5">
                            {reviewAttempts.map((att: any, idx: number) => {
                              const isSelected =
                                reviewSelectedAttemptIdx === idx ||
                                (reviewSelectedAttemptIdx === null && idx === reviewAttempts.length - 1)
                              const isLatest = idx === reviewAttempts.length - 1
                              const timeFormatted = att.submitted_at
                                ? new Date(att.submitted_at).toLocaleString([], {
                                    month: 'short',
                                    day: 'numeric',
                                    hour: 'numeric',
                                    minute: '2-digit',
                                  })
                                : `Attempt ${att.attempt_number || idx + 1}`

                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => setReviewSelectedAttemptIdx(idx)}
                                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                                    isSelected
                                      ? 'bg-slate-900 text-white shadow-2xs'
                                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200/60'
                                  }`}
                                >
                                  <span>Attempt {att.attempt_number || idx + 1}</span>
                                  <span className={isSelected ? 'text-slate-300' : 'text-slate-400'}>
                                    • {timeFormatted}
                                  </span>
                                  {isLatest && (
                                    <span
                                      className={`rounded-sm px-1 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                                        isSelected ? 'bg-slate-800 text-slate-200' : 'bg-slate-200 text-slate-600'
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
                    </div>

                    {/* Artifact Viewer based on submission_type */}
                    {(() => {
                      const sub = displayedReviewSubmission || activeReviewItem.submission
                      const videoAttachment = sub.attachments?.find((a: any) =>
                        a?.type?.startsWith('video/') || a?.type === 'video/external' || /\.(mp4|webm|mov|ogg)$/i.test(a?.url || '')
                      ) || (sub.submission_type === 'recorded_video' ? sub.attachments?.[0] : null)

                      const photoAttachment = sub.attachments?.find((a: any) =>
                        (a?.type?.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(a?.url || '')) &&
                        !a?.name?.toLowerCase().includes('drawing') &&
                        !a?.name?.toLowerCase().includes('whiteboard')
                      ) || (sub.submission_type === 'photo_evidence' ? sub.attachments?.[0] : null)

                      const drawAttachment = sub.attachments?.find((a: any) =>
                        a?.name?.toLowerCase().includes('drawing') || a?.name?.toLowerCase().includes('whiteboard')
                      )
                      const hasBoard =
                        sub.submission_type === 'whiteboard_drawing' ||
                        sub.submission_type === 'draft' ||
                        Boolean(sub.quiz_answers?._board_doc) ||
                        Boolean(drawAttachment)

                      const docAttachment = sub.attachments?.find((a: any) =>
                        a?.type?.includes('pdf') ||
                        a?.type?.includes('document') ||
                        /\.(pdf|docx?|pptx?|xlsx?|txt)$/i.test(a?.url || a?.name || '')
                      ) || (sub.submission_type === 'document_pdf' ? sub.attachments?.[0] : null)

                      const voiceAttachment = sub.attachments?.find((a: any) =>
                        a?.type?.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|webm|aac)$/i.test(a?.url || a?.name || '')
                      ) || (sub.submission_type === 'voice_memo' ? sub.attachments?.[0] : null)

                      const projectLinkUrl = sub.submission_type === 'project_link'
                        ? sub.response
                        : sub.attachments?.find((a: any) => a?.type === 'external/link' || (a?.url?.startsWith('http') && a?.name?.includes('Link')))?.url

                      const hasTextResponse = Boolean(
                        sub.response &&
                        sub.submission_type !== 'whiteboard_drawing' &&
                        sub.submission_type !== 'draft' &&
                        sub.response !== projectLinkUrl &&
                        !(
                          (sub.submission_type === 'voice_memo' || voiceAttachment) &&
                          (sub.response.startsWith('http') || sub.response.startsWith('/api/learning-files'))
                        )
                      )

                      return (
                        <div className="rounded-[13px] border border-slate-200 bg-white p-6 shadow-xs space-y-6">
                          {/* Video Preview */}
                          {(sub.submission_type === 'recorded_video' || videoAttachment) && (
                            <div className="space-y-3">
                              {videoAttachment?.url ? (
                                videoAttachment.url.startsWith('http') &&
                                (videoAttachment.type === 'video/external' ||
                                  !videoAttachment.url.includes('/api/learning-files')) ? (
                                  <div className="rounded-[11px] border border-blue-200 bg-blue-50/60 p-4">
                                    <p className="text-xs font-semibold text-blue-900">Submitted Video Link</p>
                                    <a
                                      href={videoAttachment.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline break-all"
                                    >
                                      <span>{videoAttachment.url}</span>
                                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                                    </a>
                                  </div>
                                ) : (
                                  <video
                                    controls
                                    playsInline
                                    src={videoAttachment.url}
                                    className="max-h-96 w-full rounded-[11px] bg-black"
                                  />
                                )
                              ) : (
                                <div className="flex aspect-video w-full items-center justify-center rounded-[11px] bg-slate-900 text-white">
                                  <div className="text-center">
                                    <Play className="mx-auto h-12 w-12 text-white/80" />
                                    <p className="mt-2 text-xs font-medium">Video Recording Preview</p>
                                  </div>
                                </div>
                              )}
                              {videoAttachment?.url && (
                                <a
                                  href={videoAttachment.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                  <span>Open in new tab</span>
                                </a>
                              )}
                            </div>
                          )}

                          {/* Photo Preview */}
                          {(sub.submission_type === 'photo_evidence' || photoAttachment) && (
                            <div className="space-y-3">
                              {photoAttachment?.url ? (
                                <img
                                  src={photoAttachment.url}
                                  alt="Student Photo Evidence"
                                  className="max-h-96 w-auto rounded-[11px] object-contain"
                                />
                              ) : (
                                <div className="flex h-64 items-center justify-center rounded-[11px] bg-slate-100 text-slate-400">
                                  <Camera className="h-8 w-8" />
                                </div>
                              )}
                            </div>
                          )}

                          {/* Whiteboard / Interactive Slate Preview */}
                          {hasBoard && (() => {
                            const snapshotUrl =
                              drawAttachment?.url ||
                              sub.attachments?.[0]?.url ||
                              (sub.quiz_answers?._snapshot_url as string | undefined)
                            const boardDoc = sub.quiz_answers?._board_doc as any
                            const isDraft =
                              activeReviewItem.status === 'not_submitted' ||
                              sub.status === 'draft' ||
                              sub.submission_type === 'draft' ||
                              hasActiveDraftSlate(sub)

                            return (
                              <SpeedGraderSlateReview
                                snapshotUrl={snapshotUrl}
                                boardDoc={boardDoc}
                                isDraft={isDraft}
                                onEnlarge={(url) => setEnlargedImageUrl(url)}
                                onDownload={(url, filename) => void downloadMediaBlob(url, filename)}
                              />
                            )
                          })()}

                          {/* Document PDF Preview */}
                          {(sub.submission_type === 'document_pdf' || docAttachment) && (
                            <div className="flex items-center gap-3 rounded-[11px] border border-slate-200 bg-slate-50 p-4">
                              <FileText className="h-8 w-8 text-blue-600" />
                              <div className="flex-1">
                                <div className="text-xs font-semibold text-slate-800">
                                  {docAttachment?.name || 'Document.pdf'}
                                </div>
                                <div className="text-[11px] text-slate-500">Document Submission</div>
                              </div>
                              {docAttachment?.url && (
                                <a
                                  href={docAttachment.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rounded-[9px] bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                                >
                                  Download
                                </a>
                              )}
                            </div>
                          )}

                          {/* Voice Memo Preview */}
                          {(sub.submission_type === 'voice_memo' || voiceAttachment) && (() => {
                            const audioUrl =
                              voiceAttachment?.url ||
                              (sub.response &&
                              (sub.response.startsWith('http') ||
                                sub.response.startsWith('/api/learning-files'))
                                ? sub.response
                                : null)

                            if (!audioUrl) {
                              return (
                                <div className="flex items-center gap-3 rounded-[11px] border border-slate-200 bg-slate-50 p-4">
                                  <Volume2 className="h-8 w-8 text-slate-400" />
                                  <div className="flex-1">
                                    <div className="text-xs font-semibold text-slate-800">Voice Memo</div>
                                    <div className="text-[11px] text-slate-500">
                                      No audio recording file was attached to this submission.
                                    </div>
                                  </div>
                                </div>
                              )
                            }

                            return (
                              <div className="rounded-[11px] border border-slate-200 bg-slate-50 p-4">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div className="flex items-center gap-3">
                                    <Volume2 className="h-8 w-8 text-indigo-600" />
                                    <div>
                                      <div className="text-xs font-semibold text-slate-800">
                                        {voiceAttachment?.name || 'Voice Memo Recording'}
                                      </div>
                                      <div className="text-[11px] text-slate-500">
                                        Audio Recording
                                        {voiceAttachment?.size ? ` • ${formatBytes(voiceAttachment.size)}` : ''}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => void downloadMediaBlob(audioUrl, voiceAttachment?.name || 'voice-memo.webm')}
                                      className="inline-flex items-center gap-1.5 rounded-[9px] border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
                                    >
                                      <Download className="h-3.5 w-3.5" />
                                      <span>Download</span>
                                    </button>
                                    <a
                                      href={audioUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1.5 rounded-[9px] border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
                                    >
                                      <ExternalLink className="h-3.5 w-3.5" />
                                      <span>Open</span>
                                    </a>
                                  </div>
                                </div>
                                <audio
                                  controls
                                  preload="auto"
                                  playsInline
                                  crossOrigin="anonymous"
                                  className="w-full h-11 rounded-lg mt-3 bg-slate-100"
                                  onError={(e) => {
                                    const el = e.currentTarget
                                    if (!el.dataset.retried) {
                                      el.dataset.retried = '1'
                                      el.load()
                                    }
                                  }}
                                >
                                  <source src={audioUrl} type="audio/webm" />
                                  <source src={audioUrl} type="audio/mp4" />
                                  <source src={audioUrl} />
                                </audio>
                                {audioUrl && (
                                  <a
                                    href={audioUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-700"
                                  >
                                    Audio not playing? Open in new tab
                                  </a>
                                )}
                              </div>
                            )
                          })()}

                          {/* Project Link Preview */}
                          {projectLinkUrl && (
                            <div className="rounded-[11px] border border-slate-200 bg-slate-50 p-4">
                              <div className="text-xs font-semibold text-slate-800">Project URL</div>
                              <a
                                href={projectLinkUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-1 inline-flex items-center gap-1.5 text-xs text-blue-600 hover:underline"
                              >
                                <span>{projectLinkUrl}</span>
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            </div>
                          )}

                          {/* Text Journal or Written Response */}
                          {(sub.submission_type === 'text_journal' || hasTextResponse) && (
                            <div className="prose prose-sm max-w-none text-slate-800">
                              <p className="whitespace-pre-wrap text-sm leading-relaxed">
                                {sub.response}
                              </p>
                            </div>
                          )}
                        </div>
                      )
                    })()}
                  </div>

                  {/* Bottom Rapid Evaluation Bar */}
                  <div className="mt-6 rounded-[13px] border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                    {activeReviewItem.status === 'reviewed' && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          <span className="font-bold">✓ Graded &amp; Approved</span>
                        </div>
                        {(displayedReviewSubmission || activeReviewItem.submission)?.mastery_rating !== null &&
                        (displayedReviewSubmission || activeReviewItem.submission)?.mastery_rating !== undefined ? (
                          <span className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-bold text-emerald-800 shadow-2xs">
                            Level {(displayedReviewSubmission || activeReviewItem.submission).mastery_rating}
                            {MASTERY_LEVELS.find((l) => l.score === (displayedReviewSubmission || activeReviewItem.submission)?.mastery_rating)?.label
                              ? ` · ${MASTERY_LEVELS.find((l) => l.score === (displayedReviewSubmission || activeReviewItem.submission)?.mastery_rating)?.label}`
                              : ''}
                          </span>
                        ) : (displayedReviewSubmission || activeReviewItem.submission)?.score !== null &&
                          (displayedReviewSubmission || activeReviewItem.submission)?.score !== undefined ? (
                          <span className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-bold text-emerald-800 shadow-2xs tabular-nums">
                            {(displayedReviewSubmission || activeReviewItem.submission).score} / {reviewAssignment.points || 100} pts
                          </span>
                        ) : null}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      {/* Grading Scale Input */}
                      {reviewAssignment.grading_type === 'mastery' ? (
                        <div>
                          <label className="block text-xs font-bold tracking-wider text-slate-700 uppercase">
                            0-4 Mastery Evaluation
                          </label>
                          <div className="mt-1.5 flex items-center gap-1.5">
                            {MASTERY_LEVELS.map((level) => (
                              <button
                                key={level.score}
                                type="button"
                                onClick={() => setGradeMastery(level.score)}
                                title={level.cue}
                                className={`rounded-[9px] px-3 py-1.5 text-xs font-semibold transition-all ${
                                  gradeMastery === level.score
                                    ? 'bg-[var(--navy)] text-white shadow-xs'
                                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                {level.score} {level.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-xs font-bold tracking-wider text-slate-700 uppercase">
                            Points (Max {reviewAssignment.points || 100})
                          </label>
                          <div className="mt-1.5 flex items-center gap-2">
                            <input
                              type="number"
                              min={0}
                              max={reviewAssignment.points || 100}
                              value={gradeScore}
                              onChange={(e) =>
                                setGradeScore(e.target.value === '' ? '' : Number(e.target.value))
                              }
                              placeholder="Score"
                              className="w-24 rounded-[9px] border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-slate-400 focus:outline-hidden"
                            />
                            <span className="text-xs text-slate-400">
                              / {reviewAssignment.points || 100}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Primary Action Buttons */}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={gradeSubmitting}
                          onClick={() => handleGradeSubmission('revision_requested')}
                          className="rounded-[11px] border border-amber-300 px-4 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                        >
                          Request Revision
                        </button>
                        <button
                          type="button"
                          disabled={gradeSubmitting}
                          onClick={() => handleGradeSubmission('reviewed')}
                          className="inline-flex items-center gap-1.5 rounded-[11px] bg-emerald-600 px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>1-Click Approve</span>
                        </button>
                      </div>
                    </div>

                    {/* Targeted Feedback input */}
                    <div>
                      <input
                        type="text"
                        placeholder="Add targeted feedback note or revision instruction..."
                        value={gradeFeedback}
                        onChange={(e) => setGradeFeedback(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            handleGradeSubmission('reviewed')
                          }
                        }}
                        className="w-full rounded-[11px] border border-slate-200 px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* Student Focused Submission Station */}
      {/* ------------------------------------------------------------- */}
      {studentActiveAssignment && (() => {
        const studentSub = submissions.find((s) => s.assignment_id === studentActiveAssignment.id)
        const isReviewed = studentSub?.status === 'reviewed'
        const isRevisionRequested = studentSub?.status === 'revision_requested'

        const settingsObj = (studentActiveAssignment.quiz_data as any[])?.find(
          (q: any) => q?.type === 'settings' && typeof q?.max_submissions === 'number'
        )
        const maxSubmissions = settingsObj?.max_submissions ?? (studentActiveAssignment as any)?.max_submissions ?? null
        const attemptsCount = Array.isArray(studentSub?.quiz_answers?._attempts)
          ? studentSub.quiz_answers._attempts.length
          : (studentSub && studentSub.status !== 'draft' ? 1 : 0)

        const isSubmissionLimitReached = Boolean(
          typeof maxSubmissions === 'number' &&
          maxSubmissions > 0 &&
          attemptsCount >= maxSubmissions &&
          studentSub &&
          studentSub.status !== 'draft'
        )

        const allowedTypes = Array.isArray(studentActiveAssignment.submission_types) && studentActiveAssignment.submission_types.length > 0 ? (studentActiveAssignment.submission_types as string[]) : ['text_journal', 'document_pdf'];
        const isVideoAllowed = allowedTypes.includes('recorded_video') || allowedTypes.includes('video');
        const isFileAllowed = allowedTypes.includes('document_pdf') || allowedTypes.includes('file') || allowedTypes.includes('document') || allowedTypes.includes('pdf');
        const isPhotoAllowed = allowedTypes.includes('photo_evidence') || allowedTypes.includes('photo') || allowedTypes.includes('image');
        const isLinkAllowed = allowedTypes.includes('project_link') || allowedTypes.includes('link') || allowedTypes.includes('url');
        const isVoiceAllowed = allowedTypes.includes('voice_memo') || allowedTypes.includes('voice') || allowedTypes.includes('audio');
        const isDrawAllowed = allowedTypes.includes('whiteboard_drawing') || allowedTypes.includes('draw');

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:p-4">
            <div className="relative flex h-[100dvh] w-full max-w-2xl flex-col border border-slate-200 bg-white shadow-2xl sm:h-auto sm:max-h-[90vh] sm:rounded-[13px]">
              {/* Header */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4">
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    {studentActiveAssignment.className || 'Class Assignment'} •{' '}
                    {formatDue(studentActiveAssignment.due_date)}
                  </span>
                  <h2 className="break-words text-base font-bold text-slate-900">
                    {studentActiveAssignment.title}
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="Close assignment"
                  onClick={() => setStudentActiveAssignment(null)}
                  disabled={studentPhotoUploading || studentSubmitting}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Submission Body or Graded Review View */}
              {isReviewed && studentSub ? (
                <div className="flex-1 space-y-5 overflow-x-hidden overflow-y-auto p-4 sm:p-6">
                  <AssignmentReview
                    submission={studentSub}
                    assignmentTitle={studentActiveAssignment.title}
                    points={studentActiveAssignment.points}
                  />
                  <div className="flex items-center justify-end pt-2">
                    <button
                      type="button"
                      onClick={() => setStudentActiveAssignment(null)}
                      className="min-h-11 rounded-[11px] bg-[var(--navy)] px-6 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[var(--navy-hover)]"
                    >
                      Close
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleStudentSubmit} className="flex-1 space-y-5 overflow-x-hidden overflow-y-auto p-4 sm:p-6">
                  {isSubmissionLimitReached && (
                    <div className="rounded-[11px] border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-800">
                      Submission limit reached: Maximum {maxSubmissions} {maxSubmissions === 1 ? 'attempt' : 'attempts'} allowed for this assignment.
                    </div>
                  )}
                  {isRevisionRequested && studentSub && (
                    <AssignmentRevisionNotice submission={studentSub} />
                  )}
                  {studentSubmitSuccess && (
                    <div className="rounded-[11px] border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
                      Assignment submitted successfully!
                    </div>
                  )}
              {studentSubmitError && (
                <div role="alert" className="rounded-[11px] border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-800">
                  {studentSubmitError}
                </div>
              )}

              {/* Template Materials Hero Cards */}
              {(() => {
                const materials =
                  studentActiveAssignment.template_materials && studentActiveAssignment.template_materials.length > 0
                    ? studentActiveAssignment.template_materials
                    : ((studentActiveAssignment as any).templateMaterials || [])

                const isRealTimeCollab =
                  studentActiveAssignment.submission_types?.includes('real_time_collab') ||
                  (studentActiveAssignment as any).type === 'real_time_collab'

                if (isRealTimeCollab && materials.length === 0) {
                  return (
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
                        className="h-9 px-3.5 text-xs font-semibold rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 inline-flex items-center gap-1.5 shadow-2xs transition"
                      >
                        <PenLine className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                        {submissions.find(s => s.assignment_id === studentActiveAssignment?.id) ? 'Resume Slate' : 'Start Working on Slate'}
                      </button>
                    </div>
                  )
                }

                return materials.map((mat: TemplateMaterial) => {
                  const badge = getTemplateBadgeInfo(mat.type)
                  const isFile = mat.type === 'pdf' || mat.type === 'image' || mat.type === 'generic' || (mat.type as string) === 'link'
                  const href = mat.doctored_url || mat.url
                  const isUploadedFile = href.startsWith('/api/learning-files/')
                  const fileHref = isUploadedFile ? href.replace(/\?preview=1$/, '') : href
                  const fileAction = isUploadedFile ? 'Download file' : 'Open file'
                  const FileActionIcon = isUploadedFile ? Download : ExternalLink

                  return (
                    <div key={mat.id} className="rounded-[13px] border border-blue-100 bg-gradient-to-br from-blue-50 to-slate-50 p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white shadow-xs text-xs font-bold border border-slate-200" style={{ color: badge.color }}>
                          {badge.label.slice(0, 2)}
                        </span>
                        <span className="text-sm font-bold text-slate-900">{mat.title}</span>
                        <span className="ml-auto rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600">{badge.label}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {(mat.allow_whiteboard_annotation || mat.type === 'pdf' || mat.type === 'image') && (
                          <button
                            type="button"
                            onClick={() => { setSlateMaterial(mat); setSlateOpen(true) }}
                            className="h-9 px-3.5 text-xs font-semibold rounded-lg bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] inline-flex items-center gap-1.5 shadow-2xs transition"
                          >
                            <PenLine className="h-3.5 w-3.5 shrink-0" />
                            {submissions.find(s => s.assignment_id === studentActiveAssignment?.id) ? 'Resume Slate' : 'Start Working on Slate'}
                          </button>
                        )}
                        {isFile ? (
                          <a
                            href={fileHref}
                            target="_blank"
                            rel="noreferrer"
                            download={isUploadedFile || undefined}
                            aria-label={`${fileAction} ${mat.title}`}
                            title={fileAction}
                            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600"
                          >
                            <FileActionIcon aria-hidden="true" className="h-4 w-4" />
                          </a>
                        ) : mat.allow_copy && (
                          <a
                            href={href}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-11 items-center gap-2 rounded-[11px] px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <CopyIcon aria-hidden="true" className="h-4 w-4 shrink-0" />
                            Open my copy
                          </a>
                        )}
                      </div>
                    </div>
                  )
                })
              })()}

              {/* Instructions and Objectives */}
              <div className="rounded-[11px] border border-slate-100 bg-slate-50 p-4">
                <div className="text-xs font-bold text-slate-700 uppercase">Instructions</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-700">
                  {studentActiveAssignment.instructions || 'Follow classroom guidance for this assignment.'}
                </p>

                {studentActiveAssignment.objectives?.length > 0 && (
                  <div className="mt-3 border-t border-slate-200 pt-2.5">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase">Objectives:</div>
                    <ul className="mt-1 list-disc pl-4 text-xs text-slate-600">
                      {studentActiveAssignment.objectives.map((obj, i) => (
                        <li key={i}>{obj}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Quick Response Type Tabs */}
              <div>
                <label className="block text-xs font-bold tracking-wider text-slate-700 uppercase">
                  How do you want to answer?
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={studentPhotoUploading || studentSubmitting}
                    onClick={() => {
                      setStudentSelectedMethod('text_journal')
                      setStudentSubmitError(null)
                    }}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-[11px] border px-4 py-2 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                      studentSelectedMethod === 'text_journal'
                        ? 'border-[var(--navy)] bg-slate-50 font-bold text-slate-900 shadow-2xs'
                        : 'border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <span className="font-serif font-bold text-sm">T</span>
                    <span>Type</span>
                  </button>

                  {isDrawAllowed && (<button
                    type="button"
                    disabled={studentPhotoUploading || studentSubmitting}
                    onClick={() => {
                      setStudentSelectedMethod('whiteboard_drawing')
                      setStudentSubmitError(null)
                    }}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-[11px] border px-4 py-2 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                      studentSelectedMethod === 'whiteboard_drawing'
                        ? 'border-[var(--navy)] bg-slate-50 font-bold text-slate-900 shadow-2xs'
                        : 'border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <PenTool className="h-3.5 w-3.5" />
                    <span>Draw</span>
                  </button>)}

                  {isVoiceAllowed && (<button
                    type="button"
                    disabled={studentPhotoUploading || studentSubmitting}
                    onClick={() => {
                      setStudentSelectedMethod('voice_memo')
                      setStudentSubmitError(null)
                    }}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-[11px] border px-4 py-2 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                      studentSelectedMethod === 'voice_memo'
                        ? 'border-[var(--navy)] bg-slate-50 font-bold text-slate-900 shadow-2xs'
                        : 'border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <Mic className="h-3.5 w-3.5" />
                    <span>Record voice</span>
                  </button>)}

                  {((studentActiveAssignment.quiz_questions && studentActiveAssignment.quiz_questions.length > 0) ||
                    (studentActiveAssignment.submission_types as string[])?.includes('live_quiz')) && (
                    <button
                      type="button"
                      disabled={studentPhotoUploading || studentSubmitting}
                      onClick={() => {
                        setStudentSelectedMethod('live_quiz')
                        setStudentSubmitError(null)
                      }}
                      className={`inline-flex min-h-11 items-center gap-2 rounded-[11px] border px-4 py-2 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                        studentSelectedMethod === 'live_quiz'
                          ? 'border-[var(--navy)] bg-slate-50 font-bold text-slate-900 shadow-2xs'
                          : 'border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>Quiz</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Active Hand-In Work Area */}
              <div className="rounded-[11px] border border-slate-200 bg-white p-4">
                {/* Mode: Type / text_journal */}
                {studentSelectedMethod === 'text_journal' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-700">
                        Written Response / Journal Reflection
                      </label>
                      <div className="text-[11px] font-medium text-slate-400">
                        <span>{studentTextResponse.trim() ? studentTextResponse.trim().split(/\s+/).length : 0} words</span>
                        <span className="mx-1">•</span>
                        <span>{studentTextResponse.length} characters</span>
                      </div>
                    </div>
                    <textarea
                      rows={6}
                      placeholder="Write your response, observations, or reflection here..."
                      value={studentTextResponse}
                      onChange={(e) => setStudentTextResponse(e.target.value)}
                      className="w-full rounded-[9px] border border-slate-200 p-3 text-xs leading-relaxed text-slate-900 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                    />
                  </div>
                )}

                {/* Mode: Draw / whiteboard_drawing */}
                {studentSelectedMethod === 'whiteboard_drawing' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[11px] border border-indigo-100 bg-indigo-50/50 p-3.5">
                      <div>
                        <h4 className="text-xs font-bold text-indigo-900">Interactive Assignment Slate</h4>
                        <p className="mt-0.5 text-[11px] text-indigo-700">
                          Draw, sketch, or annotate directly on your assignment slate. Your drawing autosaves automatically and attaches to this submission.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const template = studentActiveAssignment.template_materials?.[0] || {
                            id: 'blank',
                            title: 'Blank Canvas',
                            url: '',
                            type: 'generic',
                            allow_copy: false,
                            allow_whiteboard_annotation: true,
                          }
                          setSlateMaterial(template)
                          setSlateOpen(true)
                        }}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-[9px] bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
                      >
                        <PenTool className="h-3.5 w-3.5" />
                        <span>{existingSubmission?.quiz_answers?._board_doc ? 'Resume Interactive Slate' : 'Open Interactive Slate'}</span>
                      </button>
                    </div>

                    {!!existingSubmission?.quiz_answers?._board_doc && (
                      <div className="flex items-center justify-between gap-3 rounded-[11px] border border-emerald-200 bg-emerald-50/60 p-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                            <CheckCircle2 className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-xs font-semibold text-slate-800">Interactive Slate Progress Saved</p>
                            <p className="text-[11px] text-emerald-700">Your canvas drawing is saved and attached to this submission.</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const template = studentActiveAssignment.template_materials?.[0] || {
                              id: 'blank',
                              title: 'Blank Canvas',
                              url: '',
                              type: 'generic',
                              allow_copy: false,
                              allow_whiteboard_annotation: true,
                            }
                            setSlateMaterial(template)
                            setSlateOpen(true)
                          }}
                          className="inline-flex items-center gap-1.5 rounded-[8px] border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
                        >
                          <PenTool className="h-3 w-3" />
                          <span>Edit Slate</span>
                        </button>
                      </div>
                    )}

                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        Or attach a photo of physical paper drawing / image file (optional)
                      </label>
                      {(studentDrawAttachment || (studentAttachmentUrl && (studentAttachmentName?.includes('Drawing') || studentAttachmentName?.includes('Whiteboard')))) ? (
                        <div className="flex items-center justify-between gap-3 rounded-[11px] border border-emerald-200 bg-emerald-50/60 p-3">
                          <div className="flex items-center gap-2.5 overflow-hidden">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                              <PenTool className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-slate-800">
                                {studentDrawAttachment?.name || studentAttachmentName || 'Whiteboard Drawing'}
                              </p>
                              <div className="flex items-center gap-2 text-[11px] text-emerald-700">
                                <span>Drawing attached</span>
                                {(studentDrawAttachment?.size || studentAttachmentSize) ? (
                                  <>
                                    <span>•</span>
                                    <span>{formatBytes((studentDrawAttachment?.size || studentAttachmentSize)!)}</span>
                                  </>
                                ) : null}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <a
                              href={studentDrawAttachment?.url || studentAttachmentUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-[8px] border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
                            >
                              <span>Preview</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                            {!isSubmissionLimitReached && (
                              <button
                                type="button"
                                onClick={() => {
                                  setStudentDrawAttachment(null)
                                  if (studentAttachmentUrl === (studentDrawAttachment?.url || studentAttachmentUrl)) {
                                    handleRemoveAttachment()
                                  }
                                }}
                                className="rounded-full p-1.5 text-slate-400 hover:bg-emerald-100 hover:text-slate-600"
                                title="Remove drawing"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[11px] border border-dashed border-slate-300 bg-slate-50/50 p-4 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-800">
                          <Upload className="h-4 w-4 text-slate-500" />
                          <span>
                            {studentFileUploading
                              ? 'Uploading drawing…'
                              : 'Upload Drawing / Whiteboard Image (.png, .jpg, .webp, .pdf)'}
                          </span>
                          <input
                            type="file"
                            accept="image/*,.pdf"
                            className="hidden"
                            disabled={studentFileUploading}
                            onChange={(e) => {
                              const file = e.target.files?.[0]
                              if (file) handleStudentFileUpload(file, 'Whiteboard Drawing')
                            }}
                          />
                        </label>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Diagram Notes / Explanation (Optional)
                      </label>
                      <textarea
                        rows={3}
                        placeholder="Explain your drawing, steps, or design thinking..."
                        value={studentTextResponse}
                        onChange={(e) => setStudentTextResponse(e.target.value)}
                        className="w-full rounded-[9px] border border-slate-200 p-2.5 text-xs text-slate-900 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                      />
                    </div>
                  </div>
                )}

                {/* Mode: Voice / voice_memo */}
                {studentSelectedMethod === 'voice_memo' && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        Voice Memo Recording
                      </label>

                      {isRecordingAudio ? (
                        <div className="flex items-center gap-3 rounded-[11px] border border-rose-200 bg-rose-50 p-4">
                          <div className="flex h-3.5 w-3.5 items-center justify-center">
                            <span className="h-3 w-3 animate-ping rounded-full bg-rose-500 opacity-75" />
                          </div>
                          <div className="flex-1">
                            <p className="text-xs font-semibold text-rose-900">Recording Voice Memo…</p>
                            <p className="text-xs text-rose-700 font-mono mt-0.5">
                              {formatAudioSeconds(audioRecordingDuration)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={stopAudioRecording}
                            className="inline-flex items-center gap-1.5 rounded-[9px] bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                          >
                            <Square className="h-3.5 w-3.5" />
                            <span>Stop Recording</span>
                          </button>
                        </div>
                      ) : (studentVoiceAttachment || (studentAttachmentUrl && (studentAttachmentType?.startsWith('audio/') || studentAttachmentName?.includes('Audio')))) ? (
                        <div className="space-y-2 rounded-[11px] border border-indigo-200 bg-indigo-50/50 p-3">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Volume2 className="h-4 w-4 text-indigo-600" />
                              <span className="text-xs font-semibold text-indigo-900">
                                {studentVoiceAttachment?.name || studentAttachmentName || 'Recorded Audio Memo'}
                              </span>
                              {(studentVoiceAttachment?.size || studentAttachmentSize) ? (
                                <span className="text-[11px] text-indigo-600">
                                  ({formatBytes((studentVoiceAttachment?.size || studentAttachmentSize)!)}
                                </span>
                              ) : null}
                            </div>
                            <div className="flex items-center gap-2">
                              {!isSubmissionLimitReached && (
                                <>
                                  <button
                                    type="button"
                                    onClick={startAudioRecording}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline"
                                  >
                                    <RefreshCw className="h-3 w-3" />
                                    <span>Record again</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setStudentVoiceAttachment(null)
                                      if (studentAttachmentUrl === (studentVoiceAttachment?.url || studentAttachmentUrl)) {
                                        handleRemoveAttachment()
                                      }
                                    }}
                                    className="rounded-full p-1 text-slate-400 hover:bg-indigo-100 hover:text-slate-700"
                                    title="Delete recording"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                          <audio
                            controls
                            preload="auto"
                            playsInline
                            crossOrigin="anonymous"
                            className="w-full h-10 rounded-md"
                            onError={(e) => {
                              const el = e.currentTarget
                              if (!el.dataset.retried) {
                                el.dataset.retried = '1'
                                el.load()
                              }
                            }}
                          >
                            <source src={audioPreviewUrl || studentVoiceAttachment?.url || studentAttachmentUrl} type="audio/webm" />
                            <source src={audioPreviewUrl || studentVoiceAttachment?.url || studentAttachmentUrl} type="audio/mp4" />
                            <source src={audioPreviewUrl || studentVoiceAttachment?.url || studentAttachmentUrl} />
                          </audio>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={startAudioRecording}
                              disabled={studentFileUploading}
                              className="inline-flex min-h-11 items-center gap-2 rounded-[11px] bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
                            >
                              <Mic className="h-4 w-4" />
                              <span>Record Voice Memo</span>
                            </button>
                            <span className="text-xs text-slate-400">or</span>
                            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[11px] border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50">
                              <Upload className="h-4 w-4 text-slate-500" />
                              <span>{studentFileUploading ? 'Uploading audio…' : 'Upload Audio File'}</span>
                              <input
                                type="file"
                                accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg,.aac"
                                className="hidden"
                                disabled={studentFileUploading}
                                onChange={(e) => {
                                  const file = e.target.files?.[0]
                                  if (file) handleStudentFileUpload(file, 'Audio Memo')
                                }}
                              />
                            </label>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Record in your browser or upload an audio recording up to 10MB (.mp3, .wav, .m4a, .webm).
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Voice Memo Notes / Transcript (Optional)
                      </label>
                      <textarea
                        rows={3}
                        placeholder="Add any reflection or notes about your recording..."
                        value={studentTextResponse}
                        onChange={(e) => setStudentTextResponse(e.target.value)}
                        className="w-full rounded-[9px] border border-slate-200 p-2.5 text-xs text-slate-900 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                      />
                    </div>
                  </div>
                )}

                {/* Mode: Quiz / live_quiz */}
                {studentSelectedMethod === 'live_quiz' && (
                  <div className="space-y-4">
                    {studentActiveAssignment.quiz_questions &&
                    Array.isArray(studentActiveAssignment.quiz_questions) &&
                    studentActiveAssignment.quiz_questions.length > 0 ? (
                      <div className="space-y-4">
                        <div className="rounded-[9px] border border-blue-100 bg-blue-50/50 p-3">
                          <p className="text-xs font-semibold text-blue-900">
                            Interactive Quiz Questions
                          </p>
                          <p className="text-[11px] text-blue-700">
                            Answer each question below before submitting your work.
                          </p>
                        </div>
                        {studentActiveAssignment.quiz_questions.map((q: any, qIdx: number) => {
                          const qId = q.id || `q_${qIdx}`
                          const prompt = q.question || q.prompt || `Question ${qIdx + 1}`
                          const options = q.options || q.choices
                          const currentVal = studentQuizAnswers[qId]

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
                                          setStudentQuizAnswers((prev) => ({
                                            ...prev,
                                            [qId]: opt,
                                          }))
                                        }
                                        className="h-3.5 w-3.5 border-slate-300 text-indigo-600 focus:ring-indigo-500"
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
                                    setStudentQuizAnswers((prev) => ({
                                      ...prev,
                                      [qId]: e.target.value,
                                    }))
                                  }
                                  className="w-full rounded-[9px] border border-slate-200 px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                                />
                              )}
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="rounded-[9px] border border-slate-200 bg-slate-50/50 p-3">
                          <p className="text-xs font-semibold text-slate-800">
                            Quiz Response & Answers
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Answer the studio live quiz questions or write your detailed responses below.
                          </p>
                        </div>
                        <textarea
                          rows={6}
                          placeholder="Type your answers to the quiz questions here (e.g. 1. A, 2. C, 3. True)..."
                          value={studentTextResponse}
                          onChange={(e) => setStudentTextResponse(e.target.value)}
                          className="w-full rounded-[9px] border border-slate-200 p-3 text-xs leading-relaxed text-slate-900 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Photo of Physical Work Section */}
              {isPhotoAllowed && (

              <div className="space-y-3 rounded-[12px] border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2">
                  <Camera className="h-4 w-4 text-[var(--navy)]" />
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Photo of physical work
                  </h4>
                </div>
                <CameraSnapshot
                  onUsePhoto={handleAssignmentPhoto}
                  onBusyChange={setStudentPhotoUploading}
                  disabled={studentSubmitting}
                />

                {(studentPhotoAttachment || (studentAttachmentUrl && (studentAttachmentType?.startsWith('image/') || studentAttachmentName?.includes('Photo')))) ? (
                  <div className="flex items-center justify-between gap-3 rounded-[11px] border border-emerald-200 bg-emerald-50/60 p-3">
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-emerald-200 bg-white">
                        <img
                          src={studentPhotoAttachment?.url || studentAttachmentUrl}
                          alt="Photo preview"
                          className="h-full w-full object-cover"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none'
                          }}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-800">
                          {studentPhotoAttachment?.name || studentAttachmentName || 'Photo Evidence'}
                        </p>
                        <p className="text-[11px] text-emerald-700">Photo attached successfully</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href={studentPhotoAttachment?.url || studentAttachmentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-[8px] border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
                      >
                        <span>View</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      {!isSubmissionLimitReached && (
                        <button
                          type="button"
                          onClick={() => {
                            setStudentPhotoAttachment(null)
                            if (studentAttachmentUrl === (studentPhotoAttachment?.url || studentAttachmentUrl)) {
                              handleRemoveAttachment()
                            }
                          }}
                          className="rounded-full p-1.5 text-slate-400 hover:bg-emerald-100 hover:text-slate-600"
                          title="Remove photo"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[11px] border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50">
                    <Upload className="h-4 w-4 text-slate-500" />
                    <span>{studentFileUploading ? 'Uploading photo…' : 'Or upload image from computer'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/heic,image/*"
                      className="hidden"
                      disabled={studentFileUploading || studentPhotoUploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) handleStudentFileUpload(file, 'Photo Evidence')
                      }}
                    />
                  </label>
                </div>

                {studentPhotoMissing && (
                  <p className="text-sm font-medium text-slate-600">
                    Take or choose a photo before you submit your work.
                  </p>
                )}
              </div>)}

              {/* Resources and Files Section */}
              {(isFileAllowed || isVideoAllowed || isLinkAllowed) && (

              <div className="space-y-4 rounded-[12px] border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2">
                  <Folder className="h-4 w-4 text-[var(--navy)]" />
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Resources and files
                  </h4>
                </div>

                {/* Document Attachment card */}
                {(studentFileAttachment || (studentAttachmentUrl &&
                  !studentAttachmentType?.startsWith('image/') &&
                  !studentAttachmentName?.includes('Photo') &&
                  !studentAttachmentType?.startsWith('audio/') &&
                  !studentAttachmentName?.includes('Audio') &&
                  !studentAttachmentType?.startsWith('video/') &&
                  !studentAttachmentName?.includes('Video') &&
                  !studentAttachmentName?.includes('Drawing') &&
                  !studentAttachmentName?.includes('Whiteboard'))) ? (
                  <div className="flex items-center justify-between gap-3 rounded-[11px] border border-emerald-200 bg-emerald-50/60 p-3">
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-800">
                          {studentFileAttachment?.name || studentAttachmentName || 'Attached Document'}
                        </p>
                        <div className="flex items-center gap-2 text-[11px] text-emerald-700">
                          <span>Document attached successfully</span>
                          {(studentFileAttachment?.size || studentAttachmentSize) ? (
                            <>
                              <span>•</span>
                              <span>{formatBytes((studentFileAttachment?.size || studentAttachmentSize)!)}</span>
                            </>
                          ) : null}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href={studentFileAttachment?.url || studentAttachmentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-[8px] border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
                      >
                        <span>Preview</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      {!isSubmissionLimitReached && (
                        <button
                          type="button"
                          onClick={() => {
                            setStudentFileAttachment(null)
                            if (studentAttachmentUrl === (studentFileAttachment?.url || studentAttachmentUrl)) {
                              handleRemoveAttachment()
                            }
                          }}
                          className="rounded-full p-1.5 text-slate-400 hover:bg-emerald-100 hover:text-slate-600"
                          title="Remove document"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : null}

                {/* Video Attachment card */}
                {(studentVideoAttachment || (studentAttachmentUrl &&
                  (studentAttachmentType?.startsWith('video/') || studentAttachmentName?.includes('Video')))) ? (
                  <div className="flex items-center justify-between gap-3 rounded-[11px] border border-emerald-200 bg-emerald-50/60 p-3">
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                        <Video className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-800">
                          {studentVideoAttachment?.name || studentAttachmentName || 'Recorded Video'}
                        </p>
                        <div className="flex items-center gap-2 text-[11px] text-emerald-700">
                          <span>Video attached successfully</span>
                          {(studentVideoAttachment?.size || studentAttachmentSize) ? (
                            <>
                              <span>•</span>
                              <span>{formatBytes((studentVideoAttachment?.size || studentAttachmentSize)!)}</span>
                            </>
                          ) : null}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href={studentVideoAttachment?.url || studentAttachmentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-[8px] border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
                      >
                        <span>Preview</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      {!isSubmissionLimitReached && (
                        <button
                          type="button"
                          onClick={() => {
                            setStudentVideoAttachment(null)
                            if (studentAttachmentUrl === (studentVideoAttachment?.url || studentAttachmentUrl)) {
                              handleRemoveAttachment()
                            }
                          }}
                          className="rounded-full p-1.5 text-slate-400 hover:bg-emerald-100 hover:text-slate-600"
                          title="Remove video"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : null}

                {/* Attach Document / PDF */}
                {isFileAllowed && (

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Attach Document / PDF
                  </label>
                  <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[11px] border border-dashed border-slate-300 bg-slate-50/50 p-4 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-800">
                    <Upload className="h-4 w-4 text-slate-500" />
                    <span>{studentFileUploading ? 'Uploading document…' : 'Attach Document / PDF (up to 10MB)'}</span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.rtf,.pages,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.ms-powerpoint,text/plain"
                      className="hidden"
                      disabled={studentFileUploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) handleStudentFileUpload(file, 'Document')
                      }}
                    />
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Upload PDF, Word document, or text file up to 10MB.
                  </p>
                </div>
                )}

                {/* Video Camera Recorder & Video File */}
                {isVideoAllowed && (

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <label className="block text-xs font-semibold text-slate-700">
                    Record with Camera or Upload Video
                  </label>
                  <VideoCameraRecorder
                    onUseVideo={handleAssignmentVideo}
                    onBusyChange={setStudentFileUploading}
                    disabled={studentSubmitting}
                  />
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[11px] border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50">
                      <Upload className="h-4 w-4 text-slate-500" />
                      <span>{studentFileUploading ? 'Uploading video…' : 'Choose a video file (.mp4, .webm, .mov up to 10MB)'}</span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,video/*"
                        className="hidden"
                        disabled={studentFileUploading || studentSubmitting}
                        onChange={(e) => {
                          const file = e.target.files?.[0]
                          if (file) handleStudentFileUpload(file, 'Recorded Video')
                        }}
                      />
                    </label>
                  </div>
                </div>
                )}

                {/* Project or Video Link */}
                {isLinkAllowed && (

                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <label className="block text-xs font-semibold text-slate-700">
                    Add Web Link or Video Link (YouTube, Loom, Google Drive, Vimeo)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="url"
                      placeholder="https://docs.google.com/..., https://youtube.com/..., or any link"
                      value={studentLinkUrl}
                      onChange={(e) => setStudentLinkUrl(e.target.value)}
                      onBlur={(e) => {
                        if (e.target.value.trim()) setStudentLinkUrl(autoPrefixUrl(e.target.value))
                      }}
                      className="min-h-11 flex-1 rounded-[9px] border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-slate-400 focus:outline-hidden"
                    />
                    {studentLinkUrl.trim() && (
                      <button
                        type="button"
                        onClick={() => window.open(autoPrefixUrl(studentLinkUrl), '_blank', 'noopener,noreferrer')}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-[9px] border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <span>Test Link</span>
                        <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                      </button>
                    )}
                  </div>
                </div>
                )}
              </div>)}



              {/* Action Buttons */}
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-end">
                {studentSubmitError && (
                  <p className="mr-auto text-xs font-semibold text-rose-600 sm:max-w-md">
                    {studentSubmitError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => setStudentActiveAssignment(null)}
                  disabled={studentPhotoUploading || studentSubmitting || studentFileUploading}
                  className="min-h-11 rounded-[11px] border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={studentFileUploading || studentSubmitting || studentPhotoUploading || studentPhotoMissing || isSubmissionLimitReached}
                  className="min-h-11 rounded-[11px] bg-[var(--navy)] px-6 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[var(--navy-hover)] disabled:opacity-50"
                >
                  {isSubmissionLimitReached
                    ? `Submitted (${attemptsCount}/${maxSubmissions} ${maxSubmissions === 1 ? 'Attempt' : 'Attempts'})`
                    : studentFileUploading
                    ? 'Uploading file…'
                    : studentPhotoUploading
                      ? 'Attaching photo…'
                      : studentSubmitting
                        ? 'Submitting…'
                        : 'Submit work'}
                </button>
              </div>
            </form>
              )}
          </div>
        </div>
        )
      })()}

      {/* 1-Click Interactive Student Assignment Slate */}
      {slateOpen && slateMaterial && studentActiveAssignment && (
        <StudentAssignmentSlate
          assignment={studentActiveAssignment}
          templateMaterial={slateMaterial}
          existingDoc={existingSubmission?.quiz_answers?._board_doc || existingSubmission?.response}
          existingSubmission={existingSubmission}
          onClose={() => {
            setSlateOpen(false)
            setSlateMaterial(null)
          }}
          onDraftSaved={(draft) => {
            const saved = draft as SubmissionData
            setSubmissions((previous) => [
              ...previous.filter((submission) => submission.assignment_id !== saved.assignment_id),
              saved.submission_type === 'draft' ? { ...saved, status: 'draft' } : saved,
            ])
          }}
          onSubmitted={(newSub) => {
            setSlateOpen(false)
            setSlateMaterial(null)
            // update local submissions state and refresh if needed
            if (newSub) {
              setSubmissions((prev: any[]) => [
                ...prev.filter((s: any) => s.assignment_id !== studentActiveAssignment.id),
                newSub,
              ])
              setStudentSubmitSuccess(true)
            }
          }}
        />
      )}

      {/* High-res Image Zoom Modal */}
      {enlargedImageUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-4 backdrop-blur-xs"
          onClick={() => setEnlargedImageUrl(null)}
        >
          <div
            className="relative flex max-h-[92vh] max-w-5xl flex-col overflow-hidden rounded-[14px] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 bg-slate-50">
              <span className="text-xs font-bold text-slate-800">Student Annotated Worksheet (High-Res)</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void downloadMediaBlob(enlargedImageUrl!, 'annotated_worksheet.png')}
                  className="inline-flex items-center gap-1 rounded-[9px] bg-[var(--navy)] px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-[var(--navy-hover)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  aria-label="Close enlarged preview"
                  onClick={() => setEnlargedImageUrl(null)}
                  className="rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-slate-100 flex items-center justify-center">
              <img
                src={enlargedImageUrl}
                alt="Enlarged Annotated Worksheet"
                className="max-h-[80vh] w-auto max-w-full rounded-[9px] border border-slate-200 object-contain shadow-sm bg-white"
              />
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
            {/* ------------------------------------------------------------- */}
      {/* Teacher Live Collab Grid Modal & Inspection Drawer */}
      {/* ------------------------------------------------------------- */}
      {collabAssignment && (() => {
        const assignmentClass = classes.find((c) => c.id === collabAssignment.class_id)
        const classStudents = students.filter((s) => !collabAssignment.class_id || !s.classId || s.classId === collabAssignment.class_id)
        const rosterStudents = classStudents.length > 0 ? classStudents : students

        const studentStatusList = rosterStudents.map((student) => {
          const sub = collabSubmissions.find((s) => s.student_id === student.id)
          const boardDoc = sub?.quiz_answers?._board_doc as any
          const snapshotUrl = sub?.attachments?.[0]?.url || (sub?.quiz_answers?._snapshot_url as string | undefined)
          const slideInfo = extractSlateSlideInfo(boardDoc, collabAssignment.template_materials)
          const updatedAt = sub?.quiz_answers?._updated_at
            ? new Date(sub.quiz_answers._updated_at as string).getTime()
            : sub?.submitted_at
            ? new Date(sub.submitted_at).getTime()
            : (sub as any)?.created_at
            ? new Date((sub as any).created_at).getTime()
            : 0
          const isRecent = Date.now() - updatedAt < 60000 && updatedAt > 0
          const strokeCount = slideInfo.totalStrokes || (Array.isArray(boardDoc?.objects) ? boardDoc.objects.length : 0)

          let statusKey: 'active' | 'working' | 'submitted' | 'not_started' = 'not_started'
          let statusLabel = 'Not started'

          if (isRecent) {
            statusKey = 'active'
            statusLabel = 'Active now'
          } else if (sub?.status === 'reviewed') {
            statusKey = 'submitted'
            statusLabel = 'Reviewed'
          } else if (sub?.status === 'submitted') {
            statusKey = 'submitted'
            statusLabel = 'Submitted'
          } else if (sub?.status === 'revision_requested') {
            statusKey = 'working'
            statusLabel = 'Revision Requested'
          } else if (strokeCount > 0 || sub?.status === 'draft' || sub?.submission_type === 'draft') {
            statusKey = 'working'
            statusLabel = 'Working'
          }

          return {
            student,
            sub,
            boardDoc,
            snapshotUrl,
            strokeCount,
            statusKey,
            statusLabel,
            isRecent,
            slideInfo,
          }
        })

        const activeCount = studentStatusList.filter((s) => s.statusKey === 'active').length
        const workingCount = studentStatusList.filter((s) => s.statusKey === 'working').length
        const submittedCount = studentStatusList.filter((s) => s.statusKey === 'submitted').length
        const notStartedCount = studentStatusList.filter((s) => s.statusKey === 'not_started').length

        const filteredStudents = studentStatusList.filter((item) => {
          if (collabFilter !== 'all' && item.statusKey !== collabFilter) return false
          if (collabSearch.trim()) {
            const query = collabSearch.toLowerCase().trim()
            if (!item.student.name.toLowerCase().includes(query)) return false
          }
          return true
        })

        // Inspect student index navigation
        const inspectIndex = collabInspectStudent
          ? filteredStudents.findIndex((s) => s.student.id === collabInspectStudent.id)
          : -1

        return (
          <div className="fixed inset-0 z-50 flex flex-col bg-slate-50 overflow-hidden">
            {/* Top Bar */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3.5 shadow-2xs shrink-0">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={closeCollabGrid}
                  className="inline-flex items-center gap-1 rounded-[9px] border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Back</span>
                </button>
                <div className="h-4 w-px bg-slate-200" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900">{collabAssignment.title}</h2>
                  <p className="text-[11px] text-slate-500">
                    {assignmentClass?.name || 'Class'} • {collabAssignment.subject}
                  </p>
                </div>
              </div>

              {/* Mode Switcher: Submissions List vs Live Student Screens */}
              <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 shadow-2xs">
                <button
                  type="button"
                  onClick={() => {
                    const a = collabAssignment
                    closeCollabGrid()
                    openReviewTray(a)
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-white/60 transition"
                  title="Switch to Submissions List"
                >
                  <FileText className="h-3.5 w-3.5 text-slate-600" />
                  <span>Submissions List</span>
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1 text-xs font-semibold text-slate-900 shadow-2xs"
                  title="Live Student Screens"
                >
                  <Zap className="h-3.5 w-3.5 fill-amber-500 text-amber-600" />
                  <span>Live Student Screens</span>
                </button>
              </div>

              {/* Right: Live beacon & close button */}
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  Auto-syncing live (2.5s)
                </span>
                <button
                  type="button"
                  onClick={closeCollabGrid}
                  className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
                  title="Close Live Student Screens"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Toolbar: Status Dropdown, View Mode Toggle, Search */}
            <div className="flex flex-wrap items-center justify-between border-b border-slate-200 bg-white px-6 py-3 gap-3 shrink-0">
                <div className="flex flex-wrap items-center gap-3">
                  {/* Status Dropdown */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-slate-500">Status:</span>
                    <select
                      value={collabFilter}
                      onChange={(e) => {
                        setCollabFilter(e.target.value as any)
                        setCollabSlideIndex(0)
                      }}
                      className="rounded-[9px] border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs focus:border-[var(--navy)] focus:outline-hidden"
                    >
                      <option value="all">All Students ({studentStatusList.length})</option>
                      <option value="active">Active Now ({activeCount})</option>
                      <option value="working">Working ({workingCount})</option>
                      <option value="submitted">Submitted ({submittedCount})</option>
                      <option value="not_started">Not Started ({notStartedCount})</option>
                    </select>
                  </div>

                  {/* View Mode Toggle: Grid vs Slide View */}
                  <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 shadow-2xs">
                    <button
                      type="button"
                      onClick={() => setCollabViewMode('grid')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                        collabViewMode === 'grid'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                      title="Grid View"
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                      <span>Grid</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCollabViewMode('slide')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                        collabViewMode === 'slide'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                      title="Slide View"
                    >
                      <GalleryHorizontal className="h-3.5 w-3.5" />
                      <span>Slide View</span>
                    </button>
                  </div>

                  {collabViewMode === 'grid' && (
                    <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 shadow-2xs">
                      <button
                        type="button"
                        onClick={() => setCollabGridColumns(2)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition ${
                          collabGridColumns === 2
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                        title="2 per row (2×2)"
                      >
                        2 per row
                      </button>
                      <button
                        type="button"
                        onClick={() => setCollabGridColumns(3)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition ${
                          collabGridColumns === 3
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                        title="3 per row (3×3)"
                      >
                        3 per row
                      </button>
                    </div>
                  )}
                </div>

                {/* Search box */}
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={collabSearch}
                    onChange={(e) => {
                      setCollabSearch(e.target.value)
                      setCollabSlideIndex(0)
                    }}
                    placeholder="Search student..."
                    className="w-full rounded-[9px] border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:border-[var(--navy)] focus:bg-white focus:outline-hidden"
                  />
                  {collabSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setCollabSearch('')
                        setCollabSlideIndex(0)
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Content Area: Grid View or Slide View */}
              {filteredStudents.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-20 text-center bg-slate-50">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-200 text-slate-500 mb-3">
                    <User className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-semibold text-slate-700">No students match filter</p>
                  <p className="text-xs text-slate-500 mt-1">Try resetting the filter or search query</p>
                </div>
              ) : collabViewMode === 'grid' ? (
                <div className="flex-1 overflow-y-auto p-6 bg-slate-50">
                  <div className={`grid gap-4.5 max-w-7xl mx-auto ${collabGridColumns === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'}`}>
                    {filteredStudents.map((item) => {
                      const { student, sub, boardDoc, snapshotUrl, strokeCount, statusKey, statusLabel, slideInfo } = item
                      const studentSlideIndex = cardSlideIndices[student.id] ?? slideInfo.activeSlideIndex
                      const safeCardSlideIndex = Math.max(0, Math.min(studentSlideIndex, slideInfo.slides.length - 1))
                      const isViewingStudentActiveSlide = safeCardSlideIndex === slideInfo.activeSlideIndex
                      const cardBoardDoc = slideInfo.hasMultiplePages
                        ? getSlideBoardDoc(boardDoc, safeCardSlideIndex, slideInfo.slides)
                        : boardDoc
                      const cardSnapshotUrl = isViewingStudentActiveSlide ? snapshotUrl : undefined

                      return (
                        <div
                          key={student.id}
                          onClick={() => handleSelectCollabStudent(student, safeCardSlideIndex)}
                          className="group relative flex flex-col rounded-[13px] border border-slate-200 bg-white p-3 shadow-2xs hover:shadow-md hover:border-slate-300 transition cursor-pointer"
                        >
                          {/* Student Header */}
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--navy)] text-xs font-bold text-white uppercase">
                                {student.name.charAt(0)}
                              </div>
                              <div className="min-w-0">
                                <span className="text-xs font-bold text-slate-900 truncate block" title={student.name}>
                                  {student.name}
                                </span>
                                <div className="flex items-center gap-1 mt-0.5">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.2 text-[10px] font-semibold ${
                                      statusKey === 'active'
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                                    }`}
                                    title={formatSlidePageBadge(slideInfo, statusKey)}
                                  >
                                    <span>
                                      {slideInfo.activeAttachmentTitle
                                        ? `${slideInfo.activeAttachmentTitle} (${slideInfo.activeAttachmentPage}/${slideInfo.activeAttachmentPageCount})`
                                        : statusKey === 'active'
                                        ? `Active on Page ${slideInfo.currentPage}`
                                        : slideInfo.hasMultiplePages
                                        ? `Page ${slideInfo.currentPage} of ${slideInfo.pageCount}`
                                        : 'Page 1 of 1'}
                                    </span>
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Status Badge */}
                            <span
                              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                statusKey === 'active'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : statusKey === 'working'
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                  : statusKey === 'submitted'
                                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                  : 'bg-slate-100 text-slate-500 border border-slate-200'
                              }`}
                            >
                              {statusKey === 'active' && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />}
                              {statusKey === 'working' && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
                              {statusKey === 'submitted' && <CheckCircle2 className="h-2.5 w-2.5 text-blue-600" />}
                              {statusKey === 'not_started' && <Circle className="h-2 w-2 text-slate-400" />}
                              {statusLabel}
                            </span>
                          </div>

                          {/* Mini Slate Canvas Preview */}
                          <div className="relative aspect-4/3 w-full overflow-hidden rounded-[9px] border border-slate-200 bg-slate-50 flex items-center justify-center">
                            <StudentSlateImagePreview
                              snapshotUrl={cardSnapshotUrl}
                              boardDoc={cardBoardDoc}
                              label={`${student.name}'s slate - Slide ${safeCardSlideIndex + 1}`}
                              className="h-full w-full object-contain bg-white"
                              containerClassName="h-full w-full pointer-events-none p-1"
                              emptyMessage={{
                                title: slideInfo.hasMultiplePages ? `Slide ${safeCardSlideIndex + 1} Blank` : 'Blank Canvas',
                              }}
                            />

                            {/* Multi-Slide Mini Stepper & Dots on Card Preview */}
                            {slideInfo.hasMultiplePages && (
                              <div
                                className="absolute top-2 left-2 right-2 z-10 flex items-center justify-between rounded-lg bg-slate-900/80 px-2 py-1 text-white backdrop-blur-xs shadow-xs"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  disabled={safeCardSlideIndex <= 0}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setCardSlideIndices((prev) => ({
                                      ...prev,
                                      [student.id]: Math.max(0, safeCardSlideIndex - 1),
                                    }))
                                  }}
                                  className="rounded p-0.5 text-white/80 hover:text-white hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed transition"
                                  title="Previous slide"
                                >
                                  <ChevronLeft className="h-3 w-3" />
                                </button>

                                <div className="flex items-center gap-1.5">
                                  <span className="text-[10px] font-bold">
                                    {slideInfo.activeAttachmentTitle
                                      ? `${slideInfo.activeAttachmentPage}/${slideInfo.activeAttachmentPageCount}`
                                      : `Slide ${safeCardSlideIndex + 1}/${slideInfo.pageCount}`}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    {slideInfo.slides.map((_, dotIdx) => {
                                      const isDotSelected = dotIdx === safeCardSlideIndex
                                      const isDotStudentActive = dotIdx === slideInfo.activeSlideIndex
                                      return (
                                        <button
                                          key={dotIdx}
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            setCardSlideIndices((prev) => ({
                                              ...prev,
                                              [student.id]: dotIdx,
                                            }))
                                          }}
                                          className={`relative h-2 w-2 rounded-full transition ${
                                            isDotSelected
                                              ? 'bg-white ring-1 ring-white/60 scale-110'
                                              : 'bg-white/40 hover:bg-white/70'
                                          }`}
                                          title={`Page ${dotIdx + 1}${isDotStudentActive ? ' (Student is active here)' : ''}`}
                                        >
                                          {isDotStudentActive && (
                                            <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                          )}
                                        </button>
                                      )
                                    })}
                                  </div>
                                  {isViewingStudentActiveSlide && (
                                    <span className="rounded bg-emerald-500/90 px-1 py-0.2 text-[9px] font-semibold text-white">
                                      Active
                                    </span>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  disabled={safeCardSlideIndex >= slideInfo.pageCount - 1}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setCardSlideIndices((prev) => ({
                                      ...prev,
                                      [student.id]: Math.min(slideInfo.pageCount - 1, safeCardSlideIndex + 1),
                                    }))
                                  }}
                                  className="rounded p-0.5 text-white/80 hover:text-white hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed transition"
                                  title="Next slide"
                                >
                                  <ChevronRight className="h-3 w-3" />
                                </button>
                              </div>
                            )}

                            {/* Hover overlay button */}
                            <div className="absolute inset-0 bg-slate-900/30 opacity-0 group-hover:opacity-100 transition flex items-center justify-center pointer-events-none">
                              <span className="rounded-[8px] bg-white/95 px-2.5 py-1 text-[11px] font-bold text-slate-800 shadow-xs">
                                Inspect & Grade →
                              </span>
                            </div>
                          </div>

                          {/* Card Footer */}
                          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                            <span>
                              {strokeCount > 0 ? `${strokeCount} stroke${strokeCount === 1 ? '' : 's'}` : 'No strokes yet'}
                              {slideInfo.hasMultiplePages && slideInfo.workedSlideCount > 0 && (
                                <span className="text-slate-400"> ({slideInfo.workedSlideCount}/{slideInfo.pageCount} worked)</span>
                              )}
                            </span>
                            {sub?.status === 'reviewed' ? (
                              <span className="font-semibold text-emerald-600">Graded</span>
                            ) : sub?.status === 'revision_requested' ? (
                              <span className="font-semibold text-amber-600">Needs Revision</span>
                            ) : (
                              <span className="text-slate-400 group-hover:text-[var(--navy)] font-medium">Click to inspect</span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : (
                /* Slide View */
                <div className="flex-1 flex flex-col overflow-hidden bg-slate-50">
                  {(() => {
                    const safeSlideIndex = Math.max(0, Math.min(collabSlideIndex, filteredStudents.length - 1))
                    const currentItem = filteredStudents[safeSlideIndex]
                    if (!currentItem) return null
                    const { student, sub, boardDoc, snapshotUrl, strokeCount, statusKey, statusLabel, slideInfo } = currentItem
                    const currentStudentSlideIndex = cardSlideIndices[student.id] ?? slideInfo.activeSlideIndex
                    const safeCurrentStudentSlideIndex = Math.max(0, Math.min(currentStudentSlideIndex, slideInfo.slides.length - 1))
                    const isViewingActiveSlide = safeCurrentStudentSlideIndex === slideInfo.activeSlideIndex
                    const currentStudentBoardDoc = slideInfo.hasMultiplePages
                      ? getSlideBoardDoc(boardDoc, safeCurrentStudentSlideIndex, slideInfo.slides)
                      : boardDoc
                    const currentStudentSnapshotUrl = isViewingActiveSlide ? snapshotUrl : undefined

                    return (
                      <>
                        {/* Slide View Navigation Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-2.5 shadow-2xs">
                          <div className="flex items-center gap-3">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--navy)] text-xs font-bold text-white uppercase">
                              {student.name.charAt(0)}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-bold text-slate-900">{student.name}</span>
                                <span
                                  className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    statusKey === 'active'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : statusKey === 'working'
                                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                      : statusKey === 'submitted'
                                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                      : 'bg-slate-100 text-slate-500 border border-slate-200'
                                  }`}
                                >
                                  {statusKey === 'active' && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />}
                                  {statusKey === 'working' && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
                                  {statusKey === 'submitted' && <CheckCircle2 className="h-2.5 w-2.5 text-blue-600" />}
                                  {statusKey === 'not_started' && <Circle className="h-2 w-2 text-slate-400" />}
                                  {statusLabel}
                                </span>
                                <span
                                  className={`shrink-0 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                    statusKey === 'active'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                                  }`}
                                >
                                  <span>
                                    {slideInfo.activeAttachmentTitle
                                      ? `${slideInfo.activeAttachmentTitle} (${slideInfo.activeAttachmentPage}/${slideInfo.activeAttachmentPageCount})`
                                      : statusKey === 'active'
                                      ? `Active on Page ${slideInfo.currentPage}`
                                      : slideInfo.hasMultiplePages
                                      ? `Page ${slideInfo.currentPage} of ${slideInfo.pageCount}`
                                      : 'Page 1 of 1'}
                                  </span>
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500">
                                {strokeCount > 0 ? `${strokeCount} stroke${strokeCount === 1 ? '' : 's'} recorded` : 'No strokes yet'}
                                {sub?.status === 'reviewed' && ' • Graded'}
                                {sub?.status === 'revision_requested' && ' • Needs Revision'}
                              </p>
                            </div>
                          </div>

                          {/* Sequence controls & Inspect action */}
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={safeSlideIndex <= 0}
                              onClick={() => setCollabSlideIndex((prev) => Math.max(0, prev - 1))}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs"
                              title="Previous Student"
                            >
                              <ChevronLeft className="h-3.5 w-3.5" />
                              <span>Prev</span>
                            </button>
                            <span className="text-xs font-bold text-slate-600 px-1">
                              Student {safeSlideIndex + 1} of {filteredStudents.length}
                            </span>
                            <button
                              type="button"
                              disabled={safeSlideIndex >= filteredStudents.length - 1}
                              onClick={() => setCollabSlideIndex((prev) => Math.min(filteredStudents.length - 1, prev + 1))}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs"
                              title="Next Student"
                            >
                              <span>Next</span>
                              <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                            <div className="h-4 w-px bg-slate-200 mx-1" />
                            <button
                              type="button"
                              onClick={() => handleSelectCollabStudent(student, safeCurrentStudentSlideIndex)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--navy)] px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:opacity-95"
                            >
                              <span>Inspect & Grade →</span>
                            </button>
                          </div>
                        </div>

                        {/* Broad Canvas Presentation */}
                        <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex flex-col items-center justify-between">
                          {slideInfo.hasMultiplePages && (
                            <div className="max-w-5xl w-full flex items-center justify-between mb-2 px-1">
                              <button
                                type="button"
                                disabled={safeCurrentStudentSlideIndex <= 0}
                                onClick={() => setCardSlideIndices((prev) => ({
                                  ...prev,
                                  [student.id]: Math.max(0, safeCurrentStudentSlideIndex - 1),
                                }))}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs"
                              >
                                <ChevronLeft className="h-3.5 w-3.5" />
                                <span>Prev Slide</span>
                              </button>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-800">
                                  Slide {safeCurrentStudentSlideIndex + 1} of {slideInfo.pageCount}
                                </span>
                                {isViewingActiveSlide ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    Student is here
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setCardSlideIndices((prev) => ({
                                      ...prev,
                                      [student.id]: slideInfo.activeSlideIndex,
                                    }))}
                                    className="text-[11px] text-blue-600 hover:underline font-medium"
                                  >
                                    (Jump to student on P.{slideInfo.currentPage})
                                  </button>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={safeCurrentStudentSlideIndex >= slideInfo.pageCount - 1}
                                onClick={() => setCardSlideIndices((prev) => ({
                                  ...prev,
                                  [student.id]: Math.min(slideInfo.pageCount - 1, safeCurrentStudentSlideIndex + 1),
                                }))}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs"
                              >
                                <span>Next Slide</span>
                                <ChevronRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}

                          <div
                            onClick={() => handleSelectCollabStudent(student, safeCurrentStudentSlideIndex)}
                            className="group relative max-w-5xl mx-auto w-full aspect-16/10 rounded-[13px] border border-slate-200 bg-white p-3 shadow-sm hover:shadow-md hover:border-slate-300 transition cursor-pointer flex items-center justify-center overflow-hidden"
                          >
                            <StudentSlateImagePreview
                              snapshotUrl={currentStudentSnapshotUrl}
                              boardDoc={currentStudentBoardDoc}
                              label={`${student.name}'s slate - Slide ${safeCurrentStudentSlideIndex + 1}`}
                              className="h-full w-full object-contain bg-white rounded-lg"
                              containerClassName="h-full w-full pointer-events-none p-2"
                              emptyMessage={{
                                title: slideInfo.hasMultiplePages ? `Slide ${safeCurrentStudentSlideIndex + 1} is currently blank` : 'Student canvas is currently blank',
                                subtitle: 'Strokes will automatically stream here as the student draws.',
                              }}
                            />

                            {/* Hover overlay */}
                            <div className="absolute inset-0 bg-slate-900/20 opacity-0 group-hover:opacity-100 transition flex items-center justify-center pointer-events-none">
                              <span className="rounded-[9px] bg-white/95 px-3 py-1.5 text-xs font-bold text-slate-800 shadow-md">
                                Click to Inspect & Grade →
                              </span>
                            </div>
                          </div>

                          {/* Filmstrip / Thumbnail Student Selector */}
                          <div className="mt-4 max-w-5xl w-full flex items-center justify-center gap-1.5 overflow-x-auto py-1">
                            {filteredStudents.map((sItem, idx) => {
                              const isSelected = idx === safeSlideIndex
                              return (
                                <button
                                  key={sItem.student.id}
                                  type="button"
                                  onClick={() => setCollabSlideIndex(idx)}
                                  className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs transition ${
                                    isSelected
                                      ? 'bg-[var(--navy)] text-white shadow-xs font-bold'
                                      : 'bg-white text-slate-600 hover:bg-slate-200/80 border border-slate-200 font-medium'
                                  }`}
                                  title={sItem.student.name}
                                >
                                  <span
                                    className={`h-2 w-2 rounded-full ${
                                      sItem.statusKey === 'active'
                                        ? 'bg-emerald-500'
                                        : sItem.statusKey === 'working'
                                        ? 'bg-amber-500'
                                        : sItem.statusKey === 'submitted'
                                        ? 'bg-blue-500'
                                        : 'bg-slate-300'
                                    }`}
                                  />
                                  <span className="truncate max-w-[90px]">{sItem.student.name}</span>
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      </>
                    )
                  })()}
                </div>
              )}

              {/* Student Inspection Modal */}
              {collabInspectStudent && (() => {
                const inspectSub = collabSubmissions.find((s) => s.student_id === collabInspectStudent.id)
                const inspectBoardDoc = inspectSub?.quiz_answers?._board_doc as any
                const inspectSnapshotUrl = inspectSub?.attachments?.[0]?.url || (inspectSub?.quiz_answers?._snapshot_url as string | undefined)
                const inspectSlideInfo = extractSlateSlideInfo(inspectBoardDoc, collabAssignment.template_materials)
                const safeInspectSlideIndex = Math.max(0, Math.min(collabInspectSlideIndex, inspectSlideInfo.slides.length - 1))
                const currentInspectSlide = inspectSlideInfo.slides[safeInspectSlideIndex]
                const currentSlideStrokes = Array.isArray(currentInspectSlide?.objects) ? currentInspectSlide.objects.length : 0
                const isStudentHere = safeInspectSlideIndex === inspectSlideInfo.activeSlideIndex
                const slideBoardDoc = getSlideBoardDoc(inspectBoardDoc, safeInspectSlideIndex, inspectSlideInfo.slides)
                const slideSnapshotUrl = isStudentHere ? inspectSnapshotUrl : undefined
                const totalInspectStrokes = inspectSlideInfo.totalStrokes || (Array.isArray(inspectBoardDoc?.objects) ? inspectBoardDoc.objects.length : 0)

                return (
                  <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-xs">
                    <div className="relative flex h-[92vh] w-full max-w-5xl flex-col rounded-[15px] border border-slate-200 bg-white shadow-2xl overflow-hidden">
                      {/* Inspection Header */}
                      <div className="flex items-center justify-between border-b border-slate-200 px-6 py-3.5 bg-slate-50">
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--navy)] text-sm font-bold text-white">
                            {collabInspectStudent.name.charAt(0)}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-base font-bold text-slate-900">
                                {collabInspectStudent.name}
                              </h3>
                              <span className="text-xs text-slate-400">•</span>
                              <span className="text-xs text-slate-600 font-medium">
                                {totalInspectStrokes} stroke{totalInspectStrokes === 1 ? '' : 's'} recorded
                                {inspectSlideInfo.hasMultiplePages && (
                                  <span className="text-slate-400 font-normal">
                                    {' '}(Slide {safeInspectSlideIndex + 1}: {currentSlideStrokes})
                                  </span>
                                )}
                              </span>
                              {inspectSlideInfo.activeAttachmentTitle && (
                                <span className="shrink-0 inline-flex items-center gap-1 rounded-md bg-slate-100 text-slate-600 border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold">
                                  {inspectSlideInfo.activeAttachmentTitle} ({inspectSlideInfo.activeAttachmentPage}/{inspectSlideInfo.activeAttachmentPageCount})
                                </span>
                              )}
                              {inspectSlideInfo.hasMultiplePages && (
                                <span
                                  className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    isStudentHere
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                                  }`}
                                >
                                  {isStudentHere && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />}
                                  {isStudentHere ? 'Student is here' : `Student on Page ${inspectSlideInfo.currentPage}`}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500">
                              {collabAssignment.title}
                            </p>
                          </div>
                        </div>

                        {/* Navigation & Close */}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={inspectIndex <= 0}
                            onClick={() => {
                              if (inspectIndex > 0) {
                                handleSelectCollabStudent(filteredStudents[inspectIndex - 1].student)
                              }
                            }}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
                            title="Previous Student"
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </button>
                          <span className="text-xs font-semibold text-slate-500">
                            {inspectIndex + 1} / {filteredStudents.length}
                          </span>
                          <button
                            type="button"
                            disabled={inspectIndex >= filteredStudents.length - 1}
                            onClick={() => {
                              if (inspectIndex < filteredStudents.length - 1) {
                                handleSelectCollabStudent(filteredStudents[inspectIndex + 1].student)
                              }
                            }}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
                            title="Next Student"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </button>
                          <div className="h-5 w-px bg-slate-200 mx-1" />
                          <button
                            type="button"
                            onClick={() => setCollabInspectStudent(null)}
                            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                          >
                            <X className="h-5 w-5" />
                          </button>
                        </div>
                      </div>

                      {/* Inspection Body: Left Preview, Right Grading */}
                      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
                        {/* Enlarged Slate Preview */}
                        <div className="flex-1 bg-slate-100/70 p-4 flex flex-col items-center justify-between overflow-auto">
                          {/* Slide pagination controls (when multiple slides) */}
                          {inspectSlideInfo.hasMultiplePages && (
                            <div className="w-full max-w-2xl flex items-center justify-between bg-white border border-slate-200 rounded-[11px] px-3.5 py-2 mb-3 shadow-2xs">
                              <button
                                type="button"
                                disabled={safeInspectSlideIndex <= 0}
                                onClick={() => setCollabInspectSlideIndex((prev) => Math.max(0, prev - 1))}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs"
                                title="Previous Slide"
                              >
                                <ChevronLeft className="h-3.5 w-3.5" />
                                <span>Prev Slide</span>
                              </button>

                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-800">
                                  Slide {safeInspectSlideIndex + 1} of {inspectSlideInfo.pageCount}
                                </span>
                                {isStudentHere ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    Current page: Student is here
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setCollabInspectSlideIndex(inspectSlideInfo.activeSlideIndex)}
                                    className="text-[11px] text-blue-600 hover:text-blue-800 hover:underline font-medium"
                                    title="Go to the page student is currently working on"
                                  >
                                    (Go to student&apos;s page: P.{inspectSlideInfo.currentPage})
                                  </button>
                                )}
                              </div>

                              <button
                                type="button"
                                disabled={safeInspectSlideIndex >= inspectSlideInfo.pageCount - 1}
                                onClick={() => setCollabInspectSlideIndex((prev) => Math.min(inspectSlideInfo.pageCount - 1, prev + 1))}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs"
                                title="Next Slide"
                              >
                                <span>Next Slide</span>
                                <ChevronRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}

                          <div className="relative w-full max-w-2xl aspect-4/3 rounded-[11px] border border-slate-200 bg-white p-2 shadow-xs overflow-hidden flex items-center justify-center">
                            <StudentSlateImagePreview
                              snapshotUrl={slideSnapshotUrl}
                              boardDoc={slideBoardDoc}
                              label={`${collabInspectStudent.name}'s slate - Slide ${safeInspectSlideIndex + 1}`}
                              className="h-full w-full object-contain"
                              containerClassName="h-full w-full"
                              emptyMessage={{
                                title: inspectSlideInfo.hasMultiplePages ? `Slide ${safeInspectSlideIndex + 1} is currently blank` : 'Student canvas is currently blank',
                                subtitle: 'Strokes will automatically stream here as the student draws.',
                              }}
                            />
                          </div>

                          {/* Thumbnail filmstrip / page selector buttons */}
                          {inspectSlideInfo.hasMultiplePages && (
                            <div className="mt-3 max-w-2xl w-full flex items-center justify-center gap-2 overflow-x-auto py-1">
                              {inspectSlideInfo.slides.map((s, idx) => {
                                const isSelected = idx === safeInspectSlideIndex
                                const isStudentOnThisSlide = idx === inspectSlideInfo.activeSlideIndex
                                const strokesOnSlide = Array.isArray(s.objects) ? s.objects.length : 0
                                return (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => setCollabInspectSlideIndex(idx)}
                                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition border ${
                                      isSelected
                                        ? 'bg-[var(--navy)] text-white border-[var(--navy)] shadow-xs font-bold'
                                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 font-medium'
                                    }`}
                                  >
                                    {isStudentOnThisSlide && (
                                      <span
                                        className={`h-2 w-2 rounded-full ${
                                          isSelected ? 'bg-emerald-300' : 'bg-emerald-500'
                                        } animate-pulse`}
                                        title="Student is currently on this page"
                                      />
                                    )}
                                    <span>Page {idx + 1}</span>
                                    {strokesOnSlide > 0 && (
                                      <span
                                        className={`rounded px-1 text-[10px] ${
                                          isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                                        }`}
                                      >
                                        {strokesOnSlide}
                                      </span>
                                    )}
                                  </button>
                                )
                              })}
                            </div>
                          )}
                        </div>

                        {/* Grading & Feedback Panel */}
                        <div className="w-full md:w-80 border-t md:border-t-0 md:border-l border-slate-200 bg-white p-5 flex flex-col justify-between overflow-y-auto">
                          <div className="space-y-4">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                              1-Click Feedback & Grading
                            </h4>

                            {collabAssignment.grading_type === 'points' ? (
                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                  Points (Max {collabAssignment.points || 100})
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  max={collabAssignment.points || 100}
                                  value={collabGradeScore}
                                  onChange={(e) => setCollabGradeScore(e.target.value)}
                                  placeholder="e.g. 95"
                                  className="w-full rounded-[9px] border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-[var(--navy)] focus:outline-hidden"
                                />
                              </div>
                            ) : (
                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                  0-4 Mastery Rating
                                </label>
                                <div className="grid grid-cols-5 gap-1.5">
                                  {[0, 1, 2, 3, 4].map((rating) => (
                                    <button
                                      key={rating}
                                      type="button"
                                      onClick={() => setCollabGradeMastery(rating)}
                                      className={`rounded-lg py-2 text-xs font-bold transition ${
                                        collabGradeMastery === rating
                                          ? 'bg-[var(--navy)] text-white shadow-xs'
                                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                      }`}
                                    >
                                      {rating}
                                    </button>
                                  ))}
                                </div>
                                <p className="text-[11px] text-slate-400 mt-1">
                                  4 = Exceeds, 3 = Meets, 2 = Approaching, 1 = Emerging, 0 = Incomplete
                                </p>
                              </div>
                            )}

                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Targeted Feedback or Revision Note
                              </label>
                              <textarea
                                rows={4}
                                value={collabGradeFeedback}
                                onChange={(e) => setCollabGradeFeedback(e.target.value)}
                                placeholder="Give direct, encouraging feedback on student's drawing or note required revisions..."
                                className="w-full rounded-[9px] border border-slate-200 p-2.5 text-xs text-slate-800 placeholder-slate-400 focus:border-[var(--navy)] focus:outline-hidden"
                              />
                            </div>
                          </div>

                          <div className="space-y-2 pt-4 border-t border-slate-100">
                            <button
                              type="button"
                              disabled={collabGradeSubmitting}
                              onClick={() => handleCollabGrade('reviewed')}
                              className="w-full inline-flex items-center justify-center gap-1.5 rounded-[9px] bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 transition"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              {collabGradeSubmitting ? 'Saving...' : '1-Click Approve & Mark Reviewed'}
                            </button>

                            <button
                              type="button"
                              disabled={collabGradeSubmitting}
                              onClick={() => handleCollabGrade('revision_requested')}
                              className="w-full inline-flex items-center justify-center gap-1.5 rounded-[9px] border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50 transition"
                            >
                              <RotateCcw className="h-4 w-4" />
                              Request Revision
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })()}
          </div>
        )
      })()}

{/* Peer Showcase / Community Gallery Modal */}
      {/* ------------------------------------------------------------- */}
      {showcaseAssignment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col rounded-[13px] border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                  <Globe className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Peer Showcase Gallery • {showcaseAssignment.title}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Explore classmates&apos; community investigation audits and photos across cities
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowcaseAssignment(null)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {loadingShowcase ? (
                <div className="flex h-64 flex-col items-center justify-center gap-2 text-slate-400">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-slate-800" />
                  <span className="text-xs">Loading peer showcase submissions...</span>
                </div>
              ) : showcaseError ? (
                <div className="rounded-[11px] border border-amber-200 bg-amber-50 p-6 text-center">
                  <AlertCircle className="mx-auto h-8 w-8 text-amber-600 mb-2" />
                  <div className="text-sm font-semibold text-amber-900">{showcaseError}</div>
                  <p className="mt-1 text-xs text-amber-700">
                    Submit your work or check back after the due date to explore peer submissions.
                  </p>
                </div>
              ) : (
                <CommunityPinboard
                  cards={showcaseCards}
                  assignmentTitle={showcaseAssignment.title}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
