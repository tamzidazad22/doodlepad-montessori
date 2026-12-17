'use client'
import { DEFAULT_TIME_ZONE } from '@/lib/school-settings'
import { addDays, isDateString, localDateTime, todayIn } from '@/lib/week-calendar'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DatePicker } from '@/components/ui/DatePicker'
import { TimeDropdown } from '@/components/ui/TimeDropdown'
import { Textarea } from '@/components/ui/textarea'
import { DisclosureChevron } from '@/components/ui/disclosure-chevron'
import { summarizeObjectives } from '@/lib/activity-summary'
import { ResourceEditor, ResourceLinks, isImageResource } from '@/components/LearningResources'
import { GoogleIcon } from '@/components/icons/GoogleIcon'
import MasteryRubricView from '@/components/mastery/MasteryRubricView'
import { buildMasteryByStudent } from '@/lib/mastery-progress'
import { Video, Info, Calendar, Clock, BookOpen, Presentation, LayoutGrid, ExternalLink, RotateCcw, Plus, Layers, Search, Check, X, Upload, Maximize2, Download, Paperclip, ChevronDown, ChevronRight, FileText, Pencil, Trash2, Copy, Loader2 } from 'lucide-react'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { STARTER_ACTIVITY_PRESETS, extractActivityTags } from '@/lib/starter-activities'
import { detectMeetingProvider, detectInteractiveResource } from '@/lib/virtual-classroom'
import { whiteboardHref } from '@/lib/whiteboard'
import {
  ATTENDANCE,
  COMPLETION,
  UNDERSTANDING,
  label,
  zonedInput,
  zonedIso,
  mondayOf,
  generateSubjectSeriesDrafts,
  type LearningActivity,
  type LearningSession,
  type LearningRecord,
  type LearningWork,
  type FamilyUpdate,
  type LearningResource,
} from '@/lib/learning-workflow'
import type { SchoolClass } from '@/lib/classes'
import { safeResourceUrl, type CurriculumPlan } from '@/lib/curriculum'
type Person = { id: string; first_name?: string; last_name?: string; name?: string; status: string }
type Legacy = {
  id: string
  title: string
  description?: string
  objectives?: string[]
  materials?: string[]
  introduction?: string
  main_activity?: string
  homework?: string
}
type Data = {
  role: string
  timeZone?: string
  classes: SchoolClass[]
  plans: CurriculumPlan[]
  activities: LearningActivity[]
  sessions: LearningSession[]
  records: LearningRecord[]
  work: LearningWork[]
  updates: FamilyUpdate[]
  students: Person[]
  teachers: Person[]
  lessons: Legacy[]
  courses: Legacy[]
  files: { id: string; name: string }[]
  history: {
    id: number
    session_id: string
    version: number
    recorded_at: string
    state: LearningSession
  }[]
  assignments?: { id: string; title: string; session_id: string; session_ids?: string[]; class_id?: string | null; status?: string }[]
}
type ActivityForm = {
  id?: string
  version: number
  plan_id: string
  unit_index: number
  title: string
  instructions: string
  goalText: string
  materials: string
  resources: LearningResource[]
  archived: boolean
  legacy_type?: 'lesson' | 'course'
  legacy_id?: string
}
type SessionForm = {
  id?: string
  version: number
  class_id: string
  activity_id: string | null
  title?: string
  custom_topic?: string
  materials?: string
  resources: LearningResource[]
  student_ids: string[]
  guide_ids: string[]
  starts_at: string
  ends_at: string
  timezone: string
  status: LearningSession['status']
  private_notes: string
  adaptations: Record<string, string>
}
const panel = 'rounded-[13px] border border-[var(--line)] bg-white p-5 space-y-4'
const select = 'w-full rounded-[10px] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] appearance-none focus:outline-none focus:ring-2 focus:ring-[var(--emerald)] shadow-2xs transition-colors'

const COMMON_TIME_ZONES = [
  { value: 'America/Chicago', label: 'Central Time (CST/CDT)' },
  { value: 'America/New_York', label: 'Eastern Time (EST/EDT)' },
  { value: 'America/Denver', label: 'Mountain Time (MST/MDT)' },
  { value: 'America/Los_Angeles', label: 'Pacific Time (PST/PDT)' },
  { value: 'America/Anchorage', label: 'Alaska Time (AKST)' },
  { value: 'Pacific/Honolulu', label: 'Hawaii Time (HST)' },
  { value: 'UTC', label: 'UTC' },
]

function findMeetingUrl(text?: string | null, resources?: LearningResource[]) {
  if (text) {
    const notesMatch = text.match(/(?:^|\n)Meeting:\s*([^\s]+)/i)
    if (notesMatch) return notesMatch[1]
    const urlRegex = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)?(?:meet\.google\.com|zoom\.us|teams\.microsoft\.com)[^\s]*)/i
    const match = text.match(urlRegex)
    if (match) return match[1]
  }
  if (resources?.length) {
    const urlRegex = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)?(?:meet\.google\.com|zoom\.us|teams\.microsoft\.com)[^\s]*)/i
    for (const r of resources) {
      if (r.url && (urlRegex.test(r.url) || r.title === 'Online Meeting')) return r.url
    }
  }
  return null
}

function getSessionMeetUrl(
  s: LearningSession,
  classes?: SchoolClass[],
): string | null {
  const snap = (s.activity_snapshot ?? {}) as Record<string, unknown>
  if (typeof snap.meeting_url === 'string' && snap.meeting_url.trim() && !snap.meeting_url.includes('jit.si')) {
    return snap.meeting_url.trim()
  }
  const fromNotesOrResources = findMeetingUrl(s.private_notes, s.activity_snapshot?.resources)
  if (fromNotesOrResources) return fromNotesOrResources
  if (classes?.length && s.class_id) {
    const cls = classes.find((c) => c.id === s.class_id)
    if (cls && typeof cls.meet_url === 'string' && cls.meet_url.trim()) {
      return cls.meet_url.trim()
    }
  }
  return null
}

function normalizeMeetingUrl(value?: string | null) {
  const url = typeof value === 'string' ? value.trim() : ''
  if (!url) return null
  try {
    return safeResourceUrl(/^[a-z][\w+.-]*:\/\//i.test(url) ? url : `https://${url}`)
  } catch {
    return null
  }
}

function resolveMeetingUrl(session: LearningSession, classMeetUrl?: string | null) {
  const savedUrl = session.activity_snapshot?.meeting_url
  // An explicit clear keeps old notes and resources available as session content.
  const legacyUrl = savedUrl === null
    ? null
    : findMeetingUrl(session.private_notes, session.activity_snapshot?.resources)
  return normalizeMeetingUrl(savedUrl) || normalizeMeetingUrl(legacyUrl) || normalizeMeetingUrl(classMeetUrl)
}

const name = (p: Person | undefined) =>
  p?.name || [p?.first_name, p?.last_name].filter(Boolean).join(' ') || 'Learner'
const activeRosterIds = (roster: string[] | undefined, people: Person[] | undefined) =>
  [...new Set(roster || [])].filter((id) =>
    people?.some((person) => person.id === id && person.status === 'active'),
  )
const blankRecord = (session: string, student: string): LearningRecord => ({
  id: '',
  session_id: session,
  student_id: student,
  attendance: 'unknown',
  completion: 'not_started',
  understanding: 'not_observed',
  goal_refs: [],
  private_note: '',
  student_feedback: '',
  family_update: '',
  version: 0,
})
function stamp(s: LearningSession) {
  return (
    new Intl.DateTimeFormat('en-CA', {
      timeZone: s.timezone,
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(s.starts_at)) +
    ' · ' +
    s.timezone
  )
}
type WorkspaceMode = 'activities' | 'sessions' | 'today' | 'progress' | 'period-attendance'
type WorkspaceProps = {
  mode?: WorkspaceMode
  calendar?: ReactNode
  classId?: string
  heading?: string
  scheduleView?: 'calendar' | 'agenda'
  weekOf?: string
  classSummaries?: Record<string, ReactNode>
}
// Activities can number in the hundreds (imported lessons), so the list loads a page at a time.
const ACTIVITY_PAGE = 20
// `calendar` is an optional server-rendered week view shown above the session list.
export default function LearningWorkspace(props: WorkspaceProps) {
  return (
    <Suspense
      fallback={
        <div className={panel}>
          <p className="text-sm text-slate-500">Loading…</p>
        </div>
      }
    >
      <Workspace {...props} />
    </Suspense>
  )
}
// Date and time without the time zone name, for lists. The editor still shows the zone.
function when(s: LearningSession) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: s.timezone,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(s.starts_at))
}
function Workspace({ mode = 'sessions', calendar, classId, heading: headingOverride, scheduleView, weekOf, classSummaries }: WorkspaceProps) {
  const confirm = useConfirm()
  const search = useSearchParams()
  const urlSession = search.get('session') || ''
  const urlScheduleActivity = search.get('scheduleActivity') || ''
  const classParam = classId ?? search.get('class') ?? ''
  const [scheduleHandled, setScheduleHandled] = useState(false)
  const [startingStarterActivities, setStartingStarterActivities] = useState(false)
  const [attendanceClass, setAttendanceClass] = useState(classParam)
  const [attendanceDate, setAttendanceDate] = useState(search.get('date') || '')
  const [attendancePeriod, setAttendancePeriod] = useState(urlSession)
  const [picked, setPicked] = useState<{ from: string; id: string } | null>(null),
    [showPast, setShowPast] = useState(false),
    [progressClass, setProgressClass] = useState(classParam),
    [progressView, setProgressView] = useState<'progress' | 'mastery' | 'family'>('family'),
    [progressQueue, setProgressQueue] = useState('Ready to share'),
    [activityQuery, setActivityQuery] = useState(''),
    [activityPlan, setActivityPlan] = useState(''),
    [activityOpen, setActivityOpen] = useState<string | null>(null),
    [legacyOpen, setLegacyOpen] = useState(false),
    [activityLimit, setActivityLimit] = useState(ACTIVITY_PAGE),
    [showArchivedActivities, setShowArchivedActivities] = useState(false)
  // A session opened from the calendar is expanded; clicking a row overrides it until the link changes.
  const openId = picked && picked.from === urlSession ? picked.id : urlSession

  // Auto-scroll to focused session when opened
  useEffect(() => {
    if (!openId) return
    const timer = setTimeout(() => {
      const el = document.getElementById(`session-card-${openId}`)
      if (!el) return
      const rect = el.getBoundingClientRect()
      if (rect.top < 70 || rect.bottom > window.innerHeight) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }, 90)
    return () => clearTimeout(timer)
  }, [openId])
  const [data, setData] = useState<Data | null>(null),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false)
  const [activity, setActivity] = useState<ActivityForm | null>(null),
    [session, setSession] = useState<SessionForm | null>(null),
    [record, setRecord] = useState<LearningRecord | null>(null),
    [showAll, setShowAll] = useState(false),
    [legacy, setLegacy] = useState('')
  const [sessionStep, setSessionStep] = useState<1 | 2 | 3>(1)
  const [sessionTabs, setSessionTabs] = useState<Record<string, 'overview' | 'materials' | 'whiteboard' | 'attendance' | 'notes'>>({})
  const [sessionActivitySearch, setSessionActivitySearch] = useState('')
  const [showSwapActivityPicker, setShowSwapActivityPicker] = useState(false)
  const [showActivityPicker, setShowActivityPicker] = useState(false)
  const [showMaterialsSection, setShowMaterialsSection] = useState(false)
  const [showRosterSection, setShowRosterSection] = useState(false)
  const [fullPreview, setFullPreview] = useState<{
    src: string
    title: string
    subtitle?: string
    downloadUrl?: string
  } | null>(null)
  const [uploadingStudentWork, setUploadingStudentWork] = useState<string | null>(null)
  const [uploadWorkModal, setUploadWorkModal] = useState<LearningSession | null>(null)
  const [uploadWorkStudentId, setUploadWorkStudentId] = useState('')
  const [uploadWorkFile, setUploadWorkFile] = useState<File | null>(null)
  const [uploadWorkBusy, setUploadWorkBusy] = useState(false)
  const [attachMaterialModal, setAttachMaterialModal] = useState<LearningSession | null>(null)
  const [attachMaterialFile, setAttachMaterialFile] = useState<File | null>(null)
  const [attachMaterialTitle, setAttachMaterialTitle] = useState('')
  const [attachMaterialUrl, setAttachMaterialUrl] = useState('')
  const [attachMaterialTab, setAttachMaterialTab] = useState<'file' | 'link'>('file')
  const [attachMaterialBusy, setAttachMaterialBusy] = useState(false)
  const [attachMaterialError, setAttachMaterialError] = useState<string | null>(null)
  const [meetingLinkSession, setMeetingLinkSession] = useState<LearningSession | null>(null)
  const [meetingLinkInput, setMeetingLinkInput] = useState('')
  const [meetingLinkSaving, setMeetingLinkSaving] = useState(false)
  const [meetingLinkGenerating, setMeetingLinkGenerating] = useState(false)
  const [meetingLinkError, setMeetingLinkError] = useState('')
  const [meetingLinkPlaceholder, setMeetingLinkPlaceholder] = useState(false)
  // Course / subject series scheduling (multiple sessions created in one batch).
  const [seriesMode, setSeriesMode] = useState(false)
  const [series, setSeries] = useState<{
    title: string
    daysOfWeek: string[]
    time: string
    durationMinutes: number
    startDate: string
    lengthMode: 'count' | 'range'
    totalSessions: number
    endDate: string
  }>({
    title: '',
    daysOfWeek: [],
    time: '09:00',
    durationMinutes: 60,
    startDate: '',
    lengthMode: 'count',
    totalSessions: 12,
    endDate: '',
  })
  const updateSeries = (patch: Partial<typeof series>) => {
    setSeries((s) => ({ ...s, ...patch }))
    setError('')
    setDirty(true)
  }
  // Live preview of the dated sessions a course / subject series will produce.
  const seriesPreview = useMemo((): { drafts: ReturnType<typeof generateSubjectSeriesDrafts>; error: string } => {
    if (!seriesMode || !data || session?.id) return { drafts: [], error: '' }
    const c = data.classes.find((x) => x.id === (session?.class_id || ''))
    if (!c) return { drafts: [], error: 'Choose a class to preview the series.' }
    try {
      const drafts = generateSubjectSeriesDrafts({
        cls: {
          id: c.id,
          name: c.name,
          student_ids: session?.student_ids?.length
            ? session.student_ids
            : activeRosterIds(c.student_ids, data.students),
          guide_ids: session?.guide_ids?.length
            ? session.guide_ids
            : activeRosterIds(c.guide_ids, data.teachers),
        },
        title: series.title,
        startDate: series.startDate,
        daysOfWeek: series.daysOfWeek,
        time: series.time,
        durationMinutes: series.durationMinutes,
        totalSessions: series.lengthMode === 'count' ? series.totalSessions : undefined,
        endDate: series.lengthMode === 'range' ? series.endDate : undefined,
        timeZone: session?.timezone || data.timeZone || DEFAULT_TIME_ZONE,
      })
      return { drafts, error: '' }
    } catch (e) {
      return { drafts: [], error: e instanceof Error ? e.message : 'Check the series details.' }
    }
  }, [seriesMode, data, session?.id, session?.class_id, session?.student_ids, session?.guide_ids, session?.timezone, series])
  const [dirty, setDirty] = useState(false)
  // One-click unblocker: generates a starter curriculum plan so new guides are never stuck
  // at the "curriculum required" wall before they can add activities.
  const [starting, setStarting] = useState(false)
  // Hybrid virtual-classroom helper bar (Everroot Tue–Thu online blocks).
  const [roomUrl, setRoomUrl] = useState('')
  const [generatingMeet, setGeneratingMeet] = useState(false)
  const [googleStatus, setGoogleStatus] = useState<{
    connected: boolean
    email?: string
    hasCredentials?: boolean
  } | null>(null)
  const [disconnectingGoogle, setDisconnectingGoogle] = useState(false)
  const [boardUrl, setBoardUrl] = useState('')
  const [boardPreview, setBoardPreview] = useState(false)
  const [artifactGrid, setArtifactGrid] = useState(false)
  const [revisionPrompt, setRevisionPrompt] = useState<{
    session_id: string
    student_id: string
    note: string
    busy: boolean
  } | null>(null)
  const [attendancePopoverSessionId, setAttendancePopoverSessionId] = useState<string | null>(null)
  const attendancePopoverRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!attendancePopoverSessionId) return
    const handleClickOutside = (e: MouseEvent) => {
      if (attendancePopoverRef.current && !attendancePopoverRef.current.contains(e.target as Node)) {
        setAttendancePopoverSessionId(null)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAttendancePopoverSessionId(null)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [attendancePopoverSessionId])

  async function handleRequestRevision(sessionId: string, studentId: string, revisionNote: string) {
    if (!revisionNote.trim()) return
    setRevisionPrompt((prev) => (prev ? { ...prev, busy: true } : null))
    setError('')
    try {
      const res = await fetch('/api/teacher/work/revision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          student_id: studentId,
          revision_note: revisionNote.trim(),
        }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not request revision.')
      setData((d) =>
        d
          ? {
              ...d,
              work: d.work.map((w) =>
                w.session_id === sessionId && w.student_id === studentId
                  ? {
                      ...w,
                      status: 'revision_requested',
                      revision_note: revisionNote.trim(),
                      revision_requested_at: new Date().toISOString(),
                    }
                  : w,
              ),
            }
          : d,
      )
      setRevisionPrompt(null)
      setNotice('Revision request sent to the student.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not request revision.')
      setRevisionPrompt((prev) => (prev ? { ...prev, busy: false } : null))
    }
  }
  async function generateMeet() {
    setGeneratingMeet(true)
    try {
      const res = await fetch('/api/integrations/google/generate-meet', { method: 'POST' })
      const data = await res.json()
      if (data.meetUrl) setRoomUrl(data.meetUrl)
    } finally {
      setGeneratingMeet(false)
    }
  }

  useEffect(() => {
    fetch('/api/integrations/google/status')
      .then((r) => r.json())
      .then((data) => setGoogleStatus(data))
      .catch(() => setGoogleStatus({ connected: false }))
  }, [])

  async function disconnectGoogle() {
    setDisconnectingGoogle(true)
    try {
      await fetch('/api/integrations/google/disconnect', { method: 'DELETE' })
      setGoogleStatus((prev) => (prev ? { ...prev, connected: false, email: undefined } : { connected: false }))
    } catch {
      // ignore
    } finally {
      setDisconnectingGoogle(false)
    }
  }

  const refresh = useCallback(async () => {
    const res = await fetch('/api/learning-workspace', { cache: 'no-store' })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error || 'Learning could not be loaded.')
    setData(body)
  }, [])
  function openMeetingLinkModal(target: LearningSession) {
    const classMeetUrl = data?.classes.find((item) => item.id === target.class_id)?.meet_url
    setMeetingLinkSession(target)
    setMeetingLinkInput(resolveMeetingUrl(target, classMeetUrl) || '')
    setMeetingLinkError('')
    setMeetingLinkPlaceholder(false)
  }

  async function saveMeetingLink(value: string) {
    if (!meetingLinkSession || meetingLinkSaving || meetingLinkGenerating) return
    const trimmed = value.trim()
    const url = normalizeMeetingUrl(trimmed)
    if (trimmed && !url) {
      setMeetingLinkError('Enter a valid HTTP or HTTPS meeting link.')
      return
    }

    setMeetingLinkSaving(true)
    setMeetingLinkError('')
    setNotice('')
    try {
      const sessionId = meetingLinkSession.id
      const res = await fetch(`/api/sessions/${sessionId}/meeting`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: url ? 'start' : 'end', meet_url: url ? trimmed : '' }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not update the meeting link.')

      const meetingUrl = url ? normalizeMeetingUrl(body.meet_url) || url : null
      setData((current) => current && {
        ...current,
        sessions: current.sessions.map((item) => item.id === sessionId
          ? { ...item, activity_snapshot: { ...item.activity_snapshot, meeting_url: meetingUrl } }
          : item),
      })
      setMeetingLinkSession(null)
      setNotice('Meeting link updated.')
    } catch (error) {
      setMeetingLinkError(error instanceof Error ? error.message : 'Could not update the meeting link.')
    } finally {
      setMeetingLinkSaving(false)
    }
  }

  async function generateMeetingLink() {
    if (meetingLinkGenerating || meetingLinkSaving) return
    setMeetingLinkGenerating(true)
    setMeetingLinkError('')
    try {
      const res = await fetch('/api/integrations/google/generate-meet', { method: 'POST' })
      const body = await res.json()
      if (body.connected === false) {
        const code = [3, 4, 3].map((length) => Array.from({ length }, () =>
          'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)],
        ).join('')).join('-')
        setMeetingLinkInput(`https://meet.google.com/${code}`)
        setMeetingLinkPlaceholder(true)
      } else {
        const url = res.ok ? normalizeMeetingUrl(body.meetUrl) : null
        if (!url) throw new Error(body.error || 'Could not generate a Google Meet link.')
        setMeetingLinkInput(url)
        setMeetingLinkPlaceholder(false)
      }
    } catch (error) {
      setMeetingLinkError(error instanceof Error ? error.message : 'Could not generate a Google Meet link.')
    } finally {
      setMeetingLinkGenerating(false)
    }
  }

  async function handleUploadStudentWork(sessionId: string, studentId: string, file: File) {
    const key = `${sessionId}-${studentId}`
    setUploadingStudentWork(key)
    setError('')
    setNotice('')
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('session_id', sessionId)
      const res = await fetch('/api/learning-files', { method: 'POST', body: form })
      const body = await res.json()
      if (!res.ok || !body.resource?.file_id) {
        throw new Error(body.error || 'The file could not be uploaded. Try again.')
      }
      const newResource = { title: body.resource.title || file.name, file_id: body.resource.file_id }
      const existingWork = data?.work.find((w) => w.session_id === sessionId && w.student_id === studentId)
      const currentResources = existingWork?.resources || []
      const nextResources = [...currentResources, newResource]
      const isImg = file.type.startsWith('image/') || isImageResource(newResource)

      const saveRes = await fetch('/api/learning-workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'student_work',
          session_id: sessionId,
          student_id: studentId,
          resources: nextResources,
          add_to_snapshot: isImg,
          new_files: isImg ? [newResource] : [],
        }),
      })
      const saveBody = await saveRes.json()
      if (!saveRes.ok) throw new Error(saveBody.error || 'Could not save student work.')
      await refresh()
      const st = data?.students.find((p) => p.id === studentId)
      setNotice(`Student work uploaded and attached for ${st ? name(st) : 'student'}.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.')
    } finally {
      setUploadingStudentWork(null)
    }
  }
  async function handleAttachSessionMaterial(sessionId: string, file: File | null, title: string, url: string) {
    setError('')
    setNotice('')
    let normalizedUrl = url.trim()
    if (normalizedUrl && !/^https?:\/\//i.test(normalizedUrl)) {
      normalizedUrl = `https://${normalizedUrl}`
    }
    let fileId: string | undefined
    const finalTitle = title || file?.name || normalizedUrl
    if (file) {
      const form = new FormData()
      form.append('file', file)
      form.append('session_id', sessionId)
      const res = await fetch('/api/learning-files', { method: 'POST', body: form })
      const body = await res.json()
      if (!res.ok || !body.resource?.file_id) throw new Error(body.error || 'File upload failed.')
      fileId = body.resource.file_id
    }
    const res = await fetch('/api/learning-workspace', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'session_material',
        session_id: sessionId,
        resource: {
          title: finalTitle,
          ...(fileId ? { file_id: fileId, url: `/api/learning-files/${fileId}` } : {}),
          ...(normalizedUrl ? { url: normalizedUrl } : {}),
        },
      }),
    })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error || 'Could not attach material.')
    await refresh()
    setNotice(`Material "${finalTitle}" attached to session.`)
  }

  async function handleRemoveSessionMaterial(sessionId: string, item: LearningResource, index: number) {
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/learning-workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'remove_session_material',
          session_id: sessionId,
          index,
          file_id: item.file_id,
          url: item.url,
        }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not remove material.')
      await refresh()
      setNotice(`Removed material "${item.title || 'link'}".`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove material.')
    }
  }

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 5000)
    return () => clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    let cancelled = false
    void fetch('/api/learning-workspace', { cache: 'no-store' })
      .then(async (r) => {
        const body = await r.json()
        if (!r.ok) throw new Error(body.error || 'Learning could not be loaded.')
        if (!cancelled) setData(body)
      })
      .catch((e) => {
        if (!cancelled) setError(e.message)
      })
    return () => {
      cancelled = true
    }
  }, [])
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  useEffect(() => {
    if (!data || !urlScheduleActivity || scheduleHandled) return
    const targetActivity = data.activities.find((a) => a.id === urlScheduleActivity)
    if (targetActivity) {
      editSession(undefined, targetActivity.id)
      setScheduleHandled(true)
    }
  }, [data, urlScheduleActivity, scheduleHandled])
  useEffect(() => {
    const reset = (e: Event) => {
      const { section, href } = (e as CustomEvent<{ section?: string; href?: string }>).detail ?? {}
      if (section !== 'schedule' && href !== '/sessions') return
      setActivity(null)
      setSession(null)
      setRecord(null)
      setSeriesMode(false)
      setDirty(false)
      setError('')
    }
    window.addEventListener('doodlepad:nav-reset', reset)
    return () => window.removeEventListener('doodlepad:nav-reset', reset)
  }, [])
  async function save(payload: Record<string, unknown>) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/learning-workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not save.')
      await refresh()
      setDirty(false)
      setNotice(
        payload.action === 'publish'
          ? payload.publish
            ? 'Family update published.'
            : 'Family update withdrawn.'
          : 'Saved.',
      )
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.')
      return false
    } finally {
      setBusy(false)
    }
  }
  async function startStarterCurriculum() {
    setStarting(true)
    setError('')
    setNotice('')
    try {
      // Reuses the same backend action the Copilot runs for new schools, so there is one path.
      const res = await fetch('/api/ai/copilot/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actionId: 'setup_curriculum', payload: {} }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(
          body?.error ||
            'Starter curriculum could not be created. Open Curriculum Setup to build one.',
        )
      }
      await refresh()
      setNotice('Starter curriculum plan created. You can add activities now.')
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Starter curriculum could not be created. Open Curriculum Setup to build one.',
      )
    } finally {
      setStarting(false)
    }
  }
  async function handleGenerateStarterActivities(presetId?: string) {
    setStartingStarterActivities(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/learning-workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'starter_pack', presetId }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body?.error || 'Starter activities could not be added.')
      }
      await refresh()
      setNotice(
        presetId
          ? 'Starter activity added! You can now select it when scheduling sessions.'
          : 'Added 4 starter learning activities! You can now select them when scheduling sessions.',
      )
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Starter activities could not be added. Please create an activity manually.',
      )
    } finally {
      setStartingStarterActivities(false)
    }
  }
  async function close() {
    if (busy) return
    if (dirty && !(await confirm({ title: 'Discard unsaved changes?', description: 'Your changes have not been saved and will be lost.', variant: 'warning', confirmLabel: 'Discard' }))) return
    setActivity(null)
    setSession(null)
    setRecord(null)
    setSeriesMode(false)
    setSessionStep(1)
    setDirty(false)
    setError('')
  }
  async function editActivity(a?: LearningActivity) {
    if (dirty && !(await confirm({ title: 'Discard unsaved changes?', description: 'Your changes have not been saved and will be lost.', variant: 'warning', confirmLabel: 'Discard' }))) return
    const p = data?.plans[0]
    setActivity(
      a
        ? {
            ...a,
            goalText: a.goals.join('\n'),
            legacy_type: a.legacy_type || undefined,
            legacy_id: a.legacy_id || undefined,
          }
        : {
            version: 0,
            plan_id: p?.id || '',
            unit_index: 0,
            title: '',
            instructions: '',
            goalText: p?.units[0]?.goals.join('\n') || '',
            materials: '',
            resources: [],
            archived: false,
          },
    )
    setLegacy('')
    setLegacyOpen(false)
    setSession(null)
    setRecord(null)
    setDirty(false)
  }
  const handleDeleteSession = async (sessionId?: string) => {
    if (!sessionId) return
    const confirmed = await confirm({
      title: 'Delete this session?',
      description: 'This session and all associated records will be permanently removed. This action cannot be undone.',
      confirmLabel: 'Delete Session',
      variant: 'destructive',
    })
    if (!confirmed) return

    try {
      setBusy(true)
      const res = await fetch('/api/learning-workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_session', id: sessionId }),
      })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        throw new Error(json.error || 'Failed to delete session')
      }
      setData((prev) =>
        prev ? { ...prev, sessions: prev.sessions.filter((s) => s.id !== sessionId) } : prev,
      )
      if (session?.id === sessionId) {
        setSession(null)
      }
    } catch (err: any) {
      setError(err.message || 'Could not delete session')
    } finally {
      setBusy(false)
    }
  }

  function available(c: SchoolClass | undefined) {
    if (!data?.activities) return []
    const unarchived = data.activities.filter((a) => !a.archived)
    if (!c?.assignments?.length) {
      return unarchived
    }
    const matched = unarchived.filter((a) =>
      c.assignments.some(
        (p) =>
          p.plan_id === a.plan_id &&
          (!p.snapshot?.units?.length || p.snapshot?.units[a.unit_index]?.title === a.unit_title),
      ),
    )
    return matched.length > 0 ? matched : unarchived
  }
  async function duplicateSession(s: LearningSession) {
    if (dirty && !(await confirm({ title: 'Discard unsaved changes?', description: 'Your changes have not been saved and will be lost.', variant: 'warning', confirmLabel: 'Discard' }))) return
    const c = data?.classes.find((cls) => cls.id === s.class_id) || data?.classes.find((cls) => !cls.archived)
    const baseTitle =
      s.activity_snapshot?.title || (s as any).title || (s as any).custom_topic || (s as any).activity?.title || 'Session'
    const copyTitle = `${baseTitle} (Copy)`
    const tz = s.timezone || data?.timeZone || DEFAULT_TIME_ZONE

    const startZoned = zonedInput(s.starts_at, tz)
    const endZoned = zonedInput(s.ends_at, tz)
    const [startDatePart, startTimePart = '09:00'] = startZoned.split('T')
    const [endDatePart, endTimePart = '10:00'] = endZoned.split('T')

    const nextStartDay = addDays(startDatePart, 1)
    const nextEndDay = addDays(endDatePart, 1)

    setSession({
      version: 0,
      class_id: s.class_id || c?.id || '',
      activity_id: s.activity_id ?? null,
      title: copyTitle,
      custom_topic: copyTitle,
      materials: (s as any).materials || s.activity_snapshot?.materials || '',
      resources: s.activity_snapshot?.resources
        ? [...s.activity_snapshot.resources]
        : (s as any).resources
          ? [...(s as any).resources]
          : [],
      student_ids: s.student_ids && s.student_ids.length > 0
        ? [...s.student_ids]
        : activeRosterIds(c?.student_ids, data?.students),
      guide_ids: s.guide_ids && s.guide_ids.length > 0
        ? [...s.guide_ids]
        : activeRosterIds(c?.guide_ids, data?.teachers),
      starts_at: `${nextStartDay}T${startTimePart}`,
      ends_at: `${nextEndDay}T${endTimePart}`,
      timezone: tz,
      status: 'planned',
      private_notes: s.private_notes || '',
      adaptations: s.adaptations ? { ...s.adaptations } : {},
    })
    setSessionActivitySearch('')
    setShowSwapActivityPicker(false)
    setShowActivityPicker(false)
    setShowMaterialsSection(false)
    setShowRosterSection(false)
    setSeriesMode(false)
    setSessionStep(1)
    const defaultStart = addDays(mondayOf(todayIn(data?.timeZone || DEFAULT_TIME_ZONE)), 7)
    setSeries({
      title: '',
      daysOfWeek: [],
      time: '09:00',
      durationMinutes: 60,
      startDate: defaultStart,
      lengthMode: 'count',
      totalSessions: 12,
      endDate: '',
    })
    setActivity(null)
    setRecord(null)
    setDirty(false)
  }
  async function editSession(s?: LearningSession, prefilledActivityId?: string, openPicker?: boolean) {
    if (dirty && !(await confirm({ title: 'Discard unsaved changes?', description: 'Your changes have not been saved and will be lost.', variant: 'warning', confirmLabel: 'Discard' }))) return
    const c =
      data?.classes.find((c) => c.id === s?.class_id) || data?.classes.find((c) => !c.archived)
    const actId = prefilledActivityId ? prefilledActivityId : s ? (s.activity_id ?? null) : null
    const initialTitle = s
      ? s.activity_snapshot?.title || (s as any).title || (s as any).custom_topic || ''
      : ''
    setSession(
      s
        ? {
            ...s,
            activity_id: actId,
            title: initialTitle,
            custom_topic: initialTitle,
            materials: (s as any).materials || s.activity_snapshot?.materials || '',
            resources: s.activity_snapshot?.resources || [],
            starts_at: zonedInput(s.starts_at, s.timezone),
            ends_at: zonedInput(s.ends_at, s.timezone),
          }
        : {
            version: 0,
            class_id: c?.id || '',
            activity_id: actId,
            title: '',
            custom_topic: '',
            materials: '',
            resources: [],
            student_ids: activeRosterIds(c?.student_ids, data?.students),
            guide_ids: activeRosterIds(c?.guide_ids, data?.teachers),
            starts_at: `${todayIn(data?.timeZone || DEFAULT_TIME_ZONE)}T09:00`,
            ends_at: `${todayIn(data?.timeZone || DEFAULT_TIME_ZONE)}T10:00`,
            timezone: data?.timeZone || DEFAULT_TIME_ZONE,
            status: 'planned',
            private_notes: '',
            adaptations: {},
          },
    )
    setSessionActivitySearch('')
    setShowSwapActivityPicker(openPicker === true)
    setShowActivityPicker(openPicker === true)
    setShowMaterialsSection(false)
    setShowRosterSection(false)
    setSeriesMode(false)
    setSessionStep(1)
    const defaultStart = addDays(mondayOf(todayIn(data?.timeZone || DEFAULT_TIME_ZONE)), 7)
    setSeries({
      title: '',
      daysOfWeek: [],
      time: '09:00',
      durationMinutes: 60,
      startDate: defaultStart,
      lengthMode: 'count',
      totalSessions: 12,
      endDate: '',
    })
    setActivity(null)
    setRecord(null)
    setDirty(false)
  }
  const updateActivity = (patch: Partial<ActivityForm>) => {
    setActivity((a) => (a ? { ...a, ...patch } : null))
    setDirty(true)
  }
  const updateSession = (patch: Partial<SessionForm>) => {
    setSession((s) => (s ? { ...s, ...patch } : null))
    setError('')
    setDirty(true)
  }
  const [generatingSessionMeet, setGeneratingSessionMeet] = useState(false)
  const [generateSessionMeetError, setGenerateSessionMeetError] = useState<string | null>(null)
  const applyMeetingUrlToSession = (url: string) => {
    setSession((curr) => {
      if (!curr) return null
      // Clean out any meeting URLs mistakenly placed in resources to avoid validation schema errors
      const cleanResources = (curr.resources || []).filter(
        (r) => !r.url || (!/(meet\.google\.com|zoom\.us|teams\.microsoft\.com)/i.test(r.url) && r.title !== 'Online Meeting'),
      )
      const currentNotes = curr.private_notes || ''
      const cleanedNotes = currentNotes
        .split('\n')
        .filter((line) => !line.trim().toLowerCase().startsWith('meeting:'))
        .join('\n')
        .trim()
      const nextNotes = url
        ? cleanedNotes
          ? `${cleanedNotes}\nMeeting: ${url}`
          : `Meeting: ${url}`
        : cleanedNotes

      return {
        ...curr,
        resources: cleanResources,
        private_notes: nextNotes,
      }
    })
    setDirty(true)
  }
  const handleGenerateSessionMeet = async () => {
    setGeneratingSessionMeet(true)
    setGenerateSessionMeetError(null)
    try {
      const res = await fetch('/api/integrations/google/generate-meet', { method: 'POST' })
      const data = await res.json()
      if (!res.ok || data.error) {
        setGenerateSessionMeetError(data.error || 'Failed to generate Meet link')
      } else if (data?.meetUrl) {
        applyMeetingUrlToSession(data.meetUrl)
      }
    } catch (e: any) {
      setGenerateSessionMeetError(e.message || 'An error occurred')
    } finally {
      setGeneratingSessionMeet(false)
    }
  }
  const updateSessionDateTime = (newDate: string, newTime: string, durationMinutes: number) => {
    setSession((curr) => {
      if (!curr) return null
      const validDate = newDate || todayIn(curr.timezone || DEFAULT_TIME_ZONE)
      const validTime = newTime || '09:00'
      const validDuration = durationMinutes > 0 ? durationMinutes : 60

      const [year, month, day] = validDate.split('-').map(Number)
      const [hours, mins] = validTime.split(':').map(Number)
      const startDate = new Date(year, month - 1, day, hours, mins)
      const endDate = new Date(startDate.getTime() + validDuration * 60 * 1000)
      const pad = (n: number) => String(n).padStart(2, '0')

      const nextStartsAt = `${validDate}T${pad(hours)}:${pad(mins)}`
      const nextEndsAt = `${endDate.getFullYear()}-${pad(endDate.getMonth() + 1)}-${pad(endDate.getDate())}T${pad(endDate.getHours())}:${pad(endDate.getMinutes())}`

      return {
        ...curr,
        starts_at: nextStartsAt,
        ends_at: nextEndsAt,
      }
    })
    setError('')
    setDirty(true)
  }
  const applyDurationPreset = (minutes: number) => {
    setSession((curr) => {
      if (!curr) return null
      let startIso = curr.starts_at
      if (!startIso) {
        const now = new Date()
        now.setMinutes(0, 0, 0)
        now.setHours(now.getHours() + 1)
        const pad = (n: number) => String(n).padStart(2, '0')
        startIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`
      }
      const [dPart, tPart] = startIso.split('T')
      if (dPart && tPart) {
        const [year, month, day] = dPart.split('-').map(Number)
        const [hours, mins] = tPart.split(':').map(Number)
        const startDate = new Date(year, month - 1, day, hours, mins)
        const endDate = new Date(startDate.getTime() + minutes * 60 * 1000)
        const pad = (n: number) => String(n).padStart(2, '0')
        const endStr = `${endDate.getFullYear()}-${pad(endDate.getMonth() + 1)}-${pad(endDate.getDate())}T${pad(endDate.getHours())}:${pad(endDate.getMinutes())}`
        return { ...curr, starts_at: startIso, ends_at: endStr }
      }
      return curr
    })
    setDirty(true)
  }
  const updateRecord = (patch: Partial<LearningRecord>) => {
    setRecord((r) => (r ? { ...r, ...patch } : null))
    setDirty(true)
  }
  if (!data)
    return (
      <div className={panel}>
        <p
          role={error ? 'alert' : undefined}
          className={error ? 'text-sm text-red-700' : 'text-sm text-slate-500'}
        >
          {error || 'Loading learning workspace…'}
        </p>
        {error && (
          <Button
            variant="outline"
            onClick={() => {
              setError('')
              void refresh().catch((e) => setError(e.message))
            }}
          >
            Try again
          </Button>
        )}
      </div>
    )
  if (mode === 'period-attendance') {
    const timeZone = data.timeZone || DEFAULT_TIME_ZONE
    const classrooms = data.classes.filter((classroom) => !classroom.archived)
    const classroomId = classrooms.some((classroom) => classroom.id === attendanceClass)
      ? attendanceClass
      : classrooms[0]?.id || ''
    const date = isDateString(attendanceDate) ? attendanceDate : todayIn(timeZone)
    const periods = data.sessions.filter((period) =>
      period.class_id === classroomId && period.status !== 'cancelled' &&
      localDateTime(period.starts_at, timeZone).date === date,
    )
    const period = periods.find((candidate) => candidate.id === attendancePeriod) || periods[0]
    const periodTime = new Intl.DateTimeFormat('en-CA', { timeZone, timeStyle: 'short' })

    return (
      <div className="space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold text-[var(--navy)]">Period attendance</h1>
          <div className="flex flex-wrap items-center gap-4 text-sm font-medium">
            <Link className="underline" href={classroomId ? `/sessions?class=${encodeURIComponent(classroomId)}` : '/sessions'}>Bell schedule</Link>
            <Link className="underline" href="/attendance">Daily attendance</Link>
          </div>
        </header>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-sm font-medium">
            <span>Classroom</span>
            <select className={select} value={classroomId} disabled={busy} onChange={(e) => setAttendanceClass(e.target.value)}>
              {!classrooms.length && <option value="">No classrooms</option>}
              {classrooms.map((classroom) => <option key={classroom.id} value={classroom.id}>{classroom.name}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium">
            <span>Date</span>
            <input className={select} type="date" value={date} disabled={busy} onChange={(e) => setAttendanceDate(e.target.value)} />
          </label>
          <label className="space-y-1 text-sm font-medium">
            <span>Period</span>
            <select className={select} value={period?.id || ''} disabled={busy} onChange={(e) => setAttendancePeriod(e.target.value)}>
              {!periods.length && <option value="">No scheduled periods</option>}
              {periods.map((item) => (
                <option key={item.id} value={item.id}>
                  {periodTime.format(new Date(item.starts_at))} · {item.activity_snapshot?.title || (item as any).title || (item as any).custom_topic || 'Class Session'}
                </option>
              ))}
            </select>
          </label>
        </div>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {notice && (
          <div role="status" className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-medium text-[var(--emerald-dark)] animate-fade-in">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice('')}
              className="ml-3 text-emerald-700 hover:text-emerald-900 font-bold text-base leading-none"
              aria-label="Dismiss notice"
            >
              ×
            </button>
          </div>
        )}
        {period?.student_ids.length ? (
          <section aria-label="Period roster" className="divide-y divide-[var(--line)] rounded-[13px] border border-[var(--line)] bg-white">
            {period.student_ids.map((studentId) => {
              const student = data.students.find((person) => person.id === studentId)
              if (!student) return null
              const current = data.records.find((item) => item.session_id === period.id && item.student_id === studentId)
                || blankRecord(period.id, studentId)
              return (
                <label key={studentId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                  <span className="font-medium">{name(student)}</span>
                  <select
                    className={`${select} max-w-40`}
                    aria-label={`Attendance for ${name(student)}`}
                    value={current.attendance}
                    disabled={busy}
                    onChange={(e) => void save({ ...current, action: 'record', attendance: e.target.value })}
                  >
                    {ATTENDANCE.map((status) => <option key={status} value={status}>{status === 'unknown' ? 'Not recorded' : label(status)}</option>)}
                  </select>
                </label>
              )
            })}
          </section>
        ) : (
          <p className={panel}>{period ? 'No students are assigned to this period.' : 'No periods are scheduled for this classroom and date.'}</p>
        )}
      </div>
    )
  }
  const sessions =
    mode === 'today' && !showAll
      ? data.sessions.filter(
          (s) =>
            s.status === 'planned' &&
            new Intl.DateTimeFormat('en-CA', { timeZone: s.timezone }).format(
              new Date(s.starts_at),
            ) === new Intl.DateTimeFormat('en-CA', { timeZone: s.timezone }).format(new Date()),
        )
      : data.sessions
  const isOperator = data.role === 'operator'
  const compact = mode !== 'today'
  const heading = headingOverride ?? (
    mode === 'activities'
      ? isOperator
        ? 'Activities'
        : 'Unit activities'
      : mode === 'progress'
        ? isOperator
          ? 'Progress'
          : 'Observations and family updates'
        : mode === 'today'
          ? 'Today’s sessions'
          : isOperator
            ? 'Schedule'
            : 'Learning sessions')
  const Title = isOperator && mode !== 'today' ? 'h1' : 'h2'
  const nowMs = new Date().getTime()
  const startMs = (s: LearningSession) => Date.parse(s.starts_at)
  const scoped = classParam ? data.sessions.filter((s) => s.class_id === classParam) : data.sessions
  const upcoming = scoped.filter((s) => Date.parse(s.ends_at) >= nowMs).sort((a, b) => startMs(a) - startMs(b))
  const past = scoped.filter((s) => Date.parse(s.ends_at) < nowMs).sort((a, b) => startMs(b) - startMs(a))
  const openSession = scoped.find((s) => s.id === openId)
  const weekEnd = weekOf ? addDays(weekOf, 6) : undefined
  const listed = weekOf && weekEnd && mode === 'sessions'
    ? scoped.filter((item) => {
        const day = localDateTime(item.starts_at, data.timeZone || DEFAULT_TIME_ZONE).date
        return (day >= weekOf && day <= weekEnd) || item.id === openId
      }).sort((a, b) => startMs(a) - startMs(b))
    : compact
    ? [
        ...(openSession && !upcoming.includes(openSession) && !(showPast && past.includes(openSession))
          ? [openSession]
          : []),
        ...upcoming,
        ...(showPast ? past : []),
      ]
    : sessions
  const classFilterName = data.classes.find((c) => c.id === classParam)?.name
  const activityText = activityQuery.trim().toLowerCase()
  const archivedActivityCount = data.activities.filter((a) => a.archived).length
  const shownActivities = data.activities.filter(
    (a) =>
      (showArchivedActivities || !a.archived) &&
      (!activityPlan || a.plan_id === activityPlan) &&
      (!activityText ||
        `${a.title} ${a.unit_title} ${data.plans.find((p) => p.id === a.plan_id)?.title ?? ''}`
          .toLowerCase()
          .includes(activityText)),
  )
  const visibleActivities = shownActivities.slice(0, activityLimit)
  const cls = data.classes.find((c) => c.id === session?.class_id),
    eligibleStudents = data.students.filter(
      (person) => cls?.student_ids.includes(person.id) && person.status === 'active',
    ),
    eligibleTeachers = data.teachers.filter(
      (person) => cls?.guide_ids.includes(person.id) && person.status === 'active',
    ),
    plan = data.plans.find((p) => p.id === activity?.plan_id),
    recordSession = data.sessions.find((s) => s.id === record?.session_id)
  const renderActivityForm = (inline: boolean) => activity ? (
      <form
        className={inline ? 'space-y-4 border-t border-[var(--line)] pt-4' : panel}
        onSubmit={async (e) => {
          e.preventDefault()
          if (
            await save({
              action: 'activity',
              ...activity,
              goals: activity.goalText
                .split('\n')
                .map((x) => x.trim())
                .filter(Boolean),
            })
          )
            setActivity(null)
        }}
      >
        <h3 className="font-semibold">{activity.id ? 'Edit activity' : 'New activity'}</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm">
            Curriculum
            <select
              required
              className={select}
              value={activity.plan_id}
              onChange={(e) => {
                const p = data.plans.find((p) => p.id === e.target.value)
                updateActivity({
                  plan_id: e.target.value,
                  unit_index: 0,
                  goalText: p?.units[0]?.goals.join('\n') || '',
                })
              }}
            >
              <option value="">Choose curriculum</option>
              {data.plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Unit
            <select
              required
              className={select}
              value={activity.unit_index}
              onChange={(e) =>
                updateActivity({
                  unit_index: Number(e.target.value),
                  goalText: plan?.units[Number(e.target.value)]?.goals.join('\n') || '',
                })
              }
            >
              {plan?.units.map((u, i) => (
                <option key={i} value={i}>
                  {i + 1}. {u.title}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!activity.id && (
          <div className="rounded-lg bg-slate-50 p-3">
            <button
 type="button"
 aria-expanded={legacyOpen}
 className="flex items-center gap-1.5 text-sm font-medium"
 onClick={() => setLegacyOpen(!legacyOpen)}
 >
 <DisclosureChevron open={legacyOpen} />
 Use an existing lesson or course
 </button>
 {legacyOpen && (
 <>
            <p className="my-2 text-xs text-slate-500">
              Creates a reviewed activity reference. The original record is kept.
            </p>
            <select
              aria-label="Existing teaching reference"
              className={select}
              value={legacy}
              onChange={(e) => setLegacy(e.target.value)}
            >
              <option value="">Choose a reference</option>
              {data.lessons.map((l) => (
                <option key={l.id} value={'lesson:' + l.id}>
                  Lesson · {l.title}
                </option>
              ))}
              {data.courses.map((l) => (
                <option key={l.id} value={'course:' + l.id}>
                  Course · {l.title}
                </option>
              ))}
            </select>
            <Button
              className="mt-2"
              type="button"
              variant="outline"
              disabled={!legacy}
              onClick={() => {
                const [type, id] = legacy.split(':')
                const l = (type === 'lesson' ? data.lessons : data.courses).find(
                  (l) => l.id === id,
                )
                if (l)
                  updateActivity({
                    title: l.title,
                    instructions: [l.introduction, l.main_activity, l.homework, l.description]
                      .filter(Boolean)
                      .join('\n\n'),
                    materials: l.materials?.join('\n') || '',
                    goalText: l.objectives?.join('\n') || activity.goalText,
                    legacy_id: id,
                    legacy_type: type as 'lesson' | 'course',
                  })
              }}
            >
              Use reference as draft
            </Button>
          </>
 )}
 </div>
        )}
        <label className="block text-sm">
          Activity title
          <Input
            required
            maxLength={160}
            value={activity.title}
            onChange={(e) => updateActivity({ title: e.target.value })}
          />
        </label>
        <label className="block text-sm">
          Student instructions
          <Textarea
            required
            maxLength={100000}
            value={activity.instructions}
            onChange={(e) => updateActivity({ instructions: e.target.value })}
          />
        </label>
        <label className="block text-sm">
          Learning goals · one per line
          <Textarea
            maxLength={50000}
            value={activity.goalText}
            onChange={(e) => updateActivity({ goalText: e.target.value })}
          />
        </label>
        <label className="block text-sm">
          Materials
          <Textarea
            maxLength={5000}
            value={activity.materials}
            onChange={(e) => updateActivity({ materials: e.target.value })}
          />
        </label>
        <ResourceEditor
          items={activity.resources}
          onChange={(resources) => updateActivity({ resources })}
          files={data.files}
        />
        {activity.id && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={activity.archived}
              onChange={(e) => updateActivity({ archived: e.target.checked })}
            />
            Archive activity
          </label>
        )}
        <div className="flex gap-3">
          <Button disabled={busy}>{busy ? 'Saving…' : 'Save activity'}</Button>
          <Button type="button" variant="outline" onClick={close}>
            Cancel
          </Button>
        </div>
      </form>
  ) : null
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Title
            className={
              isOperator && mode !== 'today'
                ? 'text-2xl font-bold text-[var(--navy)]'
                : 'text-xl font-semibold'
            }
          >
            {heading}
          </Title>
          <p className="mt-1 text-sm text-slate-500">
            {mode === 'activities'
              ? 'Create reusable activities inside your curriculum units.'
              : mode === 'progress'
                ? 'Record learning evidence, then choose what to share with families.'
                : mode === 'today'
                  ? 'Activities, people and time, connected to the same learning goals.'
                  : 'Plan sessions, then open one to take attendance and record progress.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {mode !== 'progress' && mode !== 'activities' && (
            googleStatus === null ? (
              <div className="h-9 w-44 rounded-lg bg-slate-100/70 animate-pulse border border-slate-200/60" />
            ) : googleStatus.connected ? (
              <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/90 px-3 py-1.5 text-xs font-medium text-emerald-900 shadow-2xs">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="truncate max-w-[200px]" title={googleStatus.email}>
                    Google: <span className="font-semibold">{googleStatus.email || 'Connected'}</span>
                  </span>
                </span>
                <button
                  type="button"
                  disabled={disconnectingGoogle}
                  onClick={disconnectGoogle}
                  className="ml-0.5 text-[11px] font-medium text-slate-500 underline transition-colors hover:text-red-600 disabled:opacity-50"
                  title="Disconnect Google account"
                >
                  {disconnectingGoogle ? '…' : 'Disconnect'}
                </button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  window.location.href = '/api/integrations/google/auth?returnTo=/sessions'
                }}
                className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:text-slate-900 shadow-2xs"
              >
                <GoogleIcon className="h-4 w-4 shrink-0" />
                Connect Google Calendar
              </Button>
            )
          )}
          {mode === 'activities' ? (
            <Button
              variant={activity ? 'outline' : undefined}
              disabled={busy}
              onClick={() => {
                if (!data.plans.length) {
                  setError('Curriculum setup is required first. Activities are organized inside curriculum units. Please set up curriculum first.')
                  return
                }
                editActivity()
              }}
            >
              Create activity
            </Button>
          ) : mode === 'today' ? (
            <Link href="/sessions" className="text-sm underline">
              All sessions →
            </Link>
          ) : (
            mode !== 'progress' && (
              <Button
                disabled={busy}
                onClick={() => {
                  if (!data.classes.some((c) => !c.archived)) {
                    setError('You need at least one active class before scheduling sessions. Please set up a class first.')
                    return
                  }
                  editSession()
                }}
              >
                Schedule a session
              </Button>
            )
          )}
          {mode === 'today' && (
            <Button variant="outline" onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Today only' : 'Show all'}
            </Button>
          )}
        </div>
      </header>
      {/* Prerequisite and setup guidance banners */}
      {mode === 'activities' && !data.plans.length && (
        <div
          role="region"
          aria-label="Setup guidance"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/90 p-4 text-amber-900 shadow-xs"
        >
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-amber-950 flex items-center gap-1.5">
              <Info className="h-4 w-4 shrink-0 text-amber-700" />
              Curriculum outline required
            </h2>
            <p className="text-sm text-amber-800">
              Activities belong inside curriculum units. Create at least one curriculum plan before adding activities.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={starting}
              onClick={() => void startStarterCurriculum()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--emerald)] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[var(--emerald-dark)] disabled:pointer-events-none disabled:opacity-60"
            >
              {starting ? 'Creating starter plan…' : 'Create starter curriculum plan'}
            </button>
            <Link
              href="/curriculum"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 shadow-xs hover:bg-amber-50"
            >
              Go to Curriculum Setup →
            </Link>
          </div>
        </div>
      )}
      {mode === 'sessions' && !data.classes.some((c) => !c.archived) && (
        <div
          role="region"
          aria-label="Setup guidance"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/90 p-4 text-amber-900 shadow-xs"
        >
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-amber-950 flex items-center gap-1.5">
              <Info className="h-4 w-4 shrink-0 text-amber-700" />
              Active class required
            </h2>
            <p className="text-sm text-amber-800">
              Sessions are scheduled for specific classes and cohorts. Create your first grade and section in Classes before scheduling.
            </p>
          </div>
          <Link
            href="/classes"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--navy)] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[var(--navy)]/90"
          >
            Go to Classes Setup →
          </Link>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <div role="status" className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-medium text-[var(--emerald-dark)] animate-fade-in">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="ml-3 text-emerald-700 hover:text-emerald-900 font-bold text-base leading-none"
            aria-label="Dismiss notice"
          >
            ×
          </button>
        </div>
      )}
      {activity && !activity.id && renderActivityForm(false)}
      {session && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto animate-fade-in">
          <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                if (sessionStep === 1) {
                  if (!session.class_id) {
                    setError('Choose a class for this session.')
                    return
                  }
                  if (!seriesMode && !session.title?.trim() && !session.custom_topic?.trim() && !session.activity_id) {
                    setError('Choose an activity or enter a session topic/title.')
                    return
                  }
                  if (seriesMode && !series.title.trim()) {
                    setError('Enter a subject / topic title for the series.')
                    return
                  }
                  setError('')
                  setSessionStep(2)
                  return
                }
                if (sessionStep === 2) {
                  setError('')
                  setSessionStep(3)
                  return
                }
                // Step 3: Final submit
                if (seriesMode && !session.id) {
                  if (!session.class_id) {
                    setError('Choose a class for this series.')
                    return
                  }
                  if (!session.student_ids.length || !session.guide_ids.length) {
                    setError(`Choose at least one student and teacher from ${cls?.name || 'this class'}.`)
                    return
                  }
                  if (seriesPreview.error) {
                    setError(seriesPreview.error)
                    return
                  }
                  if (!seriesPreview.drafts.length) {
                    setError('No sessions match these settings. Adjust the days or dates.')
                    return
                  }
                  const payloadSessions = seriesPreview.drafts.map((d) => ({
                    class_id: d.class_id,
                    activity_id: null,
                    title: d.title,
                    topic: d.topic,
                    custom_topic: d.custom_topic,
                    student_ids: d.student_ids,
                    guide_ids: d.guide_ids,
                    starts_at: d.starts_at,
                    ends_at: d.ends_at,
                    timezone: d.timezone,
                    status: 'planned' as const,
                    private_notes: session.private_notes || d.private_notes || '',
                    resources: (session.resources || []).filter(
                      (r) => !r.url || (!/(meet\.google\.com|zoom\.us|teams\.microsoft\.com)/i.test(r.url) && r.title !== 'Online Meeting'),
                    ),
                    adaptations: {},
                  }))
                  const count = payloadSessions.length
                  if (
                    await save({
                      action: 'batch_sessions',
                      class_id: session.class_id,
                      sessions: payloadSessions,
                    })
                  ) {
                    setNotice(
                      `${count} session${count === 1 ? '' : 's'} scheduled successfully for ${cls?.name || 'this class'}. You can attach or customize activities for individual sessions anytime from the calendar.`,
                    )
                    setSession(null)
                    setSeriesMode(false)
                    setSessionStep(1)
                  }
                  return
                }
                if (!session.student_ids.length) {
                  setError(`Choose at least one student from ${cls?.name || 'this class'}.`)
                  return
                }
                if (!session.guide_ids.length) {
                  setError(`Choose at least one teacher from ${cls?.name || 'this class'}.`)
                  return
                }
                if (!session.activity_id && !session.title?.trim() && !session.custom_topic?.trim()) {
                  setError('Choose an activity or enter a session topic/title.')
                  return
                }
                try {
                  if (
                    await save({
                      action: 'session',
                      ...session,
                      title: session.title || session.custom_topic || '',
                      custom_topic: session.custom_topic || session.title || '',
                      starts_at: zonedIso(session.starts_at, session.timezone),
                      ends_at: zonedIso(session.ends_at, session.timezone),
                      resources: (session.resources || []).filter(
                        (r) => !r.url || (!/(meet\.google\.com|zoom\.us|teams\.microsoft\.com)/i.test(r.url) && r.title !== 'Online Meeting'),
                      ),
                    })
                  ) {
                    setSession(null)
                    setSessionStep(1)
                  }
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Check the times.')
                }
              }}
              className="flex flex-col flex-1 min-h-0"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-[var(--line)] px-6 py-4 bg-slate-50/80">
                <div>
                  <h3 className="font-bold text-lg text-[var(--navy)]">
                    {session.id ? 'Edit Session' : 'Schedule a Session'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Step {sessionStep} of 3: {sessionStep === 1 ? 'Details & Timing' : sessionStep === 2 ? 'Content & Materials' : 'Roster & Review'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={close}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 transition-colors"
                  aria-label="Close"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* 3-Step Stepper Navigation */}
              <div className="border-b border-[var(--line)] bg-white px-6 py-2.5">
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { step: 1, label: 'Details & Timing' },
                    { step: 2, label: 'Content & Materials' },
                    { step: 3, label: 'Roster & Review' },
                  ].map(({ step, label }) => {
                    const active = sessionStep === step
                    const completed = sessionStep > step
                    return (
                      <button
                        key={step}
                        type="button"
                        onClick={() => {
                          if (step < sessionStep) {
                            setError('')
                            setSessionStep(step as 1 | 2 | 3)
                          } else if (step === 2 && sessionStep === 1) {
                            if (!session.class_id) {
                              setError('Choose a class for this session.')
                              return
                            }
                            if (!seriesMode && !session.title?.trim() && !session.custom_topic?.trim() && !session.activity_id) {
                              setError('Choose an activity or enter a session topic/title.')
                              return
                            }
                            if (seriesMode && !series.title.trim()) {
                              setError('Enter a subject / topic title for the series.')
                              return
                            }
                            setError('')
                            setSessionStep(2)
                          } else if (step === 3) {
                            if (!session.class_id) {
                              setError('Choose a class for this session.')
                              return
                            }
                            if (!seriesMode && !session.title?.trim() && !session.custom_topic?.trim() && !session.activity_id) {
                              setError('Choose an activity or enter a session topic/title.')
                              return
                            }
                            if (seriesMode && !series.title.trim()) {
                              setError('Enter a subject / topic title for the series.')
                              return
                            }
                            setError('')
                            setSessionStep(3)
                          }
                        }}
                        className={`flex items-center gap-2 pb-1 text-xs font-semibold border-b-2 transition-colors text-left ${
                          active
                            ? 'border-[var(--navy)] text-[var(--navy)]'
                            : completed
                              ? 'border-emerald-500 text-emerald-700'
                              : 'border-transparent text-slate-400 hover:text-slate-600'
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                            active
                              ? 'bg-[var(--navy)] text-white'
                              : completed
                                ? 'bg-emerald-500 text-white'
                                : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {completed ? '✓' : step}
                        </span>
                        <span className="truncate">{label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {error && (
                  <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    {error}
                  </p>
                )}

                {/* Step 1: Details & Timing */}
                {sessionStep === 1 && (
                  <div className="space-y-4">
                    {!session.id && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setSeriesMode(false)}
                          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                            !seriesMode
                              ? 'bg-[var(--navy)] text-white'
                              : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Single session
                        </button>
                        <button
                          type="button"
                          onClick={() => setSeriesMode(true)}
                          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                            seriesMode
                              ? 'bg-[var(--navy)] text-white'
                              : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Course / subject series
                        </button>
                      </div>
                    )}

                    <div className="space-y-1">
                      <label className="text-sm font-medium text-slate-700">
                        Class <span className="text-red-500">*</span>
                      </label>
                      <select
                        required
                        disabled={Boolean(session.id)}
                        className={select}
                        value={session.class_id}
                        onChange={(e) => {
                          const c = data.classes.find((c) => c.id === e.target.value)
                          updateSession({
                            class_id: e.target.value,
                            student_ids: activeRosterIds(c?.student_ids, data.students),
                            guide_ids: activeRosterIds(c?.guide_ids, data.teachers),
                            adaptations: {},
                          })
                        }}
                      >
                        <option value="">Choose class</option>
                        {data.classes
                          .filter((c) => !c.archived)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </select>
                    </div>

                    {!seriesMode ? (
                      <>
                        <div className="space-y-1.5">
                          <label className="text-sm font-medium text-slate-700">
                            Session Topic / Subject Title <span className="text-red-500">*</span>
                          </label>
                          <Input
                            placeholder="e.g. Mathematics, Morning Circle, Science Workshop..."
                            value={session.title || session.custom_topic || ''}
                            onChange={(e) =>
                              updateSession({
                                title: e.target.value,
                                custom_topic: e.target.value,
                              })
                            }
                            className="text-sm"
                            required={!session.activity_id}
                          />
                          {cls?.custom_subjects?.length ? (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <span className="text-xs text-slate-400 font-medium mr-1">Quick select:</span>
                              {cls.custom_subjects.map((subject) => (
                                <button
                                  key={subject.id}
                                  type="button"
                                  onClick={() => {
                                    updateSession({
                                      title: subject.name,
                                      custom_topic: subject.name,
                                    })
                                    if (subject.duration_minutes) {
                                      applyDurationPreset(subject.duration_minutes)
                                    }
                                  }}
                                  className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${
                                    (session.title === subject.name || session.custom_topic === subject.name)
                                      ? 'border-[var(--emerald-dark)] bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'
                                      : 'border-[var(--line)] bg-white text-[var(--slate)] hover:text-[var(--navy)]'
                                  }`}
                                >
                                  {subject.name}
                                </button>
                              ))}
                            </div>
                          ) : null}
                          {!session.activity_id && (
                            <p className="text-xs text-slate-500">
                              Runs as an independent learning block (curriculum activities can also be attached in Step 2).
                            </p>
                          )}
                        </div>

                        {(() => {
                          const defaultDate = todayIn(session.timezone || data?.timeZone || DEFAULT_TIME_ZONE)
                          let sessionDate = defaultDate
                          let sessionStartTime = '09:00'
                          if (session.starts_at) {
                            const [dPart, tPart] = session.starts_at.split('T')
                            if (dPart) sessionDate = dPart
                            if (tPart) sessionStartTime = tPart.slice(0, 5)
                          }
                          const currentDuration = (() => {
                            if (!session.starts_at || !session.ends_at) return 60
                            try {
                              const [d1, t1] = session.starts_at.split('T')
                              const [d2, t2] = session.ends_at.split('T')
                              if (!d1 || !t1 || !d2 || !t2) return 60
                              const [y1, m1, day1] = d1.split('-').map(Number)
                              const [h1, min1] = t1.split(':').map(Number)
                              const [y2, m2, day2] = d2.split('-').map(Number)
                              const [h2, min2] = t2.split(':').map(Number)
                              const sMs = new Date(y1, m1 - 1, day1, h1, min1).getTime()
                              const eMs = new Date(y2, m2 - 1, day2, h2, min2).getTime()
                              const diff = Math.round((eMs - sMs) / 60000)
                              return diff > 0 ? diff : 60
                            } catch {
                              return 60
                            }
                          })()

                          const formattedPreview = (() => {
                            try {
                              if (!session.starts_at) return null
                              const [d, t] = session.starts_at.split('T')
                              if (!d || !t) return null
                              const [y, m, day] = d.split('-').map(Number)
                              const [h, min] = t.split(':').map(Number)
                              const startDate = new Date(y, m - 1, day, h, min)

                              let endDate: Date | null = null
                              if (session.ends_at) {
                                const [ed, et] = session.ends_at.split('T')
                                if (ed && et) {
                                  const [ey, em, eday] = ed.split('-').map(Number)
                                  const [eh, emin] = et.split(':').map(Number)
                                  endDate = new Date(ey, em - 1, eday, eh, emin)
                                }
                              }
                              const dateFormatted = new Intl.DateTimeFormat('en-US', {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              }).format(startDate)
                              const startTimeFormatted = new Intl.DateTimeFormat('en-US', {
                                hour: 'numeric',
                                minute: '2-digit',
                                hour12: true,
                              }).format(startDate)
                              const endTimeFormatted = endDate
                                ? new Intl.DateTimeFormat('en-US', {
                                    hour: 'numeric',
                                    minute: '2-digit',
                                    hour12: true,
                                  }).format(endDate)
                                : ''

                              return (
                                <div className="flex items-center gap-2 rounded-lg bg-emerald-50/80 border border-emerald-200/60 px-3 py-2 text-xs font-medium text-emerald-900 mt-1">
                                  <span className="text-emerald-700">📅</span>
                                  <span>
                                    <strong className="font-semibold">{dateFormatted}</strong> · {startTimeFormatted} – {endTimeFormatted} ({currentDuration} min)
                                  </span>
                                </div>
                              )
                            } catch {
                              return null
                            }
                          })()

                          return (
                            <div className="space-y-3 rounded-xl border border-[var(--line)] bg-slate-50/50 p-4">
                              <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                                    <Calendar className="h-3.5 w-3.5 text-[var(--emerald-dark)]" />
                                    Session Date
                                  </label>
                                  <DatePicker
                                    required
                                    value={sessionDate}
                                    onChange={(val) => updateSessionDateTime(val, sessionStartTime, currentDuration)}
                                  />
                                </div>
                                <div className="space-y-1.5">
                                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                                    <Clock className="h-3.5 w-3.5 text-[var(--emerald-dark)]" />
                                    Start Time
                                  </label>
                                  <TimeDropdown
                                    required
                                    value={sessionStartTime}
                                    onChange={(val) => updateSessionDateTime(sessionDate, val, currentDuration)}
                                  />
                                </div>
                              </div>

                              <div className="space-y-1.5 pt-1">
                                <label className="text-xs font-bold text-slate-700">Duration</label>
                                <div className="flex flex-wrap items-center gap-2">
                                  {[
                                    { minutes: 30, label: '30m' },
                                    { minutes: 45, label: '45m' },
                                    { minutes: 60, label: '60m' },
                                    { minutes: 90, label: '90m' },
                                    { minutes: 120, label: '2h' },
                                  ].map(({ minutes, label }) => {
                                    const isSelected = currentDuration === minutes
                                    return (
                                      <button
                                        key={minutes}
                                        type="button"
                                        onClick={() => updateSessionDateTime(sessionDate, sessionStartTime, minutes)}
                                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors shadow-2xs ${
                                          isSelected
                                            ? 'border-[var(--emerald-dark)] bg-[var(--emerald-dark)] text-white'
                                            : 'border-[var(--line)] bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                                        }`}
                                      >
                                        {label}
                                      </button>
                                    )
                                  })}

                                  <div className="flex items-center gap-1.5 pl-1">
                                    <span className="text-xs text-slate-500 font-medium">Custom:</span>
                                    <div className="relative flex items-center">
                                      <Input
                                        type="number"
                                        min="5"
                                        max="720"
                                        step="5"
                                        value={currentDuration || ''}
                                        onChange={(e) => {
                                          const val = parseInt(e.target.value, 10)
                                          if (!isNaN(val) && val > 0) {
                                            updateSessionDateTime(sessionDate, sessionStartTime, val)
                                          }
                                        }}
                                        placeholder="60"
                                        className="h-8 w-20 bg-white text-xs font-semibold text-center pr-6"
                                      />
                                      <span className="absolute right-2 text-[10px] text-slate-400 font-medium pointer-events-none">min</span>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {formattedPreview}
                            </div>
                          )
                        })()}
                      </>
                    ) : (
                      <div className="space-y-4 rounded-xl border border-[var(--line)] bg-slate-50/50 p-4">
                        <div>
                          <h4 className="text-sm font-bold text-[var(--navy)] flex items-center gap-1.5">
                            <Layers className="h-4 w-4 text-[var(--emerald-dark)]" />
                            Course / subject series
                          </h4>
                          <p className="text-xs text-slate-500">
                            Schedule a whole subject at once. Doodlepad creates one planned session per chosen day.
                          </p>
                        </div>

                        <div className="space-y-1">
                          <label className="text-sm font-medium text-slate-700">Subject / topic title</label>
                          <Input
                            placeholder="e.g. Algebra Foundations, Term 1 Reading..."
                            value={series.title}
                            onChange={(e) => updateSeries({ title: e.target.value })}
                            className="text-sm"
                          />
                          {cls?.custom_subjects?.length ? (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {cls.custom_subjects.map((subject) => (
                                <button
                                  key={subject.id}
                                  type="button"
                                  onClick={() =>
                                    updateSeries({
                                      title: subject.name,
                                      daysOfWeek:
                                        subject.preferred_days && subject.preferred_days.length
                                          ? subject.preferred_days.map((d) => d.toLowerCase())
                                          : series.daysOfWeek,
                                      time: subject.default_time || series.time,
                                      durationMinutes: subject.duration_minutes || series.durationMinutes,
                                    })
                                  }
                                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                                    series.title === subject.name
                                      ? 'border-[var(--emerald-dark)] bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'
                                      : 'border-[var(--line)] bg-white text-[var(--slate)] hover:text-[var(--navy)]'
                                  }`}
                                >
                                  {subject.name}
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </div>

                        <div className="space-y-1">
                          <label className="text-sm font-medium text-slate-700">Recurring days</label>
                          <div className="flex flex-wrap gap-2">
                            {([
                              ['monday', 'Mon'],
                              ['tuesday', 'Tue'],
                              ['wednesday', 'Wed'],
                              ['thursday', 'Thu'],
                              ['friday', 'Fri'],
                              ['saturday', 'Sat'],
                              ['sunday', 'Sun'],
                            ] as const).map(([value, labelText]) => {
                              const on = series.daysOfWeek.includes(value)
                              return (
                                <button
                                  key={value}
                                  type="button"
                                  onClick={() =>
                                    updateSeries({
                                      daysOfWeek: on
                                        ? series.daysOfWeek.filter((d) => d !== value)
                                        : [...series.daysOfWeek, value],
                                    })
                                  }
                                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                                    on
                                      ? 'bg-[var(--navy)] text-white'
                                      : 'bg-white border border-[var(--line)] text-[var(--slate)] hover:text-[var(--navy)]'
                                  }`}
                                >
                                  {labelText}
                                </button>
                              )
                            })}
                          </div>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-3">
                          <label className="text-sm">
                            Start time
                            <Input
                              type="time"
                              value={series.time}
                              onChange={(e) => updateSeries({ time: e.target.value })}
                            />
                          </label>
                          <label className="text-sm">
                            Duration
                            <select
                              className={select}
                              value={series.durationMinutes}
                              onChange={(e) => updateSeries({ durationMinutes: Number(e.target.value) })}
                            >
                              {[30, 45, 60, 90, 120].map((m) => (
                                <option key={m} value={m}>
                                  {m} minutes
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="text-sm">
                            Starting date
                            <Input
                              type="date"
                              value={series.startDate}
                              onChange={(e) => updateSeries({ startDate: e.target.value })}
                            />
                          </label>
                        </div>

                        <div className="space-y-2">
                          <label className="text-sm font-medium text-slate-700">Series length</label>
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                            <label className="flex items-center gap-2 text-sm">
                              <input
                                type="radio"
                                name="series-length"
                                checked={series.lengthMode === 'count'}
                                onChange={() => updateSeries({ lengthMode: 'count' })}
                              />
                              By number of sessions
                              <Input
                                type="number"
                                min={1}
                                max={200}
                                disabled={series.lengthMode !== 'count'}
                                value={series.totalSessions}
                                onChange={(e) => updateSeries({ totalSessions: Number(e.target.value) })}
                                className="w-20"
                              />
                            </label>
                            <label className="flex items-center gap-2 text-sm">
                              <input
                                type="radio"
                                name="series-length"
                                checked={series.lengthMode === 'range'}
                                onChange={() => updateSeries({ lengthMode: 'range' })}
                              />
                              By term / end date
                              <Input
                                type="date"
                                disabled={series.lengthMode !== 'range'}
                                value={series.endDate}
                                onChange={(e) => updateSeries({ endDate: e.target.value })}
                              />
                            </label>
                          </div>
                        </div>

                        <div
                          className={`rounded-lg p-3 text-sm ${
                            seriesPreview.error
                              ? 'bg-amber-50 text-amber-900'
                              : seriesPreview.drafts.length
                                ? 'bg-emerald-50 text-[var(--emerald-dark)]'
                                : 'bg-[var(--bg-soft)] text-[var(--slate)]'
                          }`}
                        >
                          {seriesPreview.error ? (
                            <p>{seriesPreview.error}</p>
                          ) : seriesPreview.drafts.length ? (
                            <p>
                              <span className="font-semibold">
                                {seriesPreview.drafts.length} session
                                {seriesPreview.drafts.length === 1 ? '' : 's'} scheduled:
                              </span>{' '}
                              {(() => {
                                const fmt = (iso: string) =>
                                  new Intl.DateTimeFormat('en-CA', {
                                    timeZone: session.timezone || data.timeZone || DEFAULT_TIME_ZONE,
                                    month: 'short',
                                    day: 'numeric',
                                  }).format(new Date(iso))
                                const dates = seriesPreview.drafts.map((d) => fmt(d.starts_at))
                                const lastIso = seriesPreview.drafts[seriesPreview.drafts.length - 1].starts_at
                                const lastYear = new Intl.DateTimeFormat('en-CA', {
                                  timeZone: session.timezone || data.timeZone || DEFAULT_TIME_ZONE,
                                  year: 'numeric',
                                }).format(new Date(lastIso))
                                const lead = dates.slice(0, 3).join(', ')
                                return dates.length > 4
                                  ? `${lead} … ${dates[dates.length - 1]}, ${lastYear}`
                                  : `${dates.join(', ')}, ${lastYear}`
                              })()}
                            </p>
                          ) : (
                            <p>Add a title, days, and length to preview the schedule.</p>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="space-y-1">
                      <label className="text-sm font-medium text-slate-700">Time zone</label>
                      <select
                        required
                        className={select}
                        value={session.timezone}
                        onChange={(e) => updateSession({ timezone: e.target.value })}
                      >
                        {session.timezone && !COMMON_TIME_ZONES.some((tz) => tz.value === session.timezone) && (
                          <option value={session.timezone}>{session.timezone}</option>
                        )}
                        {COMMON_TIME_ZONES.map((tz) => (
                          <option key={tz.value} value={tz.value}>
                            {tz.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {/* Step 2: Content & Materials */}
                {sessionStep === 2 && (
                  <div className="space-y-4">
                    {/* Curriculum Activity Picker */}
                    {session.activity_id ? (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <BookOpen className="h-4 w-4 text-emerald-600 shrink-0" />
                          <div className="min-w-0">
                            <span className="text-xs font-semibold text-emerald-800 block">Curriculum Activity Attached</span>
                            <span className="text-sm font-bold text-[var(--navy)] truncate block">
                              {data.activities.find((a) => a.id === session.activity_id)?.title || 'Activity'}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => { setShowActivityPicker(true); setShowSwapActivityPicker(true) }}
                            className="text-xs bg-white"
                          >
                            Swap
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => { updateSession({ activity_id: null }); setShowActivityPicker(false); setShowSwapActivityPicker(false) }}
                            className="text-xs text-slate-600 hover:text-red-600 bg-white"
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowActivityPicker((v) => !v)}
                        className={`flex w-full items-center justify-between rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors ${
                          showActivityPicker
                            ? 'border-[var(--navy)] bg-[var(--bg-soft)] text-[var(--navy)]'
                            : 'border-[var(--line)] bg-white text-slate-600 hover:text-[var(--navy)] hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <BookOpen className="h-4 w-4" />
                          <span>{showActivityPicker ? 'Hide Activity Picker' : '+ Attach Curriculum Activity (optional)'}</span>
                        </div>
                        <span className="text-xs text-slate-400 font-normal">Browse library</span>
                      </button>
                    )}

                    {((showActivityPicker && !session.activity_id) || showSwapActivityPicker) ? (
                      <div className="space-y-2.5 rounded-xl border border-[var(--line)] bg-slate-50/50 p-4">
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                            <Input
                              placeholder="Search curriculum activities (title, unit, objectives)..."
                              value={sessionActivitySearch}
                              onChange={(e) => setSessionActivitySearch(e.target.value)}
                              className="pl-8 text-xs bg-white"
                            />
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => { setShowActivityPicker(false); setShowSwapActivityPicker(false) }}
                            className="text-xs"
                          >
                            <X className="h-3 w-3 mr-1" />Close
                          </Button>
                        </div>
                        <div className="max-h-56 overflow-y-auto space-y-2 rounded-lg border border-[var(--line)] bg-white p-2">
                          {(() => {
                            const q = sessionActivitySearch.trim().toLowerCase()
                            const allUnarchived = data.activities.filter((a) => !a.archived)
                            const classActs = available(cls)
                            const filtered = allUnarchived.filter((act) => {
                              if (!q) return true
                              return (
                                act.title.toLowerCase().includes(q) ||
                                (act.unit_title && act.unit_title.toLowerCase().includes(q)) ||
                                (act.instructions && act.instructions.toLowerCase().includes(q)) ||
                                (act.materials && act.materials.toLowerCase().includes(q)) ||
                                (act.goals && act.goals.some((g) => g.toLowerCase().includes(q)))
                              )
                            })
                            if (filtered.length === 0) {
                              return (
                                <div className="p-3 space-y-2 text-center">
                                  <p className="text-xs text-slate-500">
                                    {q ? 'No curriculum activities match your search.' : 'No curriculum activities in library yet.'}
                                  </p>
                                  {!q && (
                                    <div className="flex flex-wrap items-center justify-center gap-2">
                                      <button
                                        type="button"
                                        disabled={startingStarterActivities}
                                        onClick={() => void handleGenerateStarterActivities()}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:pointer-events-none disabled:opacity-60"
                                      >
                                        {startingStarterActivities ? 'Adding…' : 'Add Starter Activity Pack (4)'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => editActivity()}
                                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50"
                                      >
                                        <Plus className="h-3 w-3" /> Create new activity
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )
                            }
                            return filtered.map((act) => {
                              const isAttached = session.activity_id === act.id
                              const isAssignedToClass = classActs.some((ca) => ca.id === act.id)
                              return (
                                <div
                                  key={act.id}
                                  className={`flex items-center justify-between gap-3 rounded-lg border p-2.5 transition-colors ${
                                    isAttached
                                      ? 'border-emerald-300 bg-emerald-50/70'
                                      : 'border-slate-200 bg-white hover:bg-slate-50'
                                  }`}
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[11px] font-medium text-slate-500 truncate">
                                        {act.unit_title || 'General'}
                                      </span>
                                      {isAssignedToClass && (
                                        <span className="rounded bg-blue-50 px-1.5 py-0.2 text-[10px] font-medium text-blue-700 border border-blue-200">
                                          Class Unit
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs font-bold text-slate-800 truncate">{act.title}</p>
                                    {act.goals?.length ? (
                                      <p className="text-[11px] text-slate-500 truncate">{act.goals[0]}</p>
                                    ) : null}
                                  </div>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant={isAttached ? 'outline' : 'default'}
                                    onClick={() => {
                                      updateSession({
                                        activity_id: act.id,
                                        title: session.title || act.title,
                                        custom_topic: session.custom_topic || act.title,
                                      })
                                      setShowActivityPicker(false)
                                      setShowSwapActivityPicker(false)
                                    }}
                                    className={`text-xs shrink-0 ${
                                      isAttached
                                        ? 'border-emerald-300 text-emerald-700'
                                        : 'bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]'
                                    }`}
                                  >
                                    {isAttached ? (
                                      <><Check className="h-3 w-3 mr-1 text-emerald-600" />Attached</>
                                    ) : (
                                      'Attach'
                                    )}
                                  </Button>
                                </div>
                              )
                            })
                          })()}
                        </div>
                      </div>
                    ) : null}

                    {/* Session Materials & Resources */}
                    <div className="space-y-3 rounded-xl border border-[var(--line)] bg-slate-50/50 p-4">
                      <div>
                        <h4 className="text-sm font-bold text-[var(--navy)] flex items-center gap-1.5">
                          <Presentation className="h-4 w-4 text-slate-500" />
                          Session Materials & Resources
                        </h4>
                        <p className="text-xs text-slate-500">
                          Attach PDFs, slides, images or web links for this session.
                        </p>
                      </div>
                      <ResourceEditor
                        items={session.resources || []}
                        onChange={(res) => updateSession({ resources: res })}
                        files={data.files}
                      />
                      <label className="block text-sm">
                        Prep notes (text / links)
                        <Textarea
                          rows={2}
                          maxLength={5000}
                          placeholder="Reading links, documents, video URLs, or notes..."
                          value={session.materials || ''}
                          onChange={(e) => updateSession({ materials: e.target.value })}
                          className="mt-1"
                        />
                      </label>
                    </div>

                    {/* Online meeting link */}
                    {(() => {
                      const meetingResource = session.resources?.find(
                        (r) => r.title === 'Online Meeting' || (r.url && /(meet\.google\.com|zoom\.us|teams\.microsoft\.com)/i.test(r.url)),
                      )
                      const currentMeetUrl = meetingResource?.url || findMeetingUrl(session.private_notes, session.resources) || ''
                      const provider = currentMeetUrl ? detectMeetingProvider(currentMeetUrl) : null
                      return (
                        <div className="space-y-2 rounded-xl border border-[var(--line)] bg-white p-3.5 shadow-2xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="text-xs font-bold text-[var(--navy)] flex items-center gap-1.5">
                              <Video className="h-4 w-4 text-emerald-600" />
                              Online meeting link (Google Meet, Zoom, Teams)
                            </label>
                            {googleStatus?.connected ? (
                              <span className="text-[11px] font-medium text-emerald-700 flex items-center gap-1">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 inline-block" />
                                Connected as {googleStatus.email || 'Google'}
                              </span>
                            ) : (
                              <a
                                href="/api/integrations/google/auth?returnTo=/sessions"
                                className="text-[11px] font-medium text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1"
                              >
                                <GoogleIcon className="h-3 w-3" />
                                Connect Google
                              </a>
                            )}
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <Input
                              type="text"
                              inputMode="url"
                              placeholder="https://meet.google.com/xxx-yyyy-zzz or Zoom link"
                              value={currentMeetUrl}
                              onChange={(e) => {
                                applyMeetingUrlToSession(e.target.value.trim())
                              }}
                              className="text-xs"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              disabled={generatingSessionMeet || Boolean(currentMeetUrl?.trim()) || !googleStatus?.connected}
                              onClick={() => void handleGenerateSessionMeet()}
                              className="shrink-0 gap-1.5 border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 hover:text-emerald-900 font-medium text-xs h-9 px-3 disabled:opacity-50 disabled:pointer-events-none"
                            >
                              {generatingSessionMeet ? (
                                <svg className="h-3.5 w-3.5 animate-spin text-emerald-700" viewBox="0 0 24 24" fill="none">
                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                                </svg>
                              ) : (
                                <Video className="h-3.5 w-3.5 text-emerald-700" />
                              )}
                              {generatingSessionMeet ? 'Generating…' : 'Generate Google Meet Link'}
                            </Button>
                          </div>
                          {generateSessionMeetError && (
                            <p className="text-[11px] text-red-600 font-medium mt-1.5">{generateSessionMeetError}</p>
                          )}
                          {!googleStatus?.connected && !currentMeetUrl && (
                            <p className="text-[11px] text-slate-500 font-medium mt-1.5 flex items-center gap-1">
                              <Info className="h-3 w-3" /> Connect Google above to generate Meet links
                            </p>
                          )}
                          {provider && (
                            <span
                              className="text-xs font-semibold flex items-center gap-1"
                              style={{ color: provider.color }}
                            >
                              <span
                                className="h-2 w-2 rounded-full inline-block"
                                style={{ backgroundColor: provider.color }}
                              />
                              {provider.label} detected
                            </span>
                          )}
                          {seriesMode && !session.id ? (
                            <p className="text-[11px] text-slate-500">
                              <strong className="font-semibold text-slate-700">Note:</strong> A link added here applies to all sessions in this series.
                            </p>
                          ) : null}
                        </div>
                      )
                    })()}
                  </div>
                )}

                {/* Step 3: Roster & Review */}
                {sessionStep === 3 && (
                  <div className="space-y-4">
                    {/* Summary preview card */}
                    <div className="rounded-xl border border-[var(--line)] bg-slate-50/70 p-4 space-y-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Session Summary</h4>
                      <div className="grid gap-2 sm:grid-cols-2 text-xs">
                        <div>
                          <span className="text-slate-400 font-medium block">Class:</span>
                          <span className="font-semibold text-slate-800">{cls?.name || 'No class selected'}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium block">Subject / Topic:</span>
                          <span className="font-semibold text-slate-800">
                            {seriesMode && !session.id
                              ? (series.title || 'Course Series')
                              : (session.title || session.custom_topic || 'Untitled Session')}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium block">Schedule / Timing:</span>
                          <span className="font-semibold text-slate-800">
                            {seriesMode && !session.id
                              ? `${series.daysOfWeek.map((d) => d.slice(0, 3).toUpperCase()).join(', ')} at ${series.time} (${series.durationMinutes}m) · ${seriesPreview.drafts.length} sessions`
                              : `${session.starts_at ? new Date(session.starts_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : 'Not set'} - ${session.ends_at ? new Date(session.ends_at).toLocaleTimeString([], { timeStyle: 'short' }) : ''}`}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium block">Curriculum Activity:</span>
                          <span className="font-semibold text-slate-800">
                            {session.activity_id
                              ? (data.activities.find((a) => a.id === session.activity_id)?.title || 'Activity Attached')
                              : 'None (standalone block)'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium block">Materials & Links:</span>
                          <span className="font-semibold text-slate-800">
                            {(session.resources?.length || 0)} item{(session.resources?.length || 0) === 1 ? '' : 's'}
                            {session.materials?.trim() ? ' + prep notes' : ''}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium block">Roster Headcount:</span>
                          <span className="font-semibold text-slate-800">
                            {session.student_ids.length} student{session.student_ids.length === 1 ? '' : 's'}, {session.guide_ids.length} guide{session.guide_ids.length === 1 ? '' : 's'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Student & Guide Roster */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-white px-4 py-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-800">
                            {session.student_ids.length} student{session.student_ids.length === 1 ? '' : 's'} & {session.guide_ids.length} guide{session.guide_ids.length === 1 ? '' : 's'} assigned
                          </p>
                          <p className="text-xs text-slate-500">
                            {cls?.name ? `From ${cls.name}` : 'Select roster'}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setShowRosterSection((v) => !v)}
                          className="text-xs"
                        >
                          {showRosterSection ? 'Hide Roster' : 'Customize Roster'}
                        </Button>
                      </div>

                      {showRosterSection && (
                        <div className="space-y-4 rounded-xl border border-[var(--line)] bg-slate-50/50 p-4">
                          <fieldset>
                            <legend className="mb-2 text-sm font-semibold text-slate-800">Students in this session</legend>
                            <div className="flex flex-wrap gap-4">
                              {eligibleStudents.map((p) => (
                                <label className="flex items-center gap-2 text-sm" key={p.id}>
                                  <input
                                    type="checkbox"
                                    checked={session.student_ids.includes(p.id)}
                                    onChange={(e) =>
                                      updateSession({
                                        student_ids: e.target.checked
                                          ? [...new Set([...session.student_ids, p.id])]
                                          : session.student_ids.filter((id) => id !== p.id),
                                        adaptations: Object.fromEntries(
                                          Object.entries(session.adaptations).filter(([id]) => id !== p.id),
                                        ),
                                      })
                                    }
                                  />
                                  {name(p)}
                                </label>
                              ))}
                            </div>
                          </fieldset>
                          <fieldset>
                            <legend className="mb-2 text-sm font-semibold text-slate-800">Teachers / Guides</legend>
                            <div className="flex flex-wrap gap-4">
                              {eligibleTeachers.map((p) => (
                                <label className="flex items-center gap-2 text-sm" key={p.id}>
                                  <input
                                    type="checkbox"
                                    checked={session.guide_ids.includes(p.id)}
                                    onChange={(e) =>
                                      updateSession({
                                        guide_ids: e.target.checked
                                          ? [...new Set([...session.guide_ids, p.id])]
                                          : session.guide_ids.filter((id) => id !== p.id),
                                      })
                                    }
                                  />
                                  {name(p)}
                                </label>
                              ))}
                            </div>
                          </fieldset>
                        </div>
                      )}
                    </div>

                    {/* Private notes & student adaptations */}
                    <details className="rounded-xl border border-[var(--line)] bg-white p-3.5">
                      <summary className="cursor-pointer text-xs font-semibold text-slate-700">
                        Private notes & student adaptations
                      </summary>
                      <div className="mt-3 space-y-3">
                        {session.student_ids.map((id) => (
                          <label key={id} className="block text-xs font-medium text-slate-700">
                            {name(data.students.find((p) => p.id === id))} · adaptation
                            <Textarea
                              maxLength={2000}
                              value={session.adaptations[id] || ''}
                              onChange={(e) =>
                                updateSession({
                                  adaptations: { ...session.adaptations, [id]: e.target.value },
                                })
                              }
                              className="mt-1"
                            />
                          </label>
                        ))}
                        <label className="block text-xs font-medium text-slate-700">
                          Private session notes
                          <Textarea
                            maxLength={5000}
                            value={session.private_notes}
                            onChange={(e) => updateSession({ private_notes: e.target.value })}
                            className="mt-1"
                          />
                        </label>
                      </div>
                    </details>

                    {/* Session status selector (if standalone / !seriesMode) */}
                    {!seriesMode && Boolean(session.id) && (
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-700">Session status</label>
                        <select
                          className={select}
                          value={session.status}
                          onChange={(e) => updateSession({ status: e.target.value as SessionForm['status'] })}
                        >
                          {['planned', 'completed', 'cancelled'].map((s) => (
                            <option key={s} value={s}>
                              {label(s)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-between border-t border-[var(--line)] bg-slate-50/80 px-6 py-4">
                <div>
                  {Boolean(session?.id) && (
                    <Button type="button" variant="destructive" onClick={() => handleDeleteSession(session.id)}>Delete Session</Button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {sessionStep === 1 && (
                    <>
                      <Button type="button" variant="outline" onClick={close}>
                        Cancel
                      </Button>
                    <Button
                      type="button"
                      onClick={() => {
                        if (!session.class_id) {
                          setError('Choose a class for this session.')
                          return
                        }
                        if (!seriesMode && !session.title?.trim() && !session.custom_topic?.trim() && !session.activity_id) {
                          setError('Choose an activity or enter a session topic/title.')
                          return
                        }
                        if (seriesMode && !series.title.trim()) {
                          setError('Enter a subject / topic title for the series.')
                          return
                        }
                        setError('')
                        setSessionStep(2)
                      }}
                      className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]"
                    >
                      Next: Content & Materials →
                    </Button>
                  </>
                )}

                {sessionStep === 2 && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => { setError(''); setSessionStep(1) }}
                    >
                      ← Back
                    </Button>
                    <Button
                      type="button"
                      onClick={() => { setError(''); setSessionStep(3) }}
                      className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]"
                    >
                      Next: Roster & Review →
                    </Button>
                  </>
                )}

                {sessionStep === 3 && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => { setError(''); setSessionStep(2) }}
                    >
                      ← Back
                    </Button>
                    <Button
                      type="submit"
                      disabled={
                        busy ||
                        !session.student_ids.length ||
                        !session.guide_ids.length ||
                        (seriesMode && !session.id && !seriesPreview.drafts.length)
                      }
                      className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]"
                    >
                      {busy
                        ? 'Saving…'
                        : session.id
                          ? 'Save Changes'
                          : seriesMode
                            ? `Schedule ${seriesPreview.drafts.length || ''} session${seriesPreview.drafts.length === 1 ? '' : 's'}`.replace('  ', ' ')
                            : 'Schedule Session'}
                    </Button>
                  </>
                )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
      <Dialog
        open={Boolean(record && recordSession)}
        onOpenChange={async (open) => {
          if (!open) {
            if (dirty && !(await confirm({ title: 'Discard unsaved changes?', description: 'Your changes have not been saved and will be lost.', variant: 'warning', confirmLabel: 'Discard' }))) return
            setRecord(null)
            setDirty(false)
          }
        }}
      >
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto p-6">
          {record && recordSession && (
            <>
              <DialogHeader>
                <DialogTitle>Attendance &amp; Observation</DialogTitle>
                <DialogDescription>
                  {name(data.students.find((p) => p.id === record.student_id))} &middot;{' '}
                  {recordSession.activity_snapshot?.title || (recordSession as any).title || (recordSession as any).custom_topic || 'Session'}
                </DialogDescription>
              </DialogHeader>
              <form
                className="space-y-4 mt-2"
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (await save({ action: 'record', ...record })) {
                    setRecord(null)
                    setDirty(false)
                  }
                }}
              >
                <div>
                  <p className="mb-2 text-sm font-semibold">Attendance</p>
                  <div className="flex flex-wrap gap-2">
                    {ATTENDANCE.map((v) => {
                      const colorMap: Record<string, { active: string; idle: string }> = {
                        present:  { active: 'bg-emerald-600 text-white border-emerald-600', idle: 'border-emerald-200 text-emerald-700 hover:bg-emerald-50' },
                        late:     { active: 'bg-amber-500 text-white border-amber-500',    idle: 'border-amber-200 text-amber-700 hover:bg-amber-50' },
                        absent:   { active: 'bg-rose-600 text-white border-rose-600',       idle: 'border-rose-200 text-rose-700 hover:bg-rose-50' },
                        excused:  { active: 'bg-blue-600 text-white border-blue-600',       idle: 'border-blue-200 text-blue-700 hover:bg-blue-50' },
                        unknown:  { active: 'bg-slate-400 text-white border-slate-400',     idle: 'border-slate-200 text-slate-500 hover:bg-slate-50' },
                      }
                      const c = colorMap[v] ?? colorMap.unknown
                      return (
                        <button
                          key={v}
                          type="button"
                          onClick={() => updateRecord({ attendance: v })}
                          className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${record.attendance === v ? c.active : c.idle}`}
                        >
                          {label(v)}
                        </button>
                      )
                    })}
                  </div>
                </div>
                <p className="text-xs text-slate-500">
                  Completion describes participation. Understanding describes observed evidence.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  {(
                    [
                      { key: 'completion', values: COMPLETION },
                      { key: 'understanding', values: UNDERSTANDING },
                    ] as const
                  ).map((field) => (
                    <label key={field.key} className="text-sm capitalize">
                      {field.key}
                      <select
                        className={select}
                        value={record[field.key]}
                        onChange={(e) => updateRecord({ [field.key]: e.target.value })}
                      >
                        {field.values.map((s) => (
                          <option key={s} value={s}>
                            {label(s)}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                {(recordSession.activity_snapshot?.goals || []).length > 0 && (
                  <fieldset>
                    <legend className="mb-2 text-sm font-semibold">Learning goals observed</legend>
                    {(recordSession.activity_snapshot?.goals || []).map((g) => (
                      <label className="mb-2 flex gap-2 text-sm" key={g}>
                        <input
                          type="checkbox"
                          checked={record.goal_refs.includes(g)}
                          onChange={(e) =>
                            updateRecord({
                              goal_refs: e.target.checked
                                ? [...record.goal_refs, g]
                                : record.goal_refs.filter((x) => x !== g),
                            })
                          }
                        />
                        {g}
                      </label>
                    ))}
                  </fieldset>
                )}
                <label className="block text-sm">
                  Private observation{' '}
                  <span className="font-normal text-slate-400">(teachers &amp; staff only)</span>
                  <Textarea
                    maxLength={5000}
                    value={record.private_note}
                    onChange={(e) => updateRecord({ private_note: e.target.value })}
                  />
                </label>
                <label className="block text-sm">
                  Feedback visible to student
                  <Textarea
                    maxLength={5000}
                    value={record.student_feedback}
                    onChange={(e) => updateRecord({ student_feedback: e.target.value })}
                  />
                </label>
                <label className="block text-sm">
                  Family update draft
                  <Textarea
                    maxLength={5000}
                    value={record.family_update}
                    onChange={(e) => updateRecord({ family_update: e.target.value })}
                  />
                </label>
                <p className="text-xs text-slate-500">
                  Saving keeps the family update as a draft. Publish it separately after reviewing.
                </p>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={async () => {
                      if (dirty && !(await confirm({ title: 'Discard unsaved changes?', description: 'Your changes have not been saved and will be lost.', variant: 'warning', confirmLabel: 'Discard' }))) return
                      setRecord(null)
                      setDirty(false)
                    }}
                  >
                    Cancel
                  </Button>
                  <Button disabled={busy}>{busy ? 'Saving…' : 'Save Attendance & Observation'}</Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
      {mode === 'sessions' && calendar}


      {mode === 'activities' ? (
        <div className="space-y-4">
          {!data.activities.length && (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
                <BookOpen className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-base font-semibold text-slate-900">No unit activities yet</h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
                {data.plans.length === 0 ? (
                  <>
                    Activities are organized into curriculum units. Create your first curriculum plan to start designing learning activities.
                  </>
                ) : (
                  <>
                    Your curriculum plans are ready. Add your first learning activity with instructions, materials, and resources.
                  </>
                )}
              </p>
              <div className="mt-5 flex justify-center gap-3">
                {data.plans.length === 0 ? (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={starting}
                      onClick={() => void startStarterCurriculum()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--emerald)] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[var(--emerald-dark)] disabled:opacity-60"
                    >
                      {starting ? 'Creating starter plan…' : 'Create starter curriculum plan'}
                    </button>
                    <Link
                      href="/curriculum"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
                    >
                      Go to Curriculum Setup →
                    </Link>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button
                      disabled={startingStarterActivities}
                      onClick={() => void handleGenerateStarterActivities()}
                    >
                      {startingStarterActivities ? 'Adding starter pack…' : 'Add Starter Activity Pack'}
                    </Button>
                    <Button variant="outline" onClick={() => editActivity()}>
                      Create custom activity
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}
          {data.activities.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <Input
                aria-label="Search activities"
                placeholder="Search activities"
                className="max-w-xs"
                value={activityQuery}
                onChange={(e) => {
                  setActivityQuery(e.target.value)
                  setActivityLimit(ACTIVITY_PAGE)
                }}
              />
              {data.plans.length > 1 && (
                <select
                  aria-label="Filter by curriculum"
                  className="h-10 max-w-64 rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
                  value={activityPlan}
                  onChange={(e) => {
                    setActivityPlan(e.target.value)
                    setActivityLimit(ACTIVITY_PAGE)
                  }}
                >
                  <option value="">All curriculum</option>
                  {data.plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              )}
              {archivedActivityCount > 0 && (
                <label className="flex items-center gap-2 text-sm text-slate-500">
                  <input
                    type="checkbox"
                    checked={showArchivedActivities}
                    onChange={(e) => {
                      setShowArchivedActivities(e.target.checked)
                      setActivityLimit(ACTIVITY_PAGE)
                    }}
                  />
                  Show archived ({archivedActivityCount})
                </label>
              )}
              <p className="text-sm text-slate-500 sm:ml-auto">
                {shownActivities.length} {shownActivities.length === 1 ? 'activity' : 'activities'}
              </p>
            </div>
          )}
          {data.activities.length > 0 && !shownActivities.length && (
            <p className="text-sm text-slate-500">No activities match your search.</p>
          )}
          {visibleActivities.map((a) => {
            const editing = activity?.id === a.id
            const open = activityOpen === a.id || editing
            const objectives = summarizeObjectives(a.goals)
            const hasDetails = Boolean(a.instructions.trim()) || a.resources.length > 0
            return (
              <article key={a.id} className={panel}>
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    aria-expanded={open}
                    disabled={editing}
                    className="flex min-w-0 flex-1 items-start gap-2 text-left"
                    onClick={() => setActivityOpen(activityOpen === a.id ? null : a.id)}
                  >
                    <DisclosureChevron open={open} className="mt-1" />
                    <span className="min-w-0">
                      <span className="block font-semibold">
                        {a.title}
                        {a.archived ? ' · Archived' : ''}
                      </span>
                      <span className="mt-1 block text-xs text-slate-500">
                        {data.plans.find((p) => p.id === a.plan_id)?.title} · {a.unit_title}
                        {a.legacy_id ? ' · Imported from an earlier lesson' : ''}
                      </span>
                      {(() => {
                        const { tags } = extractActivityTags(a, data.plans.find((p) => p.id === a.plan_id)?.title)
                        return (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                              {tags.subject}
                            </span>
                            <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                              {tags.ageGroup}
                            </span>
                            {tags.learningFocus && (
                              <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                                {tags.learningFocus}
                              </span>
                            )}
                          </div>
                        )
                      })()}
                      {!editing && (
                        <span className="mt-1.5 block line-clamp-2 text-sm text-slate-600">
                          {objectives.shown.length
                            ? objectives.shown.join(' · ') +
                              (objectives.more ? ` · +${objectives.more} more` : '')
                            : 'No learning objectives yet'}
                        </span>
                      )}
                    </span>
                  </button>
                  {!editing && (
                    <div className="flex shrink-0 items-center gap-2">
                      <Link
                        href={`/sessions?scheduleActivity=${encodeURIComponent(a.id)}`}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs font-semibold text-[var(--navy)] shadow-2xs hover:bg-slate-50"
                      >
                        <Calendar className="h-3 w-3" />
                        Schedule →
                      </Link>
                      <Button variant="outline" onClick={() => editActivity(a)}>
                        Edit
                      </Button>
                    </div>
                  )}
                </div>
                {editing ? (
                  renderActivityForm(true)
                ) : (
                  open &&
                  (hasDetails ? (
                    <div className="space-y-3 border-t border-[var(--line)] pt-3">
                      {a.instructions.trim() && (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Student instructions
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">
                            {a.instructions}
                          </p>
                        </div>
                      )}
                      <ResourceLinks items={a.resources} />
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500">No instructions or resources yet.</p>
                  ))
                )}
              </article>
            )
          })}
          {shownActivities.length > visibleActivities.length && (
            <Button variant="outline" onClick={() => setActivityLimit((n) => n + ACTIVITY_PAGE)}>
              Show more ({shownActivities.length - visibleActivities.length} left)
            </Button>
          )}
        </div>
      ) : (
        mode !== 'progress' && scheduleView !== 'calendar' && (
          <div className="space-y-4">
            {classFilterName && (
              <p className="text-sm text-slate-500">
                Showing sessions for {classFilterName}.{' '}
                <Link className="underline" href={weekOf ? `/sessions?week=${weekOf}` : '/sessions'}>
                  Show all classes
                </Link>
              </p>
            )}
            {!listed.length && (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 text-blue-800">
                  <Calendar className="h-6 w-6" />
                </div>
                <h3 className="mt-3 text-base font-semibold text-slate-900">
                  {mode === 'today' ? 'No sessions scheduled for today' : weekOf ? 'No sessions this week' : 'No upcoming sessions'}
                </h3>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
                  {mode === 'today' ? (
                    'Check upcoming sessions or schedule a new one for your classes.'
                  ) : !data.classes.some((c) => !c.archived) ? (
                    'Sessions require an active class cohort. Set up your grades and sections first.'
                  ) : (
                    'Schedule your first session. You can add or attach activities during or after scheduling.'
                  )}
                </p>
                <div className="mt-5 flex justify-center gap-3">
                  {!data.classes.some((c) => !c.archived) ? (
                    <Link
                      href="/classes"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[var(--navy)]/90"
                    >
                      Set up a class first →
                    </Link>
                  ) : (
                    <Button onClick={() => editSession()}>
                      Schedule a session
                    </Button>
                  )}
                </div>
              </div>
            )}
            {compact && listed.length > 0 && (
              <h2 className="text-sm font-semibold text-[var(--navy)]">{weekOf ? 'Sessions this week' : 'Upcoming sessions'}</h2>
            )}
            {listed.map((s) => {
              const open = !compact || openId === s.id
              const done = Date.parse(s.ends_at) < nowMs
              const sessionClass = data.classes.find((c) => c.id === s.class_id)
              const meetUrl = getSessionMeetUrl(s, data.classes) || resolveMeetingUrl(s, sessionClass?.meet_url)
              return (
                <article
                  key={s.id}
                  id={`session-card-${s.id}`}
                  className={
                    open
                      ? 'scroll-mt-24 rounded-xl border border-indigo-200/90 border-l-[5px] border-l-indigo-600 bg-white p-5 space-y-4 shadow-md shadow-indigo-950/5 ring-1 ring-indigo-500/20 transition-all'
                      : 'scroll-mt-24 rounded-xl border border-slate-200/80 bg-white/90 p-5 space-y-4 hover:border-slate-300 hover:bg-white hover:shadow-xs shadow-2xs transition-all cursor-pointer'
                  }
                  onClick={() => {
                    if (compact && !open) {
                      setPicked({ from: urlSession, id: s.id })
                    }
                  }}
                >
                  <div
                    className={`flex flex-wrap items-start justify-between gap-3 ${compact && open ? 'cursor-pointer' : ''}`}
                    onClick={(e) => {
                      if (compact && open) {
                        setPicked({ from: urlSession, id: '' })
                      }
                    }}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {open && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50/80 px-2 py-0.5 text-[10px] font-bold text-indigo-700 uppercase tracking-wide">
                            Viewing
                          </span>
                        )}
                        <p className="text-xs text-slate-500">
                          {sessionClass?.name} ·{' '}
                          {done && s.status === 'planned' ? 'Past' : label(s.status)}
                        </p>
                      </div>
                      <h3
                        className={`mt-1 ${
                          open ? 'text-base font-bold text-slate-900' : 'font-semibold text-slate-800'
                        }`}
                      >
                        {s.activity_snapshot?.title || (s as any).title || (s as any).custom_topic || 'Class Session'}
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">{compact ? when(s) : stamp(s)}</p>
                      {data.assignments?.filter((a) => a.session_id === s.id || (Array.isArray((a as any).session_ids) && (a as any).session_ids.includes(s.id))).map((a) => (
                        <Link
                          key={a.id}
                          href={`/assignments#assignment-${a.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50/80 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors shadow-2xs"
                        >
                          <FileText className="h-3 w-3" />
                          Assignment: {a.title}
                        </Link>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={whiteboardHref(s.id, s.class_id)}
                        onClick={(e) => e.stopPropagation()}
                        title="Launch Live Whiteboard"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--navy)] shadow-2xs hover:bg-slate-50 transition-colors"
                      >
                        <Presentation className="h-3.5 w-3.5 text-indigo-600" />
                        Whiteboard
                      </Link>
                      {meetUrl ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors shadow-2xs"
                          title="Virtual Class Link"
                          onClick={(e) => {
                            e.stopPropagation()
                            openMeetingLinkModal(s)
                          }}
                        >
                          <Video className="h-3.5 w-3.5 text-emerald-600" />
                          Virtual Class
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-slate-400 hover:bg-slate-50 transition-colors shadow-2xs"
                          onClick={(e) => {
                            e.stopPropagation()
                            openMeetingLinkModal(s)
                          }}
                        >
                          <Video className="h-3.5 w-3.5 text-slate-500" />
                          + Add Virtual Class
                        </Button>
                      )}
                      {open && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 w-8 p-0 inline-flex items-center justify-center text-slate-600 hover:text-slate-900 rounded-lg"
                            title="Edit or reschedule session"
                            aria-label="Edit or reschedule session"
                            onClick={(e) => {
                              e.stopPropagation()
                              editSession(s)
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 w-8 p-0 inline-flex items-center justify-center text-slate-600 hover:text-slate-900 rounded-lg"
                            title="Duplicate session"
                            aria-label="Duplicate session"
                            onClick={(e) => {
                              e.stopPropagation()
                              duplicateSession(s)
                            }}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 w-8 p-0 inline-flex items-center justify-center text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200 rounded-lg"
                            title="Delete session"
                            aria-label="Delete session"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleDeleteSession(s.id)
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                      {compact && (
                        <Button
                          variant="outline"
                          aria-expanded={open}
                          onClick={(e) => {
                            e.stopPropagation()
                            setPicked({ from: urlSession, id: open ? '' : s.id })
                          }}
                          className={
                            open
                              ? 'bg-slate-100 text-slate-800 border-slate-300 hover:bg-slate-200 font-medium'
                              : undefined
                          }
                        >
                          {open ? 'Hide details' : 'Open'}
                        </Button>
                      )}
                    </div>
                  </div>
                  {open && (() => {
                    const currentTab = sessionTabs[s.id] || 'overview'
                    const whiteboardWork = ((s.activity_snapshot as any)?.whiteboard_work || []) as Array<{
                      saved_at: string
                      student_id: string
                      file_id: string
                      title: string
                    }>
                    const teacherSnapshots = (s.activity_snapshot?.resources || []).filter(
                      (r) => r.file_id && (r.title?.toLowerCase().includes('board') || r.title?.toLowerCase().includes('snapshot'))
                    )
                    const sessionDocs = (s.activity_snapshot?.resources || []).filter(
                      (r) => !(r.file_id && (r.title?.toLowerCase().includes('board') || r.title?.toLowerCase().includes('snapshot')))
                    )
                    const whiteboardCount = teacherSnapshots.length + whiteboardWork.length
                    const materialsCount = sessionDocs.length + ((s.activity_snapshot?.materials || (s as any).materials) ? 1 : 0)
                    const recordedCount = s.student_ids.filter((id) =>
                      data.records.some((r) => r.session_id === s.id && r.student_id === id),
                    ).length
                    const historyList = data.history.filter((h) => h.session_id === s.id)
                    const hasNotes = Boolean(s.private_notes) || historyList.length > 0
                    const isPopoverOpen = attendancePopoverSessionId === s.id

                    return (
                      <div className="space-y-3 pt-2">
                        {/* Zero-Scroll Tab Navigation */}
                        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2 text-xs">
                          <button
                            type="button"
                            onClick={() => setSessionTabs((prev) => ({ ...prev, [s.id]: 'overview' }))}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                              currentTab === 'overview'
                                ? 'bg-[var(--navy)] text-white shadow-2xs'
                                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                            }`}
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            Overview
                          </button>
                          <button
                            type="button"
                            onClick={() => setSessionTabs((prev) => ({ ...prev, [s.id]: 'materials' }))}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                              currentTab === 'materials'
                                ? 'bg-[var(--navy)] text-white shadow-2xs'
                                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                            }`}
                          >
                            <Paperclip className="h-3.5 w-3.5" />
                            Materials & Links
                            {materialsCount > 0 && (
                              <span
                                className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                                  currentTab === 'materials' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {materialsCount}
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSessionTabs((prev) => ({ ...prev, [s.id]: 'whiteboard' }))}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                              currentTab === 'whiteboard'
                                ? 'bg-[var(--navy)] text-white shadow-2xs'
                                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                            }`}
                          >
                            <Presentation className="h-3.5 w-3.5" />
                            Whiteboard Work
                            {whiteboardCount > 0 && (
                              <span
                                className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                                  currentTab === 'whiteboard' ? 'bg-white/20 text-white' : 'bg-indigo-100 text-indigo-800'
                                }`}
                              >
                                {whiteboardCount}
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSessionTabs((prev) => ({ ...prev, [s.id]: 'attendance' }))}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                              currentTab === 'attendance'
                                ? 'bg-[var(--navy)] text-white shadow-2xs'
                                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Attendance
                            {s.student_ids.length > 0 && (
                              <span
                                className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                                  currentTab === 'attendance' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {recordedCount}/{s.student_ids.length}
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSessionTabs((prev) => ({ ...prev, [s.id]: 'notes' }))}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                              currentTab === 'notes'
                                ? 'bg-[var(--navy)] text-white shadow-2xs'
                                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                            }`}
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Notes
                            {hasNotes && (
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  currentTab === 'notes' ? 'bg-white' : 'bg-amber-500'
                                }`}
                              />
                            )}
                          </button>
                        </div>

                        {/* Tab 1: Overview */}
                        {currentTab === 'overview' && (
                          <div className="space-y-3">
                            {s.activity_id ? (
                              <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
                                    <BookOpen className="h-3.5 w-3.5 text-emerald-600" />
                                    Curriculum Activity Attached
                                  </span>
                                  <span className="text-xs text-slate-500">
                                    {s.activity_snapshot?.unit_title || 'Curriculum Library'}
                                  </span>
                                </div>
                                <p className="text-sm font-semibold text-slate-800">{s.activity_snapshot?.title || 'Activity'}</p>
                                {s.activity_snapshot?.goals?.length ? (
                                  <div className="text-xs text-slate-600">
                                    <span className="font-medium text-slate-700">Objectives: </span>
                                    {s.activity_snapshot.goals.join('; ')}
                                  </div>
                                ) : null}
                                {s.activity_snapshot?.instructions && (
                                  <p className="whitespace-pre-wrap text-xs text-slate-600">
                                    <span className="font-medium text-slate-700">Instructions: </span>
                                    {s.activity_snapshot.instructions}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">Standalone Topic / Subject</span>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-xs h-6 bg-white"
                                    onClick={() => editSession(s, undefined, true)}
                                  >
                                    <BookOpen className="h-3.5 w-3.5 mr-1 text-slate-600" />
                                    Attach Activity
                                  </Button>
                                </div>
                                <p className="text-sm font-semibold text-slate-800">
                                  {(s as any).title || (s as any).custom_topic || s.activity_snapshot?.title || 'Class Session'}
                                </p>
                                <p className="text-xs text-slate-500">
                                  This session is scheduled as a standalone learning block. You can attach a curriculum activity from your library anytime.
                                </p>
                              </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs text-slate-600">
                              <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-2.5">
                                <span className="font-semibold text-slate-700 block mb-0.5">Cohort & Enrolled</span>
                                <span>{data.classes.find((c) => c.id === s.class_id)?.name || 'Class Cohort'} · {s.student_ids.length} student{s.student_ids.length === 1 ? '' : 's'}</span>
                              </div>
                              <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-2.5">
                                <span className="font-semibold text-slate-700 block mb-0.5">Assigned Guides</span>
                                <span>
                                  {data.teachers.filter((g) => s.guide_ids.includes(g.id)).map(name).join(', ') || 'No guides assigned'}
                                </span>
                              </div>
                              <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-2.5">
                                <span className="font-semibold text-slate-700 block mb-0.5">Schedule & Status</span>
                                <span>{stamp(s)} · <span className="font-medium text-slate-800">{label(s.status)}</span></span>
                              </div>
                            </div>

                            {meetUrl ? (
                              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5">
                                <div className="flex items-center gap-2 text-xs text-emerald-900 font-medium min-w-0">
                                  <Video className="h-4 w-4 text-emerald-600 shrink-0" />
                                  <span className="truncate">Online meeting link attached for remote learning</span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => openMeetingLinkModal(s)}
                                    className="h-7 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border-slate-300"
                                  >
                                    <Pencil className="h-3 w-3 mr-1 text-slate-500" />
                                    Change Link
                                  </Button>
                                  <a
                                    href={meetUrl.startsWith('http') ? meetUrl : `https://${meetUrl}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-700 transition-colors"
                                  >
                                    <Video className="h-3.5 w-3.5" />
                                    Join Virtual Class
                                  </a>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-slate-200 bg-slate-50/50 p-2.5">
                                <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
                                  <Video className="h-4 w-4 text-slate-400 shrink-0" />
                                  <span>No online meeting link attached for this session</span>
                                </div>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openMeetingLinkModal(s)}
                                  className="h-7 text-xs font-semibold text-slate-700 border-slate-300 bg-white hover:bg-slate-50"
                                >
                                  <Video className="h-3.5 w-3.5 mr-1 text-slate-500" />
                                  + Add Virtual Class
                                </Button>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Tab 2: Materials & Links */}
                        {currentTab === 'materials' && (
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                              <p className="text-xs font-semibold text-slate-700">Worksheets, Handouts & Web Resources</p>
                              <div className="flex flex-wrap items-center gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-xs bg-white h-7"
                                  onClick={() => {
                                    setAttachMaterialError(null)
                                    setAttachMaterialModal(s)
                                  }}
                                >
                                  <Paperclip className="h-3.5 w-3.5 mr-1" />
                                  Attach Material / PDF
                                </Button>
                                {!s.activity_id && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-xs bg-white h-7"
                                    onClick={() => editSession(s, undefined, true)}
                                  >
                                    <BookOpen className="h-3.5 w-3.5 mr-1 text-slate-600" />
                                    Attach Activity
                                  </Button>
                                )}
                              </div>
                            </div>

                            {(s.activity_snapshot?.materials || (s as any).materials) && (
                              <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-1">
                                <span className="text-xs font-semibold text-slate-700">Preparation & Materials:</span>
                                <p className="whitespace-pre-wrap text-xs text-slate-600">
                                  {s.activity_snapshot?.materials || (s as any).materials}
                                </p>
                              </div>
                            )}

                            {sessionDocs.length > 0 ? (
                              <div className="space-y-1.5">
                                <ResourceLinks
                                  items={sessionDocs}
                                  onRemove={(item, idx) => void handleRemoveSessionMaterial(s.id, item, idx)}
                                />
                              </div>
                            ) : (
                              <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center">
                                <Paperclip className="mx-auto h-6 w-6 text-slate-400" />
                                <p className="mt-1.5 text-xs font-medium text-slate-600">No external materials or files attached yet.</p>
                                <p className="text-[11px] text-slate-400 mt-0.5">Upload PDFs, worksheets, or link online docs for this session.</p>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="mt-3 text-xs bg-white"
                                  onClick={() => {
                                    setAttachMaterialError(null)
                                    setAttachMaterialModal(s)
                                  }}
                                >
                                  <Paperclip className="h-3.5 w-3.5 mr-1" />
                                  + Attach Material / PDF
                                </Button>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Tab 3: Whiteboard Work */}
                        {currentTab === 'whiteboard' && (
                          <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 space-y-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-100/80 pb-2.5">
                              <div className="flex items-center gap-2">
                                <Presentation className="h-4 w-4 text-indigo-600" />
                                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                                  Session Materials & Whiteboard Snapshots
                                </h4>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-xs bg-white"
                                  onClick={() => {
                                    setAttachMaterialError(null)
                                    setAttachMaterialModal(s)
                                  }}
                                >
                                  <Paperclip className="h-3.5 w-3.5 mr-1" />
                                  Attach Material / PDF
                                </Button>
                                {!s.activity_id && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-xs bg-white"
                                    onClick={() => editSession(s, undefined, true)}
                                  >
                                    <BookOpen className="h-3.5 w-3.5 mr-1 text-slate-600" />
                                    Attach Activity
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-xs bg-white"
                                  disabled={s.status === 'cancelled' || busy}
                                  onClick={() => setUploadWorkModal(s)}
                                >
                                  <Upload className="h-3.5 w-3.5 mr-1" />
                                  Upload Student Work
                                </Button>
                                <Link
                                  href={whiteboardHref(s.id, s.class_id)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[var(--navy)] bg-[var(--navy)] px-3 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-[var(--navy-hover)] transition-colors"
                                >
                                  <Presentation className="h-3.5 w-3.5" />
                                  Open Whiteboard
                                </Link>
                              </div>
                            </div>

                            {/* Teacher Saved Snapshots */}
                            {teacherSnapshots.length > 0 && (
                              <div className="space-y-2">
                                <p className="text-xs font-semibold text-slate-700">Teacher Board Snapshot</p>
                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                                  {teacherSnapshots.map((ts, idx) => (
                                    <div
                                      key={idx}
                                      className="group relative flex flex-col overflow-hidden rounded-lg border border-[var(--line)] bg-white shadow-2xs"
                                    >
                                      <div
                                        className="relative aspect-video w-full cursor-pointer overflow-hidden bg-slate-100 flex items-center justify-center"
                                        onClick={() =>
                                          setFullPreview({
                                            src: `/api/learning-files/${ts.file_id}?preview=1`,
                                            title: ts.title || 'Teacher Whiteboard Snapshot',
                                            downloadUrl: `/api/learning-files/${ts.file_id}`,
                                            subtitle: 'Teacher Board Snapshot',
                                          })
                                        }
                                      >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                          src={`/api/learning-files/${ts.file_id}?preview=1`}
                                          alt={ts.title || 'Teacher Board Snapshot'}
                                          className="h-full w-full object-cover transition duration-150 group-hover:scale-105"
                                        />
                                        <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                          <span className="inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white">
                                            <Maximize2 className="h-3 w-3" /> Full size
                                          </span>
                                        </div>
                                      </div>
                                      <div className="flex items-center justify-between p-2.5">
                                        <span className="truncate text-xs font-medium text-[var(--navy)]" title={ts.title}>
                                          {ts.title || 'Teacher Board Snapshot'}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setFullPreview({
                                              src: `/api/learning-files/${ts.file_id}?preview=1`,
                                              title: ts.title || 'Teacher Whiteboard Snapshot',
                                              downloadUrl: `/api/learning-files/${ts.file_id}`,
                                              subtitle: 'Teacher Board Snapshot',
                                            })
                                          }
                                          className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 shrink-0"
                                        >
                                          View full size
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Student Saved Drawings */}
                            {whiteboardWork.length > 0 && (
                              <div className="space-y-2">
                                <p className="text-xs font-semibold text-slate-700">
                                  Student Whiteboard Drawings ({whiteboardWork.length})
                                </p>
                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                                  {whiteboardWork.map((item, idx) => {
                                    const student = data.students.find((st) => st.id === item.student_id)
                                    const studentName = student ? name(student) : 'Student'
                                    const dateObj = item.saved_at ? new Date(item.saved_at) : null
                                    const timeStr = dateObj ? dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''
                                    const fullTimeStr = dateObj ? dateObj.toLocaleString() : undefined
                                    return (
                                      <div
                                        key={idx}
                                        className="group relative flex flex-col overflow-hidden rounded-lg border border-[var(--line)] bg-white shadow-2xs"
                                      >
                                        <div
                                          className="relative aspect-video w-full cursor-pointer overflow-hidden bg-slate-100 flex items-center justify-center"
                                          onClick={() =>
                                            setFullPreview({
                                              src: `/api/learning-files/${item.file_id}?preview=1`,
                                              title: `${studentName}'s Drawing`,
                                              subtitle: fullTimeStr,
                                              downloadUrl: `/api/learning-files/${item.file_id}`,
                                            })
                                          }
                                        >
                                          {/* eslint-disable-next-line @next/next/no-img-element */}
                                          <img
                                            src={`/api/learning-files/${item.file_id}?preview=1`}
                                            alt={`${studentName}'s Drawing`}
                                            className="h-full w-full object-cover transition duration-150 group-hover:scale-105"
                                          />
                                          <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                            <span className="inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white">
                                              <Maximize2 className="h-3 w-3" /> Full size
                                            </span>
                                          </div>
                                        </div>
                                        <div className="p-2.5 space-y-1">
                                          <div className="flex items-center justify-between gap-1">
                                            <p className="truncate text-xs font-semibold text-[var(--navy)]">{studentName}</p>
                                            {timeStr && <span className="text-[10px] text-slate-400 shrink-0">{timeStr}</span>}
                                          </div>
                                          <div className="flex items-center justify-between gap-2 pt-0.5">
                                            <span className="truncate text-[11px] text-slate-500" title={item.title}>
                                              {item.title || 'Student Drawing'}
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setFullPreview({
                                                  src: `/api/learning-files/${item.file_id}?preview=1`,
                                                  title: `${studentName}'s Drawing`,
                                                  subtitle: fullTimeStr,
                                                  downloadUrl: `/api/learning-files/${item.file_id}`,
                                                })
                                              }
                                              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 shrink-0"
                                            >
                                              <Maximize2 className="h-3 w-3" />
                                              View full size
                                            </button>
                                          </div>
                                        </div>
                                      </div>
                                    )
                                  })}
                                </div>
                              </div>
                            )}

                            {sessionDocs.length > 0 && (
                              <div className="space-y-1.5">
                                <p className="text-xs font-semibold text-slate-700">Session Materials</p>
                                <ResourceLinks
                                  items={sessionDocs}
                                  onRemove={(item, idx) => void handleRemoveSessionMaterial(s.id, item, idx)}
                                />
                              </div>
                            )}

                            {teacherSnapshots.length === 0 && whiteboardWork.length === 0 && sessionDocs.length === 0 && (
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 py-1">
                                <p>No whiteboard snapshots, worksheets, or session materials attached yet.</p>
                                <div className="flex flex-wrap items-center gap-3">
                                  {!s.activity_id && (
                                    <button
                                      type="button"
                                      className="font-semibold text-slate-600 hover:text-slate-800 underline underline-offset-2 text-xs"
                                      onClick={() => editSession(s, undefined, true)}
                                    >
                                      + Attach an activity
                                    </button>
                                  )}
                                  <Link
                                    href={whiteboardHref(s.id, s.class_id)}
                                    className="font-semibold text-indigo-600 hover:text-indigo-800 underline underline-offset-2"
                                  >
                                    Open live whiteboard to capture work →
                                  </Link>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Tab 4: Attendance */}
                        {currentTab === 'attendance' && (
                          <div className="space-y-3">
                            {s.student_ids.length > 0 && (
                              <div className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                                  <div>
                                    <p className="text-xs font-semibold text-slate-800">Student Attendance & Observations</p>
                                    <p className="text-[11px] text-slate-500">
                                      {recordedCount} of {s.student_ids.length} students recorded
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <div
                                      className="relative"
                                      ref={isPopoverOpen ? attendancePopoverRef : undefined}
                                    >
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-7 text-xs bg-white font-medium inline-flex items-center gap-1 shadow-2xs"
                                        disabled={s.status === 'cancelled' || busy}
                                        aria-expanded={isPopoverOpen}
                                        aria-haspopup="true"
                                        onClick={() =>
                                          setAttendancePopoverSessionId((prev) => (prev === s.id ? null : s.id))
                                        }
                                      >
                                        Record Attendance ({recordedCount}/{s.student_ids.length} recorded)
                                        <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-150 ${isPopoverOpen ? 'rotate-180' : ''}`} />
                                      </Button>

                                      {isPopoverOpen && (
                                        <div
                                          role="menu"
                                          aria-label="Enrolled students attendance"
                                          className="absolute right-0 top-full mt-1.5 z-30 w-72 rounded-xl border border-[var(--line)] bg-white p-1.5 shadow-lg space-y-0.5"
                                        >
                                          <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100 mb-1">
                                            Enrolled Students ({s.student_ids.length})
                                          </div>
                                          <div className="max-h-60 overflow-y-auto space-y-0.5">
                                            {s.student_ids.map((id) => {
                                              const r = data.records.find((rec) => rec.session_id === s.id && rec.student_id === id)
                                              const student = data.students.find((p) => p.id === id)
                                              const studentName = name(student)
                                              return (
                                                <button
                                                  key={id}
                                                  type="button"
                                                  role="menuitem"
                                                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs text-slate-700 hover:bg-slate-100 transition-colors text-left font-medium"
                                                  disabled={s.status === 'cancelled' || busy}
                                                  onClick={async () => {
                                                    if (dirty && !(await confirm({ title: 'Discard unsaved changes?', description: 'Your changes have not been saved and will be lost.', variant: 'warning', confirmLabel: 'Discard' }))) return
                                                    setRecord(r || blankRecord(s.id, id))
                                                    setSession(null)
                                                    setActivity(null)
                                                    setDirty(false)
                                                    setAttendancePopoverSessionId(null)
                                                  }}
                                                >
                                                  <span className="truncate">{studentName}</span>
                                                  {r ? (
                                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-1.5 py-0.5 shrink-0">
                                                      <Check className="h-3 w-3 text-emerald-600" />
                                                      {label(r.attendance)}
                                                    </span>
                                                  ) : (
                                                    <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 shrink-0">
                                                      <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                                                      Not recorded
                                                    </span>
                                                  )}
                                                </button>
                                              )
                                            })}
                                          </div>
                                        </div>
                                      )}
                                    </div>

                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-7 text-xs bg-white"
                                      disabled={s.status === 'cancelled' || busy}
                                      onClick={() => setUploadWorkModal(s)}
                                    >
                                      <Upload className="h-3.5 w-3.5 mr-1" />
                                      Upload Student Work
                                    </Button>
                                  </div>
                                </div>

                                {/* Student Attendance Roster List */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                  {s.student_ids.map((id) => {
                                    const r = data.records.find((rec) => rec.session_id === s.id && rec.student_id === id)
                                    const student = data.students.find((p) => p.id === id)
                                    const studentName = name(student)
                                    return (
                                      <div
                                        key={id}
                                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/60 p-2 text-xs"
                                      >
                                        <div className="min-w-0 pr-2">
                                          <p className="font-semibold text-slate-800 truncate">{studentName}</p>
                                          <p className="text-[11px] text-slate-500">
                                            {r ? label(r.attendance) : 'Attendance not recorded'}
                                          </p>
                                        </div>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="h-6 text-[11px] px-2 bg-white shrink-0"
                                          disabled={s.status === 'cancelled' || busy}
                                          onClick={async () => {
                                            if (dirty && !(await confirm({ title: 'Discard unsaved changes?', description: 'Your changes have not been saved and will be lost.', variant: 'warning', confirmLabel: 'Discard' }))) return
                                            setRecord(r || blankRecord(s.id, id))
                                            setSession(null)
                                            setActivity(null)
                                            setDirty(false)
                                          }}
                                        >
                                          {r ? 'Edit Note' : 'Record'}
                                        </Button>
                                      </div>
                                    )
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Student Submitted Work and Revision Requests */}
                            {data.work.filter((w) => w.session_id === s.id).length > 0 && (
                              <div className="space-y-2 pt-2 border-t border-slate-100">
                                <p className="text-xs font-semibold text-slate-700">Submitted Student Work</p>
                                {data.work
                                  .filter((w) => w.session_id === s.id)
                                  .map((w) => {
                                    const isPrompting =
                                      revisionPrompt?.session_id === s.id &&
                                      revisionPrompt?.student_id === w.student_id
                                    return (
                                      <div key={w.id} className="space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <p className="font-medium">
                                            Student work · {name(data.students.find((p) => p.id === w.student_id))}
                                          </p>
                                          {w.status && (
                                            <span
                                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                                w.status === 'revision_requested'
                                                  ? 'bg-amber-100 text-amber-900'
                                                  : w.status === 'resubmitted'
                                                  ? 'bg-blue-100 text-blue-900'
                                                  : w.status === 'reviewed'
                                                  ? 'bg-slate-200 text-slate-800'
                                                  : 'bg-emerald-100 text-emerald-900'
                                              }`}
                                            >
                                              {label(w.status)}
                                            </span>
                                          )}
                                        </div>
                                        <p className="whitespace-pre-wrap text-xs">{w.response}</p>
                                        <ResourceLinks items={w.resources} />

                                        {w.revision_note && (
                                          <p className="rounded bg-amber-50 p-2 text-xs text-amber-900 border border-amber-200">
                                            <span className="font-semibold">Revision note sent:</span> {w.revision_note}
                                          </p>
                                        )}

                                        {w.self_reflection &&
                                          (w.self_reflection.challenged_by ||
                                            w.self_reflection.proud_of ||
                                            w.self_reflection.next_goal) && (
                                            <div className="rounded-md border border-emerald-100 bg-emerald-50/70 p-2.5 text-xs text-emerald-950">
                                              <p className="font-semibold text-emerald-900">Student Self-Reflection:</p>
                                              {w.self_reflection.challenged_by && (
                                                <p className="mt-0.5">
                                                  <span className="font-medium">Challenged by:</span>{' '}
                                                  {w.self_reflection.challenged_by}
                                                </p>
                                              )}
                                              {w.self_reflection.proud_of && (
                                                <p className="mt-0.5">
                                                  <span className="font-medium">Proud of:</span> {w.self_reflection.proud_of}
                                                </p>
                                              )}
                                              {w.self_reflection.next_goal && (
                                                <p className="mt-0.5">
                                                  <span className="font-medium">Next goal:</span> {w.self_reflection.next_goal}
                                                </p>
                                              )}
                                            </div>
                                          )}

                                        {w.revision_history && w.revision_history.length > 0 && (
                                          <details className="text-xs text-slate-500">
                                            <summary className="cursor-pointer font-medium text-slate-600">
                                              Previous attempts ({w.revision_history.length})
                                            </summary>
                                            <div className="mt-2 space-y-2 border-l-2 border-slate-200 pl-2">
                                              {w.revision_history.map((h, i) => (
                                                <div key={i}>
                                                  <p className="font-semibold">
                                                    Attempt {h.version} · {new Date(h.submitted_at).toLocaleDateString()}
                                                  </p>
                                                  <p className="whitespace-pre-wrap text-slate-700">{h.response}</p>
                                                  {h.teacher_note && (
                                                    <p className="italic text-amber-800">Your prior note: {h.teacher_note}</p>
                                                  )}
                                                </div>
                                              ))}
                                            </div>
                                          </details>
                                        )}

                                        {!isPrompting ? (
                                          <div className="pt-1">
                                            <Button
                                              variant="outline"
                                              size="sm"
                                              className="text-xs"
                                              onClick={() =>
                                                setRevisionPrompt({
                                                  session_id: s.id,
                                                  student_id: w.student_id,
                                                  note: w.revision_note || '',
                                                  busy: false,
                                                })
                                              }
                                            >
                                              <RotateCcw className="mr-1 h-3.5 w-3.5" />
                                              {w.status === 'revision_requested'
                                                ? 'Update revision request'
                                                : 'Request Revision'}
                                            </Button>
                                          </div>
                                        ) : (
                                          <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                                            <label className="block text-xs font-semibold text-amber-950">
                                              Feedback for student revision
                                              <textarea
                                                className="mt-1 block w-full rounded-md border border-[var(--line)] bg-white p-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                                                rows={3}
                                                placeholder="Explain what the student should review, retry, or add to their work... (Cmd+Enter to submit)"
                                                value={revisionPrompt.note}
                                                onChange={(e) =>
                                                  setRevisionPrompt({ ...revisionPrompt, note: e.target.value })
                                                }
                                                onKeyDown={(e) => {
                                                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                                                    e.preventDefault()
                                                    if (!revisionPrompt.busy && revisionPrompt.note.trim()) {
                                                      handleRequestRevision(s.id, w.student_id, revisionPrompt.note)
                                                    }
                                                  }
                                                }}
                                              />
                                            </label>
                                            <div className="flex gap-2">
                                              <Button
                                                size="sm"
                                                className="bg-amber-700 hover:bg-amber-800 text-white text-xs"
                                                disabled={revisionPrompt.busy || !revisionPrompt.note.trim()}
                                                onClick={() =>
                                                  handleRequestRevision(s.id, w.student_id, revisionPrompt.note)
                                                }
                                              >
                                                {revisionPrompt.busy ? 'Sending…' : 'Send Revision Request'}
                                              </Button>
                                              <Button
                                                size="sm"
                                                variant="outline"
                                                className="text-xs"
                                                disabled={revisionPrompt.busy}
                                                onClick={() => setRevisionPrompt(null)}
                                              >
                                                Cancel
                                              </Button>
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    )
                                  })}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Tab 5: Notes & Adaptations */}
                        {currentTab === 'notes' && (
                          <div className="space-y-3">
                            {s.private_notes ? (
                              <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-1">
                                <span className="text-xs font-semibold text-slate-700">Private Preparation & Student Adaptations:</span>
                                <p className="whitespace-pre-wrap text-xs text-slate-600">{s.private_notes}</p>
                              </div>
                            ) : (
                              <p className="text-xs text-slate-400 italic">No private preparation notes or adaptations recorded for this session.</p>
                            )}

                            {data.history.some((h) => h.session_id === s.id) && (
                              <details className="group pt-2 border-t border-slate-100">
                                <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-700 [&::-webkit-details-marker]:hidden">
                                  <ChevronRight className="h-3.5 w-3.5 text-slate-400 transition-transform duration-150 group-open:rotate-90" />
                                  <span>
                                    Change history · {data.history.filter((h) => h.session_id === s.id).length}{' '}
                                    {data.history.filter((h) => h.session_id === s.id).length === 1 ? 'change' : 'changes'}
                                  </span>
                                </summary>
                                <ul className="mt-2 space-y-2 text-xs text-slate-500">
                                  {data.history
                                    .filter((h) => h.session_id === s.id)
                                    .map((h) => (
                                      <li key={h.id}>
                                        Change {h.version} · {stamp(h.state)} · {label(h.state.status)}
                                      </li>
                                    ))}
                                </ul>
                              </details>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })()}
                </article>
              )
            })}
            {compact && !weekOf && past.length > 0 && (
              <Button variant="outline" onClick={() => setShowPast(!showPast)}>
                {showPast ? 'Hide past sessions' : `Show past sessions (${past.length})`}
              </Button>
            )}
          </div>
        )
      )}
      {(mode === 'progress' || (mode === 'today' && data.records.length > 0)) &&
        (() => {
          const published = (r: LearningRecord) =>
            data.updates.find((u) => u.session_id === r.session_id && u.student_id === r.student_id)
          const shown = progressClass
            ? data.records.filter(
                (r) => data.sessions.find((s) => s.id === r.session_id)?.class_id === progressClass,
              )
            : data.records
          const card = (r: LearningRecord) => {
            const s = data.sessions.find((s) => s.id === r.session_id),
              shared = published(r)
            return (
              <article key={r.id} className={panel}>
                <h4 className="font-medium">
                  {name(data.students.find((p) => p.id === r.student_id))} ·{' '}
                  {s?.activity_snapshot?.title || (s as any)?.title || (s as any)?.custom_topic || 'Session'}
                </h4>
                <p className="text-sm text-slate-500">
                  {label(r.attendance)} · Activity {label(r.completion)} · Understanding{' '}
                  {label(r.understanding)}
                </p>
                {r.goal_refs.length > 0 && (
                  <p className="text-sm">Goals: {r.goal_refs.join(' · ')}</p>
                )}
                {r.student_feedback && (
                  <p className="text-sm">Student feedback: {r.student_feedback}</p>
                )}
                {r.private_note && (
                  <p className="text-sm text-slate-500">Private: {r.private_note}</p>
                )}
                {r.family_update && <p className="text-sm">Family draft: {r.family_update}</p>}
                {progressView === 'mastery' && (
                  <ResourceLinks items={data.work.find((item) =>
                    item.session_id === r.session_id && item.student_id === r.student_id,
                  )?.resources || []} />
                )}
                {shared && (
                  <div className="rounded-lg bg-[var(--emerald-tint)] p-3 text-sm">
                    <p className="font-medium">Shared with family</p>
                    <p className="mt-1 whitespace-pre-wrap">{shared.body}</p>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={async () => {
                      if (dirty && !(await confirm({ title: 'Discard unsaved changes?', description: 'Your changes have not been saved and will be lost.', variant: 'warning', confirmLabel: 'Discard' }))) return
                      setRecord(r)
                      setSession(null)
                      setActivity(null)
                      setDirty(false)
                    }}
                  >
                    Edit observation
                  </Button>
                  <Button
                    disabled={busy || !r.family_update.trim()}
                    onClick={() => {
                      void save({
                        action: 'publish',
                        record_id: r.id,
                        version: r.version,
                        publish: true,
                      })
                    }}
                  >
                    {shared ? 'Publish revised family update' : 'Publish family update'}
                  </Button>
                  {shared && (
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        void save({
                          action: 'publish',
                          record_id: r.id,
                          version: r.version,
                          publish: false,
                        })
                      }}
                    >
                      Withdraw update
                    </Button>
                  )}
                </div>
              </article>
            )
          }
          const queues = [
            { title: 'Ready to share', items: shown.filter((r) => !published(r) && r.family_update.trim()) },
            { title: 'Needs a family update', items: shown.filter((r) => !published(r) && !r.family_update.trim()) },
            { title: 'Shared with families', items: shown.filter((r) => published(r)) },
          ]
          const useQueue = mode === 'progress' && progressView === 'family'
          const groups = useQueue
            ? queues.filter((queue) => queue.title === progressQueue)
            : [{ title: 'Learning observations', items: shown }]
          const masteryRecords = mode === 'progress' && progressView === 'mastery'
            ? shown.filter((item) => item.understanding !== 'not_observed' || item.goal_refs.length > 0)
            : []
          const masteryStudentIds = [...new Set(masteryRecords.map((item) => item.student_id))]
          const mastery = buildMasteryByStudent(masteryStudentIds, masteryRecords,
            new Map(data.sessions.map((item) => [item.id, { startsAt: item.starts_at, title: item.activity_snapshot?.title || (item as any).title || (item as any).custom_topic || 'Class Session' }])),
            new Map(data.work.map((item) => [`${item.student_id}:${item.session_id}`,
              item.resources.filter((resource) => /\.(png|jpe?g|webp|gif|svg)$/i.test(resource.title) || /screenshot|photo|drawing/i.test(resource.title))
                .map((resource) => resource.title)])),
          )
          return (
            <section className="space-y-5">
              {mode === 'progress' && (
                <div className="flex flex-wrap items-end gap-3">
                  <label className="space-y-1 text-sm font-medium">
                    <span>Class</span>
                    <select className={select} value={progressClass} onChange={(event) => {
                      const value = event.target.value
                      const url = new URL(window.location.href)
                      if (value) url.searchParams.set('class', value)
                      else url.searchParams.delete('class')
                      window.history.replaceState(null, '', url)
                      setProgressClass(value)
                    }}>
                      {!classSummaries && <option value="">All classes</option>}
                      {classSummaries && !Object.keys(classSummaries).length && <option value="">No assigned classes</option>}
                      {data.classes.filter((item) => !item.archived && (!classSummaries || item.id in classSummaries)).map((item) => (
                        <option key={item.id} value={item.id}>{item.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-sm font-medium">
                    <span>View</span>
                    <select className={select} value={progressView}
                      onChange={(event) => setProgressView(event.target.value as typeof progressView)}>
                      <option value="progress">Progress</option>
                      <option value="mastery">Mastery</option>
                      <option value="family">Family updates</option>
                    </select>
                  </label>
                  {useQueue && (
                    <label className="space-y-1 text-sm font-medium">
                      <span>Status</span>
                      <select className={select} value={progressQueue}
                        onChange={(event) => setProgressQueue(event.target.value)}>
                        {queues.map((queue) => (
                          <option key={queue.title} value={queue.title}>{queue.title} ({queue.items.length})</option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              )}
              {mode === 'progress' && progressView === 'progress' && classSummaries?.[progressClass]}
              {mode === 'progress' && progressView === 'mastery' && (
                <div className="space-y-3">
                  {!masteryStudentIds.length && <p className="text-sm text-[var(--slate)]">No mastery observations yet.</p>}
                  {masteryStudentIds.map((studentId) => {
                    const studentName = name(data.students.find((person) => person.id === studentId))
                    return (
                      <details key={studentId} className={panel}>
                        <summary className="cursor-pointer font-semibold">{studentName}</summary>
                        <MasteryRubricView skills={mastery[studentId] || []} studentName={studentName} title="Mastery progress" />
                      </details>
                    )
                  })}
                </div>
              )}
              {!data.records.length && (
                <p className="text-sm text-slate-500">
                  Open a session to record attendance and learning evidence.{' '}
                  <Link className="underline" href={progressClass ? `/sessions?class=${encodeURIComponent(progressClass)}` : '/sessions'}>
                    View sessions
                  </Link>
                  .
                </p>
              )}
              {data.records.length > 0 && !shown.length && (
                <p className="text-sm text-slate-500">No observations for this class yet.</p>
              )}
              {useQueue && shown.length > 0 && !groups[0]?.items.length && (
                <p className="text-sm text-[var(--slate)]">No observations in this status.</p>
              )}
              {groups
                .map((group) => mode === 'progress' && progressView === 'mastery'
                  ? { ...group, items: masteryRecords }
                  : group)
                .filter((g) => g.items.length)
                .map((g) => (
                  <div key={g.title} className="space-y-3">
                    <h3 className="font-semibold">
                      {g.title}
                      <span className="ml-2 text-sm font-normal text-slate-500">{g.items.length}</span>
                    </h3>
                    {g.items.map(card)}
                  </div>
                ))}
            </section>
          )
        })()}

      {fullPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setFullPreview(null)}
        >
          <div
            className="relative flex max-h-[90vh] max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--navy)]">{fullPreview.title}</h3>
                {fullPreview.subtitle && (
                  <p className="text-xs text-slate-500">{fullPreview.subtitle}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {fullPreview.downloadUrl && (
                  <a
                    href={fullPreview.downloadUrl}
                    download
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--navy)] hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setFullPreview(null)}
                  className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  aria-label="Close preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex items-center justify-center bg-slate-900/5 p-4 overflow-auto max-h-[80vh]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={fullPreview.src}
                alt={fullPreview.title}
                className="max-h-[72vh] max-w-full rounded-md object-contain shadow-sm"
              />
            </div>
          </div>
        </div>
      )}

      {/* Session Meeting Link Modal */}
      {meetingLinkSession && (() => {
        const currentUrl = resolveMeetingUrl(meetingLinkSession, data?.classes.find((c) => c.id === meetingLinkSession.class_id)?.meet_url) || getSessionMeetUrl(meetingLinkSession, data?.classes)
        return (
          <Dialog
            open
            onOpenChange={() => {
              if (!meetingLinkSaving && !meetingLinkGenerating) {
                setMeetingLinkSession(null)
                setMeetingLinkError('')
              }
            }}
          >
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-sm font-bold">
                  <Video className="h-4 w-4 text-emerald-600" />
                  Virtual Class
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  {meetingLinkSession.activity_snapshot?.title || meetingLinkSession.title || meetingLinkSession.custom_topic || 'Class session'}
                  {meetingLinkSession.starts_at ? ` · ${stamp(meetingLinkSession)}` : ''}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 py-2">
                {currentUrl && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-emerald-950">Active Virtual Class Link</span>
                    </div>
                    <a
                      href={currentUrl.startsWith('http') ? currentUrl : `https://${currentUrl}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-700 transition-colors"
                    >
                      <Video className="h-4 w-4" />
                      Join Virtual Class
                    </a>
                  </div>
                )}
                {meetingLinkError && (
                  <p className="rounded-md bg-rose-50 p-2 text-xs font-medium text-rose-600 border border-rose-200">
                    {meetingLinkError}
                  </p>
                )}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    {currentUrl ? 'Edit Link' : 'Virtual Class URL'}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      placeholder="https://zoom.us/j/... or https://meet.google.com/..."
                      className="flex-1 rounded-md border border-[var(--line)] px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      value={meetingLinkInput}
                      onChange={(e) => {
                        setMeetingLinkError('')
                        setMeetingLinkInput(e.target.value)
                        setMeetingLinkPlaceholder(false)
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={meetingLinkGenerating || meetingLinkSaving}
                      onClick={() => void generateMeetingLink()}
                      className="shrink-0 gap-1 border-emerald-300 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      {meetingLinkGenerating ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-700" />
                      ) : (
                        <Video className="h-3.5 w-3.5 text-emerald-700" />
                      )}
                      Generate Meet
                    </Button>
                  </div>
                  {meetingLinkPlaceholder && (
                    <p className="text-[11px] text-slate-500">
                      A standard Google Meet room code was generated. You can customize or save it directly.
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                {currentUrl ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={meetingLinkSaving || meetingLinkGenerating}
                    onClick={() => void saveMeetingLink('')}
                    className="text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 border-rose-200"
                  >
                    <Trash2 className="h-3.5 w-3.5 mr-1" />
                    Clear Meeting Link
                  </Button>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={meetingLinkSaving || meetingLinkGenerating}
                    onClick={() => {
                      setMeetingLinkSession(null)
                      setMeetingLinkError('')
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={meetingLinkSaving || meetingLinkGenerating}
                    onClick={() => void saveMeetingLink(meetingLinkInput)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs"
                  >
                    {meetingLinkSaving ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                        Saving…
                      </>
                    ) : (
                      'Save'
                    )}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )
      })()}

      {/* Upload Student Work Modal */}
      {uploadWorkModal && (
        <Dialog open onOpenChange={() => { setUploadWorkModal(null); setUploadWorkFile(null); setUploadWorkStudentId('') }}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="text-sm font-bold">Upload Student Work</DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                {uploadWorkModal.activity_snapshot?.title || 'Session'} · {uploadWorkModal.starts_at ? new Date(uploadWorkModal.starts_at).toLocaleDateString() : ''}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Select Student</label>
                <select
                  className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  value={uploadWorkStudentId}
                  onChange={(e) => setUploadWorkStudentId(e.target.value)}
                >
                  <option value="">— choose student —</option>
                  {uploadWorkModal.student_ids.map((id) => {
                    const st = data?.students.find((p) => p.id === id)
                    return <option key={id} value={id}>{st ? name(st) : id}</option>
                  })}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Choose File</label>
                <input
                  type="file"
                  accept="image/*,.pdf,.png,.jpg,.jpeg,.webp"
                  className="text-sm"
                  onChange={(e) => setUploadWorkFile(e.target.files?.[0] || null)}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => { setUploadWorkModal(null); setUploadWorkFile(null); setUploadWorkStudentId('') }}
              >Cancel</Button>
              <Button
                size="sm"
                disabled={!uploadWorkStudentId || !uploadWorkFile || uploadWorkBusy}
                onClick={async () => {
                  if (!uploadWorkStudentId || !uploadWorkFile) return
                  setUploadWorkBusy(true)
                  try {
                    await handleUploadStudentWork(uploadWorkModal.id, uploadWorkStudentId, uploadWorkFile)
                    setUploadWorkModal(null)
                    setUploadWorkFile(null)
                    setUploadWorkStudentId('')
                  } finally {
                    setUploadWorkBusy(false)
                  }
                }}
              >
                {uploadWorkBusy ? 'Uploading…' : 'Upload'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Attach Session Material Modal */}
      {attachMaterialModal && (
        <Dialog
          open
          onOpenChange={() => {
            setAttachMaterialModal(null)
            setAttachMaterialFile(null)
            setAttachMaterialTitle('')
            setAttachMaterialUrl('')
            setAttachMaterialTab('file')
            setAttachMaterialError(null)
          }}
        >
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="text-sm font-bold">Attach Material / PDF</DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Attach a document, worksheet, or link to this session.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-2">
              {attachMaterialError && (
                <p className="text-xs text-red-600 bg-red-50 p-2 rounded font-medium">{attachMaterialError}</p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAttachMaterialError(null)
                    setAttachMaterialTab('file')
                  }}
                  className={`flex-1 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${attachMaterialTab === 'file' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
                >
                  Upload File
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAttachMaterialError(null)
                    setAttachMaterialTab('link')
                  }}
                  className={`flex-1 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${attachMaterialTab === 'link' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
                >
                  Add Link
                </button>
              </div>
              {attachMaterialTab === 'file' ? (
                <div className="space-y-2">
                  <div className="rounded-md border border-dashed border-slate-300 p-3 bg-slate-50/50 hover:bg-slate-50 transition-colors">
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.png,.jpg,.jpeg,.webp"
                      className="text-xs w-full text-slate-600 file:mr-2.5 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer"
                      onChange={(e) => {
                        setAttachMaterialError(null)
                        setAttachMaterialFile(e.target.files?.[0] || null)
                      }}
                    />
                    {attachMaterialFile && (
                      <div className="mt-2 flex items-center justify-between text-xs text-slate-700 bg-white p-2 rounded border border-slate-200 shadow-2xs">
                        <span className="truncate font-medium" title={attachMaterialFile.name}>
                          {attachMaterialFile.name}
                        </span>
                        <span className="text-[11px] text-slate-400 shrink-0 ml-2">
                          {(attachMaterialFile.size / 1024).toFixed(1)} KB
                        </span>
                      </div>
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="Title (optional)"
                    className="w-full rounded-md border border-[var(--line)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={attachMaterialTitle}
                    onChange={(e) => {
                      setAttachMaterialError(null)
                      setAttachMaterialTitle(e.target.value)
                    }}
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <input
                    type="text"
                    inputMode="url"
                    placeholder="https://..."
                    className="w-full rounded-md border border-[var(--line)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={attachMaterialUrl}
                    onChange={(e) => {
                      setAttachMaterialError(null)
                      setAttachMaterialUrl(e.target.value)
                    }}
                    onBlur={(e) => {
                      const v = e.target.value.trim()
                      if (v && !/^https?:\/\//i.test(v)) {
                        setAttachMaterialUrl(`https://${v}`)
                      }
                    }}
                  />
                  <input
                    type="text"
                    placeholder="Title"
                    className="w-full rounded-md border border-[var(--line)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={attachMaterialTitle}
                    onChange={(e) => {
                      setAttachMaterialError(null)
                      setAttachMaterialTitle(e.target.value)
                    }}
                  />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setAttachMaterialModal(null)
                  setAttachMaterialFile(null)
                  setAttachMaterialTitle('')
                  setAttachMaterialUrl('')
                  setAttachMaterialTab('file')
                  setAttachMaterialError(null)
                }}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={attachMaterialBusy || (attachMaterialTab === 'file' ? !attachMaterialFile : !attachMaterialUrl)}
                onClick={async () => {
                  setAttachMaterialBusy(true)
                  setAttachMaterialError(null)
                  try {
                    await handleAttachSessionMaterial(
                      attachMaterialModal.id,
                      attachMaterialTab === 'file' ? attachMaterialFile : null,
                      attachMaterialTitle,
                      attachMaterialTab === 'link' ? attachMaterialUrl : ''
                    )
                    setAttachMaterialModal(null)
                    setAttachMaterialFile(null)
                    setAttachMaterialTitle('')
                    setAttachMaterialUrl('')
                    setAttachMaterialTab('file')
                    setAttachMaterialError(null)
                  } catch (e) {
                    setAttachMaterialError(e instanceof Error ? e.message : 'Could not attach material.')
                  } finally {
                    setAttachMaterialBusy(false)
                  }
                }}
              >
                {attachMaterialBusy ? 'Attaching…' : 'Attach to Session'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </section>
  )
}
