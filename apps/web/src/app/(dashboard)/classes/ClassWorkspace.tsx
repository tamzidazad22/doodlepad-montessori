'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Users,
  GraduationCap,
  BookOpen,
  Settings,
  UserPlus,
  ArrowLeft,
  Trash2,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  AlertCircle,
  Save,
  FileText,
  Plus,
  Clock,
  Paperclip,
  Video,
  AlignLeft,
  Upload,
  Download,
  Layers,
  Link2,
  FolderOpen,
  Calendar,
  Loader2,
} from 'lucide-react'
import {
  parseGradeAndSection,
  formatClassSectionName,
  currentPersonIds,
  STANDARD_COHORT_GROUPS,
  ALL_COHORT_PRESETS,
  type ClassDraft,
  type ClassPerson,
  type ClassUnitActivity,
  type SchoolClass,
  type Program,
  type CustomSubject,
  type ClassMaterial,
  type ClassMaterialType,
} from '@/lib/classes'
import {
  classifyCohortType,
  getStudentCohorts,
  injectCohortTag,
  type CohortType,
} from '@/lib/dual-rostering'
import type { CurriculumPlan, Subject } from '@/lib/curriculum'
import AddPeopleDialog from './AddPeopleDialog'
import ManageSubjectsDialog from './ManageSubjectsDialog'
import DeleteClassDialog from './DeleteClassDialog'

interface ClassWorkspaceProps {
  editor: {
    id?: string
    version?: number
    draft: ClassDraft
  }
  saving: boolean
  dirty: boolean
  error: string
  notice: string
  students: ClassPerson[]
  teachers: ClassPerson[]
  plans: CurriculumPlan[]
  subjects: Subject[]
  activities?: ClassUnitActivity[]
  availableGrades?: string[]
  allClasses?: SchoolClass[]
  programs?: Program[]
  multiProgramEnabled?: boolean
  onSwitchClass?: (classId: string) => void
  onAddSiblingClass?: (gradeName: string) => void
  onUpdate: (patch: Partial<ClassDraft>) => void
  onSave: (e: React.FormEvent) => void
  onClose: () => void
  onDeleteClass?: (schoolClass: SchoolClass) => void
}

type TabKey = 'people' | 'plan_materials' | 'sessions' | 'settings'

type ClassSessionItem = {
  id: string
  class_id: string
  activity_snapshot: any
  student_ids: string[]
  guide_ids: string[]
  starts_at: string
  ends_at: string
  timezone: string
  status: string
  title?: string
  private_notes?: string
  version?: number
}

function formatBytes(bytes?: number) {
  if (!bytes || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function ClassWorkspace({
  editor,
  saving,
  dirty,
  error,
  notice,
  students,
  teachers,
  plans,
  subjects,
  activities = [],
  availableGrades = [],
  allClasses = [],
  programs = [],
  multiProgramEnabled = false,
  onSwitchClass,
  onAddSiblingClass,
  onUpdate,
  onSave,
  onClose,
  onDeleteClass,
}: ClassWorkspaceProps) {
  const confirm = useConfirm()
  const [activeTab, setActiveTab] = useState<TabKey>('people')
  const [peopleSearch, setPeopleSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | 'teachers' | 'students'>('all')
  const [addPeopleOpen, setAddPeopleOpen] = useState(false)
  const [manageSubjectsOpen, setManageSubjectsOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [expandedPlans, setExpandedPlans] = useState<Set<string>>(new Set())

  // Material creation modals
  const [uploadDocOpen, setUploadDocOpen] = useState(false)
  const [addTextOpen, setAddTextOpen] = useState(false)
  const [addMediaOpen, setAddMediaOpen] = useState(false)
  const [importCurriculumOpen, setImportCurriculumOpen] = useState(false)

  // Material form state
  const [materialTitle, setMaterialTitle] = useState('')
  const [materialSubjectId, setMaterialSubjectId] = useState<string>('')
  const [textContent, setTextContent] = useState('')
  const [mediaUrl, setMediaUrl] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [uploadingFile, setUploadingFile] = useState(false)
  const [materialError, setMaterialError] = useState('')

  // Filter materials by subject
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all')

  const d = editor.draft
  const isNew = !editor.id

  const customSubjects: CustomSubject[] = d.custom_subjects || []
  const materials: ClassMaterial[] = d.materials || []

  const { grade, className } = parseGradeAndSection(d)

  const displayClassName = (() => {
    const base = className || d.name.trim() || (isNew ? 'Untitled Class' : 'Class')
    return base.replace(/^Section(?=\s|$)/, 'Class')
  })()

  const presetLabels = new Set(ALL_COHORT_PRESETS.map((p) => p.label.toLowerCase()))
  const customSchoolGrades = availableGrades.filter(
    (g) => g.trim() && !presetLabels.has(g.toLowerCase()),
  )
  const currentGrade = d.grade_notes || ''
  const matchingPreset = ALL_COHORT_PRESETS.find(
    (p) => p.label.toLowerCase() === currentGrade.toLowerCase(),
  )
  const matchingSchoolGrade = customSchoolGrades.find(
    (g) => g.toLowerCase() === currentGrade.toLowerCase(),
  )
  const [isCustomGrade, setIsCustomGrade] = useState(false)

  const selectGradeValue = isCustomGrade
    ? '__custom__'
    : matchingPreset
      ? matchingPreset.label
      : matchingSchoolGrade || (currentGrade ? '__custom__' : '')

  // Find other classes belonging to the same grade
  const siblingClasses = allClasses.filter(
    (c) =>
      c.id !== editor.id &&
      !c.archived &&
      parseGradeAndSection(c).grade.toLowerCase() === grade.toLowerCase() &&
      grade.toLowerCase() !== 'general',
  )

  // Enrolled participants
  const enrolledTeachers = d.guide_ids
    .map((id) => teachers.find((t) => t.id === id))
    .filter(Boolean) as ClassPerson[]

  const enrolledStudents = d.student_ids
    .map((id) => students.find((s) => s.id === id))
    .filter(Boolean) as ClassPerson[]

  // Filtered roster for Canvas People tab
  const filteredRoster = [
    ...(roleFilter === 'students'
      ? []
      : enrolledTeachers.map((t, index) => ({
          ...t,
          roleType: 'teacher' as const,
          roleLabel: index === 0 ? 'Teacher (Lead)' : 'Teacher (Guide)',
        }))),
    ...(roleFilter === 'teachers'
      ? []
      : enrolledStudents.map((s) => ({
          ...s,
          roleType: 'student' as const,
          roleLabel: 'Student',
        }))),
  ].filter((p) => p.name.toLowerCase().includes(peopleSearch.toLowerCase()))

  // Add people handlers
  const handleAddStudents = (newIds: string[]) => {
    const updated = [...new Set([...d.student_ids, ...newIds])]
    onUpdate({ student_ids: updated })
  }

  const handleAddTeachers = (newIds: string[]) => {
    const updated = [...new Set([...d.guide_ids, ...newIds])]
    onUpdate({ guide_ids: updated })
  }

  const handleRemovePerson = (id: string, role: 'teacher' | 'student') => {
    if (role === 'teacher') {
      onUpdate({ guide_ids: d.guide_ids.filter((gId) => gId !== id) })
    } else {
      onUpdate({
        student_ids: d.student_ids.filter((sId) => sId !== id),
        assignments: d.assignments.map((a) => ({
          ...a,
          overrides: a.overrides.filter((o) => o.student_id !== id),
        })),
      })
    }
  }

  // Curriculum handlers
  const assignedPlanIds = d.assignments.map((a) => a.plan_id)

  const handleTogglePlan = (planId: string) => {
    const exists = assignedPlanIds.includes(planId)
    if (exists) {
      onUpdate({
        assignments: d.assignments.filter((a) => a.plan_id !== planId),
      })
    } else {
      onUpdate({
        assignments: [
          ...d.assignments,
          { plan_id: planId, approach: 'together', overrides: [] },
        ],
      })
    }
  }

  const handleAddCustomSubject = (newSubject: CustomSubject) => {
    const existing = d.custom_subjects || []
    onUpdate({ custom_subjects: [...existing, newSubject] })
  }

  const handleUpdateCustomSubject = (updated: CustomSubject) => {
    const existing = d.custom_subjects || []
    onUpdate({
      custom_subjects: existing.map((s) => (s.id === updated.id ? updated : s)),
    })
  }

  const handleRemoveCustomSubject = (subjectId: string) => {
    const existing = d.custom_subjects || []
    onUpdate({ custom_subjects: existing.filter((s) => s.id !== subjectId) })
  }

  // Material creation helpers
  const handleCreateDocument = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedFile) {
      setMaterialError('Please select a file to upload.')
      return
    }
    setUploadingFile(true)
    setMaterialError('')

    try {
      const formData = new FormData()
      formData.append('file', selectedFile)

      const res = await fetch('/api/learning-files', {
        method: 'POST',
        body: formData,
      })
      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || 'Failed to upload document.')
      }

      const fileId = data.file?.id
      const newMat: ClassMaterial = {
        id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `mat_${Date.now()}`,
        type: 'document',
        title: materialTitle.trim() || selectedFile.name,
        fileName: selectedFile.name,
        fileSize: selectedFile.size,
        mimeType: selectedFile.type,
        url: fileId ? `/api/learning-files/${fileId}` : undefined,
        subjectId: materialSubjectId || undefined,
        createdAt: new Date().toISOString(),
      }

      onUpdate({ materials: [...materials, newMat] })
      setUploadDocOpen(false)
      setSelectedFile(null)
      setMaterialTitle('')
      setMaterialSubjectId('')
    } catch (err) {
      setMaterialError(err instanceof Error ? err.message : 'Upload failed.')
    } finally {
      setUploadingFile(false)
    }
  }

  const handleCreateText = (e: React.FormEvent) => {
    e.preventDefault()
    if (!materialTitle.trim()) {
      setMaterialError('Title is required.')
      return
    }

    const newMat: ClassMaterial = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `mat_${Date.now()}`,
      type: 'text',
      title: materialTitle.trim(),
      content: textContent.trim(),
      subjectId: materialSubjectId || undefined,
      createdAt: new Date().toISOString(),
    }

    onUpdate({ materials: [...materials, newMat] })
    setAddTextOpen(false)
    setMaterialTitle('')
    setTextContent('')
    setMaterialSubjectId('')
    setMaterialError('')
  }

  const handleCreateMedia = (e: React.FormEvent) => {
    e.preventDefault()
    if (!materialTitle.trim() || !mediaUrl.trim()) {
      setMaterialError('Title and URL are required.')
      return
    }

    const newMat: ClassMaterial = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `mat_${Date.now()}`,
      type: 'media',
      title: materialTitle.trim(),
      url: mediaUrl.trim(),
      subjectId: materialSubjectId || undefined,
      createdAt: new Date().toISOString(),
    }

    onUpdate({ materials: [...materials, newMat] })
    setAddMediaOpen(false)
    setMaterialTitle('')
    setMediaUrl('')
    setMaterialSubjectId('')
    setMaterialError('')
  }

  const handleImportCurriculumTopic = (plan: CurriculumPlan, unitTitle: string, unitGoals?: string | string[]) => {
    const goalsText = Array.isArray(unitGoals) ? unitGoals.join('\n') : unitGoals
    const newMat: ClassMaterial = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `mat_${Date.now()}`,
      type: 'curriculum_topic',
      title: unitTitle,
      unitTitle,
      planId: plan.id,
      content: goalsText,
      subjectId: plan.subject_id,
      createdAt: new Date().toISOString(),
    }

    onUpdate({ materials: [...materials, newMat] })
  }

  const handleDeleteMaterial = (materialId: string) => {
    onUpdate({ materials: materials.filter((m) => m.id !== materialId) })
  }

  const toggleExpandPlan = (planId: string) => {
    setExpandedPlans((prev) => {
      const next = new Set(prev)
      if (next.has(planId)) next.delete(planId)
      else next.add(planId)
      return next
    })
  }

  // Filtered materials
  const filteredMaterials = materials.filter((m) => {
    if (selectedSubjectFilter === 'all') return true
    return m.subjectId === selectedSubjectFilter || m.planId === selectedSubjectFilter
  })

  const getSubjectName = (subjectId?: string) => {
    if (!subjectId) return null
    const custom = customSubjects.find((s) => s.id === subjectId)
    if (custom) return custom.name
    const subj = subjects.find((s) => s.id === subjectId)
    if (subj) return subj.name
    const plan = plans.find((p) => p.id === subjectId || p.subject_id === subjectId)
    if (plan) return plan.title
    return null
  }

  const [generatingSchedule, setGeneratingSchedule] = useState(false)
  const [scheduleFeedback, setScheduleFeedback] = useState<{
    type: 'success' | 'error'
    message: string
  } | null>(null)

  const handleGenerateWeeklySchedule = async () => {
    if (!editor.id) {
      setScheduleFeedback({
        type: 'error',
        message: 'Please save this class first before generating calendar sessions.',
      })
      return
    }
    if (!d.student_ids?.length) {
      setScheduleFeedback({
        type: 'error',
        message: 'Please enroll at least one student in this class before generating calendar sessions.',
      })
      return
    }
    if (!d.guide_ids?.length) {
      setScheduleFeedback({
        type: 'error',
        message: 'Please assign at least one educator to this class before generating calendar sessions.',
      })
      return
    }
    setGeneratingSchedule(true)
    setScheduleFeedback(null)
    try {
      const res = await fetch('/api/learning-workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate_class_schedule',
          class_id: editor.id,
        }),
      })
      const body = await res.json()
      if (!res.ok) {
        throw new Error(body?.error || 'Failed to generate calendar sessions.')
      }
      const count = body.createdCount ?? 0
      if (count > 0) {
        setScheduleFeedback({
          type: 'success',
          message: `Successfully generated ${count} weekly session${count === 1 ? '' : 's'} on the calendar!`,
        })
      } else {
        setScheduleFeedback({
          type: 'success',
          message: body.message || 'All scheduled sessions for this week already exist on the calendar.',
        })
      }
    } catch (err) {
      setScheduleFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to generate calendar sessions.',
      })
    } finally {
      setGeneratingSchedule(false)
    }
  }

  // Sessions tab state
  const [sessionsTab, setSessionsTab] = useState<ClassSessionItem[]>([])
  const [sessionsLoading, setSessionsLoading] = useState(false)
  const [sessionsLoaded, setSessionsLoaded] = useState(false)
  const [sessionsError, setSessionsError] = useState('')
  const [expandedSessions, setExpandedSessions] = useState<Set<string>>(new Set())
  const [activeTheme, setActiveTheme] = useState<{ question: string; subject_focus: { subject: string; focus: string }[] } | null>(null)
  const [themeFocusSession, setThemeFocusSession] = useState<string | null>(null)
  const [generateScheduleOpen, setGenerateScheduleOpen] = useState(false)
  const [genTitle, setGenTitle] = useState('')
  const [genStartDate, setGenStartDate] = useState('')
  const [genEndDate, setGenEndDate] = useState('')
  const [genStartTime, setGenStartTime] = useState('09:00')
  const [genEndTime, setGenEndTime] = useState('11:30')
  const [genDays, setGenDays] = useState<string[]>(['monday', 'wednesday', 'friday'])
  const [genTimezone, setGenTimezone] = useState('')
  const [generatingSessions, setGeneratingSessions] = useState(false)
  const [genFeedback, setGenFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [sessionAssignments, setSessionAssignments] = useState<Record<string, any[]>>({})

  const fetchClassSessions = async () => {
    if (!editor.id) return
    setSessionsLoading(true)
    setSessionsError('')
    try {
      const res = await fetch('/api/learning-workspace')
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to load sessions.')
      const all: ClassSessionItem[] = data.sessions || []
      const classSessions = all
        .filter((s) => s.class_id === editor.id)
        .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime())
      setSessionsTab(classSessions)
      setSessionsLoaded(true)
      // Fetch active weekly theme for this class
      try {
        const today = new Date().toISOString().slice(0, 10)
        const themeRes = await fetch(`/api/weekly-themes?from=${today}&to=${today}${editor.id ? `&classId=${editor.id}` : ''}`)
        if (themeRes.ok) {
          const { themes } = await themeRes.json() as { themes: Array<{ question: string; subject_focus: { subject: string; focus: string }[]; week_start: string; class_id: string | null }> }
          const hit = themes.find((t) => t.class_id === editor.id) ?? themes.find((t) => !t.class_id) ?? null
          setActiveTheme(hit ? { question: hit.question, subject_focus: hit.subject_focus ?? [] } : null)
        }
      } catch { /* non-critical */ }
    } catch (err) {
      setSessionsError(err instanceof Error ? err.message : 'Failed to load sessions.')
    } finally {
      setSessionsLoading(false)
    }
  }

  const fetchSessionAssignments = async (sessionId: string) => {
    if (sessionAssignments[sessionId] !== undefined) return
    try {
      const res = await fetch(`/api/assignments?classId=${editor.id}&sessionId=${sessionId}`)
      const data = await res.json()
      setSessionAssignments((prev) => ({ ...prev, [sessionId]: data.assignments || [] }))
    } catch {
      setSessionAssignments((prev) => ({ ...prev, [sessionId]: [] }))
    }
  }

  const handleToggleSession = (sessionId: string) => {
    setExpandedSessions((prev) => {
      const next = new Set(prev)
      if (next.has(sessionId)) {
        next.delete(sessionId)
      } else {
        next.add(sessionId)
        fetchSessionAssignments(sessionId)
      }
      return next
    })
  }

  const toggleGenDay = (day: string) => {
    setGenDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]))
  }

  const handleGenerateSessions = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editor.id) return
    setGeneratingSessions(true)
    setGenFeedback(null)
    try {
      const res = await fetch(`/api/classes/${editor.id}/generate-sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          term_start_date: genStartDate,
          term_end_date: genEndDate,
          days_of_week: genDays,
          start_time: genStartTime,
          end_time: genEndTime,
          title: genTitle.trim() || d.name,
          timezone: genTimezone || undefined,
        }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Failed to generate sessions.')
      const count = body.createdCount ?? 0
      setGenFeedback({
        type: 'success',
        message: `Generated ${count} session${count === 1 ? '' : 's'} across the term${body.skippedCount ? ` (${body.skippedCount} already existed, skipped)` : ''}.`,
      })
      setGenerateScheduleOpen(false)
      setSessionsLoaded(false)
      fetchClassSessions()
    } catch (err) {
      setGenFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Generation failed.' })
    } finally {
      setGeneratingSessions(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      {/* Top Breadcrumb & Action Header */}
      <div className="border-b border-[var(--line)] pb-5">
        {/* Breadcrumb row */}
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[var(--navy)] transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Classes
        </button>

        {/* Title row */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-[var(--navy)]">{displayClassName}</h1>
            {grade && grade.toLowerCase() !== 'general' && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                {grade}
              </span>
            )}
            {d.archived && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                Archived
              </span>
            )}
          </div>

          {/* Save Bar */}
          <div className="flex items-center gap-3">
            {dirty && (
              <span className="text-xs font-medium text-amber-600 flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                Unsaved changes
              </span>
            )}
            <Button
              type="button"
              onClick={onSave}
              disabled={saving || (!dirty && !isNew)}
              className="flex items-center gap-2 bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving…' : isNew ? 'Create class' : 'Save changes'}
            </Button>
            {editor.id && (
              <Link
                href={`/whiteboard?class=${editor.id}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)]"
              >
                <Layers className="h-3.5 w-3.5" />
                Open Interactive Whiteboard
              </Link>
            )}
          </div>
        </div>

        {/* Metadata row */}
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>
            {enrolledStudents.length} student{enrolledStudents.length === 1 ? '' : 's'} ·{' '}
            {enrolledTeachers.length} teacher{enrolledTeachers.length === 1 ? '' : 's'} ·{' '}
            {customSubjects.length + assignedPlanIds.length} subject
            {customSubjects.length + assignedPlanIds.length === 1 ? '' : 's'} ·{' '}
            {materials.length} material{materials.length === 1 ? '' : 's'}
          </span>
        </div>

        {/* Sibling Classes Quick-Switcher */}
        {grade && grade.toLowerCase() !== 'general' && siblingClasses.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] font-medium text-slate-500">Classes in {grade}:</span>
            <span className="rounded bg-[var(--navy)] text-white px-2 py-0.5 text-[11px] font-semibold">
              {displayClassName}
            </span>
            {siblingClasses.map((sib) => {
              const sibInfo = parseGradeAndSection(sib)
              return (
                <button
                  key={sib.id}
                  type="button"
                  onClick={async () => {
                    if (dirty && !(await confirm({ title: 'Discard unsaved class changes?', description: 'Your changes have not been saved and will be lost.', variant: 'warning', confirmLabel: 'Discard' }))) return
                    onSwitchClass?.(sib.id)
                  }}
                  className="rounded border border-[var(--line)] bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-[var(--navy)] transition-colors"
                >
                  {sibInfo.className}
                </button>
              )
            })}
            {onAddSiblingClass && (
              <button
                type="button"
                onClick={() => onAddSiblingClass(grade)}
                className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors ml-1"
              >
                <Plus className="h-3 w-3" />
                Add Class
              </button>
            )}
          </div>
        )}
      </div>

      {/* Alerts */}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg bg-red-50 p-3.5 text-sm text-red-700 border border-red-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3.5 text-sm text-emerald-800 border border-emerald-200"
        >
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Canvas-Style Tab Navigation */}
      <nav aria-label="Class navigation" className="flex border-b border-[var(--line)]">
        <button
          type="button"
          onClick={() => setActiveTab('people')}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-all ${
            activeTab === 'people'
              ? 'border-[var(--navy)] text-[var(--navy)]'
              : 'border-transparent text-slate-500 hover:text-[var(--navy)]'
          }`}
        >
          <Users className="h-4 w-4" />
          People (Roster)
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
            {enrolledStudents.length + enrolledTeachers.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('plan_materials')}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-all ${
            activeTab === 'plan_materials'
              ? 'border-[var(--navy)] text-[var(--navy)]'
              : 'border-transparent text-slate-500 hover:text-[var(--navy)]'
          }`}
        >
          <Layers className="h-4 w-4" />
          Class Plan & Materials
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
            {materials.length + assignedPlanIds.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-all ${
            activeTab === 'settings'
              ? 'border-[var(--navy)] text-[var(--navy)]'
              : 'border-transparent text-slate-500 hover:text-[var(--navy)]'
          }`}
        >
          <Settings className="h-4 w-4" />
          Grade & Class Settings
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('sessions')
            if (!sessionsLoaded && editor.id) fetchClassSessions()
          }}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-all ${
            activeTab === 'sessions'
              ? 'border-[var(--navy)] text-[var(--navy)]'
              : 'border-transparent text-slate-500 hover:text-[var(--navy)]'
          }`}
        >
          <Calendar className="h-4 w-4" />
          Sessions
          {sessionsTab.length > 0 && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
              {sessionsTab.length}
            </span>
          )}
        </button>

        {editor.id && (
          <Link
            href={`/classes/${editor.id}/daily-feed`}
            className="ml-auto flex items-center gap-1.5 border-b-2 border-transparent px-4 py-3 text-sm font-semibold text-slate-600 hover:text-[var(--navy)]"
          >
            <Clock className="h-4 w-4" />
            Daily Feed Logger
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
          </Link>
        )}
      </nav>

      {/* TAB 1: PEOPLE / ROSTER */}
      {activeTab === 'people' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder="Filter roster by name..."
                value={peopleSearch}
                onChange={(e) => setPeopleSearch(e.target.value)}
                className="w-64"
              />
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'all' | 'teachers' | 'students')}
                className="h-10 rounded-[10px] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                aria-label="Filter roster by role"
              >
                <option value="all">All Roles ({enrolledTeachers.length + enrolledStudents.length})</option>
                <option value="teachers">Teachers ({enrolledTeachers.length})</option>
                <option value="students">Students ({enrolledStudents.length})</option>
              </select>
            </div>

            <Button
              type="button"
              onClick={() => setAddPeopleOpen(true)}
              className="flex items-center gap-2 bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] text-xs"
            >
              <UserPlus className="h-4 w-4" />
              + Add People to Class
            </Button>
          </div>

          <div className="overflow-hidden rounded-[13px] border border-[var(--line)] bg-white shadow-xs">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--line)] bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th scope="col" className="px-5 py-3">Name</th>
                  <th scope="col" className="px-5 py-3">Role in Class</th>
                  <th scope="col" className="px-5 py-3">Status</th>
                  <th scope="col" className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {filteredRoster.map((person) => (
                  <tr key={person.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white ${
                            person.roleType === 'teacher'
                              ? 'bg-[var(--navy)]'
                              : 'bg-[var(--emerald-dark)]'
                          }`}
                        >
                          {person.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-semibold text-[var(--navy)]">{person.name}</p>
                          {person.roleType === 'student' && (
                            <div className="flex flex-wrap items-center gap-2 mt-0.5">
                              <Link
                                href={`/learners/${person.id}`}
                                className="text-[11px] text-emerald-700 hover:underline flex items-center gap-0.5"
                              >
                                View Learner Profile &rarr;
                              </Link>
                              {(() => {
                                const sc = getStudentCohorts(person.id, allClasses)
                                if (!sc.isDualRostered) return null
                                return (
                                  <span
                                    className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 border border-indigo-200"
                                    title={sc.summaryText}
                                  >
                                    In several groups ({sc.homeroom ? 'Main class' : ''}
                                    {sc.skillGroups.length > 0 ? ` + ${sc.skillGroups.length} Skill Group${sc.skillGroups.length > 1 ? 's' : ''}` : ''}
                                    {sc.enrichmentGroups.length > 0 ? ` + ${sc.enrichmentGroups.length} Enrichment` : ''})
                                  </span>
                                )
                              })()}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          person.roleType === 'teacher'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {person.roleType === 'teacher' ? (
                          <Users className="h-3 w-3" />
                        ) : (
                          <GraduationCap className="h-3 w-3" />
                        )}
                        {person.roleLabel}
                      </span>
                    </td>

                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Active
                      </span>
                    </td>

                    <td className="px-5 py-3.5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRemovePerson(person.id, person.roleType)}
                        className="text-slate-400 hover:text-red-600 hover:bg-red-50 text-xs"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))}

                {filteredRoster.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-slate-500">
                      {peopleSearch
                        ? 'No people match your search in this class.'
                        : 'No teachers or students enrolled yet. Click "+ Add People to Class" above.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: PLAN & MATERIALS (Canvas LMS-Style Decoupled Class Planning) */}
      {activeTab === 'plan_materials' && (
        <div className="space-y-6">
          {/* Top Control Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[var(--navy)] flex items-center gap-2">
                <Layers className="h-4 w-4 text-emerald-600" />
                Class Plan & Materials
              </h2>
              <p className="text-xs text-slate-500">
                Plan lessons, upload files, write instructions, and link media. Independent of or enriched with Doodlepad curriculum.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setManageSubjectsOpen(true)}
                className="text-xs flex items-center gap-1.5"
              >
                <BookOpen className="h-3.5 w-3.5 text-slate-500" />
                Manage Subjects ({customSubjects.length + assignedPlanIds.length})
              </Button>

              {customSubjects.some((s) => (s.preferred_days?.length ?? 0) > 0 && !!s.default_time) && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={generatingSchedule}
                  onClick={handleGenerateWeeklySchedule}
                  className="text-xs flex items-center gap-1.5 border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                >
                  {generatingSchedule ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-700" />
                  ) : (
                    <Calendar className="h-3.5 w-3.5 text-emerald-700" />
                  )}
                  Generate weekly sessions on calendar
                </Button>
              )}

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setMaterialError('')
                  setUploadDocOpen(true)
                }}
                className="text-xs flex items-center gap-1.5"
              >
                <Upload className="h-3.5 w-3.5 text-emerald-700" />
                Upload Document
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setMaterialError('')
                  setAddTextOpen(true)
                }}
                className="text-xs flex items-center gap-1.5"
              >
                <AlignLeft className="h-3.5 w-3.5 text-blue-700" />
                Add Text / Notes
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setMaterialError('')
                  setAddMediaOpen(true)
                }}
                className="text-xs flex items-center gap-1.5"
              >
                <Video className="h-3.5 w-3.5 text-purple-700" />
                Add Media Link
              </Button>

              <Button
                type="button"
                size="sm"
                onClick={() => setImportCurriculumOpen(true)}
                className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] text-xs flex items-center gap-1.5"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Bring in Topics from Curriculum
              </Button>
            </div>
          </div>

          {/* Schedule Feedback Banner */}
          {scheduleFeedback && (
            <div
              role="status"
              className={`flex items-center justify-between gap-3 rounded-lg p-3 text-xs border ${
                scheduleFeedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-red-50 text-red-700 border-red-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {scheduleFeedback.type === 'success' ? (
                  <Calendar className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                )}
                <span>{scheduleFeedback.message}</span>
              </div>
              {scheduleFeedback.type === 'success' && (
                <Link
                  href="/sessions"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-900 underline shrink-0"
                >
                  View on Calendar
                  <ExternalLink className="h-3 w-3" />
                </Link>
              )}
            </div>
          )}

          {/* Subject Filter Bar */}
          {(customSubjects.length > 0 || assignedPlanIds.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--line)] pb-3">
              <span className="text-xs font-semibold text-slate-500 mr-1">Filter by subject:</span>
              <button
                type="button"
                onClick={() => setSelectedSubjectFilter('all')}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedSubjectFilter === 'all'
                    ? 'bg-[var(--navy)] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All ({materials.length})
              </button>

              {customSubjects.map((sub) => {
                const count = materials.filter((m) => m.subjectId === sub.id).length
                const isSelected = selectedSubjectFilter === sub.id
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSelectedSubjectFilter(sub.id)}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-[var(--navy)] text-white'
                        : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    <span>{sub.name}</span>
                    <span className="text-[10px] opacity-75">({count})</span>
                  </button>
                )
              })}

              {assignedPlanIds.map((planId) => {
                const plan = plans.find((p) => p.id === planId)
                if (!plan) return null
                const count = materials.filter((m) => m.planId === planId || m.subjectId === plan.subject_id).length
                const isSelected = selectedSubjectFilter === planId
                return (
                  <button
                    key={planId}
                    type="button"
                    onClick={() => setSelectedSubjectFilter(planId)}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-[var(--navy)] text-white'
                        : 'bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100'
                    }`}
                  >
                    <span>{plan.title}</span>
                    <span className="text-[10px] opacity-75">({count})</span>
                  </button>
                )
              })}
            </div>
          )}

          {/* Materials Content List */}
          {filteredMaterials.length === 0 ? (
            <div className="rounded-[13px] border border-dashed border-slate-300 p-8 text-center bg-white space-y-3">
              <Layers className="mx-auto h-8 w-8 text-slate-300" />
              <div>
                <h3 className="text-sm font-semibold text-[var(--navy)]">
                  {selectedSubjectFilter === 'all'
                    ? 'No class materials uploaded or planned yet'
                    : 'No materials found for this subject filter'}
                </h3>
                <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                  Organize your class just like Canvas LMS: upload documents, write lesson plans, link external videos/boards, or bring in curriculum topics.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setMaterialError('')
                    setUploadDocOpen(true)
                  }}
                  className="text-xs flex items-center gap-1"
                >
                  <Upload className="h-3 w-3 text-emerald-700" />
                  Upload Document
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setMaterialError('')
                    setAddTextOpen(true)
                  }}
                  className="text-xs flex items-center gap-1"
                >
                  <AlignLeft className="h-3 w-3 text-blue-700" />
                  Add Text
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setMaterialError('')
                    setAddMediaOpen(true)
                  }}
                  className="text-xs flex items-center gap-1"
                >
                  <Video className="h-3 w-3 text-purple-700" />
                  Add Media
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setImportCurriculumOpen(true)}
                  className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] text-xs flex items-center gap-1"
                >
                  <FolderOpen className="h-3 w-3" />
                  Import from Curriculum
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredMaterials.map((mat) => {
                const subjectName = getSubjectName(mat.subjectId) || getSubjectName(mat.planId)
                return (
                  <div
                    key={mat.id}
                    className="flex items-start justify-between rounded-xl border border-[var(--line)] bg-white p-4 shadow-xs hover:border-slate-300 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          mat.type === 'document'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : mat.type === 'text'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : mat.type === 'media'
                                ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {mat.type === 'document' && <FileText className="h-4 w-4" />}
                        {mat.type === 'text' && <AlignLeft className="h-4 w-4" />}
                        {mat.type === 'media' && <Video className="h-4 w-4" />}
                        {mat.type === 'curriculum_topic' && <GraduationCap className="h-4 w-4" />}
                      </div>

                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-[var(--navy)]">{mat.title}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                              mat.type === 'document'
                                ? 'bg-emerald-100 text-emerald-800'
                                : mat.type === 'text'
                                  ? 'bg-blue-100 text-blue-800'
                                  : mat.type === 'media'
                                    ? 'bg-purple-100 text-purple-800'
                                    : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {mat.type === 'curriculum_topic' ? 'Curriculum Topic' : mat.type}
                          </span>
                          {subjectName && (
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                              {subjectName}
                            </span>
                          )}
                        </div>

                        {mat.content && (
                          <p className="text-xs text-slate-600 line-clamp-3 whitespace-pre-wrap">
                            {mat.content}
                          </p>
                        )}

                        {mat.type === 'document' && (
                          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-500">
                            {mat.fileName && (
                              <span className="flex items-center gap-1 font-mono text-[11px] text-slate-600">
                                <Paperclip className="h-3 w-3" />
                                {mat.fileName}
                              </span>
                            )}
                            {mat.fileSize && <span>{formatBytes(mat.fileSize)}</span>}
                            {mat.url && (
                              <a
                                href={mat.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-semibold"
                              >
                                <Download className="h-3 w-3" />
                                Open / Download
                              </a>
                            )}
                          </div>
                        )}

                        {mat.type === 'media' && mat.url && (
                          <div className="pt-1 text-xs">
                            <a
                              href={mat.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-purple-700 hover:underline font-medium break-all"
                            >
                              <Link2 className="h-3 w-3 shrink-0" />
                              {mat.url}
                            </a>
                          </div>
                        )}

                        {mat.type === 'curriculum_topic' && (
                          <div className="pt-1 flex items-center gap-2 text-[11px] text-slate-500">
                            <span>Imported from Doodlepad Curriculum</span>
                            <Link
                              href="/curriculum"
                              className="text-emerald-700 hover:underline flex items-center gap-0.5 font-medium"
                            >
                              View in Curriculum &rarr;
                            </Link>
                          </div>
                        )}
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteMaterial(mat.id)}
                      className="text-slate-400 hover:text-red-600 hover:bg-red-50 text-xs shrink-0"
                      aria-label={`Delete material ${mat.title}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )
              })}
            </div>
          )}

          {/* Assigned Curriculum Plan Outlines Accordion */}
          {assignedPlanIds.length > 0 && (
            <div className="pt-6 border-t border-[var(--line)] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[var(--navy)] flex items-center gap-1.5">
                    <BookOpen className="h-4 w-4 text-emerald-600" />
                    Linked Curriculum Outlines ({assignedPlanIds.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Full course unit outlines synced with Doodlepad Curriculum Studio.
                  </p>
                </div>
                <Button asChild size="sm" variant="outline" className="text-xs">
                  <Link href="/curriculum" className="flex items-center gap-1.5">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Curriculum Studio
                  </Link>
                </Button>
              </div>

              <div className="space-y-3">
                {assignedPlanIds.map((planId) => {
                  const plan = plans.find((p) => p.id === planId)
                  if (!plan) return null
                  const subject = subjects.find((s) => s.id === plan.subject_id)
                  const isExpanded = expandedPlans.has(planId)
                  const unitCount = plan.units?.length || 0

                  return (
                    <div
                      key={planId}
                      className="overflow-hidden rounded-[13px] border border-[var(--line)] bg-white shadow-xs"
                    >
                      <div
                        onClick={() => toggleExpandPlan(planId)}
                        className="flex cursor-pointer items-center justify-between bg-slate-50/70 p-4 hover:bg-slate-100/60 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            className="text-slate-400 hover:text-slate-700"
                            aria-label="Toggle module"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </button>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-[var(--navy)]">{plan.title}</span>
                              {subject && (
                                <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 border border-[var(--line)]">
                                  {subject.name}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {unitCount} learning unit{unitCount === 1 ? '' : 's'}
                              {plan.overview ? ` · ${plan.overview.slice(0, 50)}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleTogglePlan(planId)
                            }}
                            className="text-xs text-slate-400 hover:text-red-600 hover:bg-red-50"
                          >
                            Unassign
                          </Button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-[var(--line)] bg-[var(--bg-soft)] p-4 space-y-3">
                          {unitCount === 0 ? (
                            <p className="text-xs text-slate-400 italic">
                              No learning units defined in this outline.
                            </p>
                          ) : (
                            plan.units.map((unit, uIdx) => {
                              const unitActivities = activities.filter(
                                (act) => act.plan_id === planId && act.unit_index === uIdx,
                              )

                              return (
                                <div
                                  key={uIdx}
                                  className="space-y-2 rounded-lg border border-[var(--line)] bg-white p-3.5 text-xs shadow-xs"
                                >
                                  <div className="flex items-start gap-3">
                                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 font-semibold text-slate-600">
                                      {uIdx + 1}
                                    </span>
                                    <div className="flex-1 space-y-1">
                                      <div className="flex items-center justify-between gap-2">
                                        <p className="font-semibold text-[var(--navy)]">{unit.title}</p>
                                        <div className="flex items-center gap-2">
                                          {unitActivities.length > 0 && (
                                            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 border border-blue-200">
                                              {unitActivities.length}{' '}
                                              {unitActivities.length === 1 ? 'activity' : 'activities'}
                                            </span>
                                          )}
                                          <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => handleImportCurriculumTopic(plan, unit.title, unit.goals)}
                                            className="text-[11px] h-6 px-2 text-emerald-700 hover:bg-emerald-50"
                                          >
                                            + Import as Material
                                          </Button>
                                        </div>
                                      </div>
                                      {unit.goals && (
                                        <p className="text-slate-500">{unit.goals}</p>
                                      )}
                                    </div>
                                  </div>

                                  {unitActivities.length > 0 && (
                                    <div className="ml-8 space-y-1.5 border-t border-slate-100 pt-2.5">
                                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                        Unit Activities
                                      </span>
                                      <div className="space-y-1.5">
                                        {unitActivities.map((act) => (
                                          <div
                                            key={act.id}
                                            className="flex items-center justify-between rounded-md border border-[var(--line)] bg-slate-50/70 px-3 py-1.5 text-xs hover:bg-slate-100/70 transition-colors"
                                          >
                                            <div className="flex items-center gap-2">
                                              <FileText className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                              <span className="font-medium text-[var(--navy)]">
                                                {act.title}
                                              </span>
                                            </div>
                                            <Link
                                              href="/activities"
                                              className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 hover:underline flex items-center gap-1"
                                            >
                                              View in Activities &rarr;
                                            </Link>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )
                            })
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: SESSIONS - Canvas-Style Operational Class Blocks */}
      {activeTab === 'sessions' && (
        <div className="space-y-5">
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[var(--navy)] flex items-center gap-2">
                <Calendar className="h-4 w-4 text-emerald-600" />
                Class Sessions
              </h2>
              <p className="text-xs text-slate-500">
                Operational learning blocks across the term. Expand each session to view prep, materials, and linked assignments.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={fetchClassSessions}
                disabled={sessionsLoading}
                className="text-xs flex items-center gap-1.5"
              >
                {sessionsLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Clock className="h-3.5 w-3.5" />}
                Refresh
              </Button>
              {editor.id && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => { setGenFeedback(null); setGenerateScheduleOpen(true) }}
                  className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] text-xs flex items-center gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Generate Recurring Schedule
                </Button>
              )}
            </div>
          </div>

          {/* Gen feedback banner */}
          {genFeedback && (
            <div className={`flex items-center gap-2 rounded-lg p-3 text-xs border ${
              genFeedback.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'
            }`}>
              {genFeedback.type === 'success' ? (
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
              )}
              <span>{genFeedback.message}</span>
            </div>
          )}

          {/* Error */}
          {sessionsError && (
            <div className="flex items-center gap-2 rounded-lg bg-red-50 p-3 text-xs text-red-700 border border-red-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {sessionsError}
            </div>
          )}

          {/* Active Weekly Theme */}
          {activeTheme && (
            <div className="flex flex-wrap items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-0.5">Active Theme Question</p>
                <p className="text-sm font-semibold text-[var(--navy)]">{activeTheme.question}</p>
                {activeTheme.subject_focus.length > 0 && (
                  <p className="mt-1 text-xs text-emerald-700">
                    Subject focus: {activeTheme.subject_focus.map((s) => s.subject).join(', ')}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Sessions list */}
          {sessionsLoading ? (
            <div className="flex items-center justify-center py-12 text-slate-500 text-sm gap-2">
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading sessions...
            </div>
          ) : sessionsTab.length === 0 ? (
            <div className="rounded-[13px] border border-dashed border-slate-300 p-10 text-center bg-white space-y-3">
              <Calendar className="mx-auto h-8 w-8 text-slate-300" />
              <div>
                <h3 className="text-sm font-semibold text-[var(--navy)]">No sessions scheduled yet</h3>
                <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                  Generate a recurring schedule across the term, or add ad-hoc sessions from the Sessions calendar.
                </p>
              </div>
              {editor.id && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => { setGenFeedback(null); setGenerateScheduleOpen(true) }}
                  className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] text-xs"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Generate Recurring Schedule
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {sessionsTab.map((session, idx) => {
                const sessionNum = idx + 1
                const isExpanded = expandedSessions.has(session.id)
                const snap = session.activity_snapshot as any
                const topicTitle = snap?.title || session.title || 'Class Session'
                const startDate = new Date(session.starts_at)
                const endDate = new Date(session.ends_at)
                const dateLabel = startDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
                const timeLabel = `${startDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} – ${endDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
                const statusColor =
                  session.status === 'completed'
                    ? 'bg-emerald-100 text-emerald-800'
                    : session.status === 'cancelled'
                      ? 'bg-red-100 text-red-700'
                      : 'bg-blue-50 text-blue-700'
                const linkedAssignments = sessionAssignments[session.id]

                return (
                  <div key={session.id} className="overflow-hidden rounded-xl border border-[var(--line)] bg-white shadow-xs">
                    {/* Session header */}
                    <button
                      type="button"
                      onClick={() => handleToggleSession(session.id)}
                      className="w-full flex items-start justify-between gap-4 p-4 text-left hover:bg-slate-50/60 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--navy)] text-white text-xs font-bold mt-0.5">
                          {sessionNum}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-0.5">
                            <span className="font-bold text-[var(--navy)] text-sm">Class {sessionNum}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${statusColor}`}>
                              {session.status}
                            </span>
                          </div>
                          <p className="text-xs text-slate-700 font-medium truncate">{topicTitle}</p>
                          <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-slate-500">
                            <span className="flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {dateLabel}
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {timeLabel}
                            </span>
                            {snap?.goals?.length > 0 && (
                              <span className="text-emerald-600">
                                {snap.goals.length} objective{snap.goals.length === 1 ? '' : 's'}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 mt-1">
                        {isExpanded ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
                      </div>
                    </button>

                    {/* Expanded detail */}
                    {isExpanded && (
                      <div className="border-t border-[var(--line)] bg-slate-50/40 p-5 space-y-5">
                        {/* Apply Theme Focus */}
                        {activeTheme && activeTheme.subject_focus.length > 0 && (
                          <div className="space-y-2 pb-4 border-b border-[var(--line)]">
                            <p className="text-xs font-bold text-emerald-700 uppercase tracking-wider">Apply Theme Focus</p>
                            <div className="flex flex-wrap gap-2">
                              {activeTheme.subject_focus.map((sf) => (
                                <button
                                  key={sf.subject}
                                  type="button"
                                  onClick={() => setThemeFocusSession(themeFocusSession === `${session.id}:${sf.subject}` ? null : `${session.id}:${sf.subject}`)}
                                  className="rounded-full border border-emerald-200 bg-white px-3 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                                >
                                  {sf.subject}
                                </button>
                              ))}
                            </div>
                            {activeTheme.subject_focus
                              .filter((sf) => themeFocusSession === `${session.id}:${sf.subject}`)
                              .map((sf) => (
                                <div key={sf.subject} className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                                  <span className="font-semibold">{sf.subject}:</span> {sf.focus}
                                </div>
                              ))}
                          </div>
                        )}
                        {/* Overview & Prep */}
                        <div className="space-y-3">
                          <h4 className="text-xs font-bold text-[var(--navy)] uppercase tracking-wider flex items-center gap-1.5">
                            <AlignLeft className="h-3.5 w-3.5 text-blue-600" />
                            Overview & Prep
                          </h4>
                          {snap?.instructions ? (
                            <p className="text-xs text-slate-600 whitespace-pre-wrap leading-relaxed">{snap.instructions}</p>
                          ) : (
                            <p className="text-xs text-slate-400 italic">No overview added yet.</p>
                          )}

                          {snap?.goals?.length > 0 && (
                            <div className="space-y-1.5">
                              <span className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                                Learning Objectives
                              </span>
                              <ul className="space-y-1">
                                {snap.goals.map((g: string, gi: number) => (
                                  <li key={gi} className="flex items-start gap-2 text-xs text-slate-700">
                                    <span className="mt-0.5 h-4 w-4 shrink-0 flex items-center justify-center rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-bold">
                                      {gi + 1}
                                    </span>
                                    {g}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {snap?.resources?.length > 0 && (
                            <div className="space-y-1.5">
                              <span className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                                Watch / Read Before Session
                              </span>
                              <ul className="space-y-1.5">
                                {snap.resources.map((r: any, ri: number) => (
                                  <li key={ri} className="flex items-center gap-2 text-xs">
                                    <Video className="h-3.5 w-3.5 shrink-0 text-purple-600" />
                                    {r.url ? (
                                      <a href={r.url} target="_blank" rel="noreferrer" className="text-purple-700 hover:underline font-medium flex items-center gap-1">
                                        {r.title || r.url}
                                        <ExternalLink className="h-3 w-3" />
                                      </a>
                                    ) : (
                                      <span className="text-slate-700">{r.title || r.description || 'Resource'}</span>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>

                        {/* Attached Materials */}
                        {snap?.materials && (
                          <div className="space-y-2 pt-3 border-t border-[var(--line)]">
                            <h4 className="text-xs font-bold text-[var(--navy)] uppercase tracking-wider flex items-center gap-1.5">
                              <Paperclip className="h-3.5 w-3.5 text-emerald-600" />
                              Materials
                            </h4>
                            <p className="text-xs text-slate-600 whitespace-pre-wrap">{snap.materials}</p>
                          </div>
                        )}

                        {/* Linked Assignments */}
                        <div className="space-y-2 pt-3 border-t border-[var(--line)]">
                          <h4 className="text-xs font-bold text-[var(--navy)] uppercase tracking-wider flex items-center gap-1.5">
                            <FileText className="h-3.5 w-3.5 text-amber-600" />
                            Linked Assignments
                          </h4>
                          {linkedAssignments === undefined ? (
                            <p className="text-xs text-slate-400 flex items-center gap-1.5">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              Loading assignments...
                            </p>
                          ) : linkedAssignments.length === 0 ? (
                            <p className="text-xs text-slate-400 italic">No assignments linked to this session.</p>
                          ) : (
                            <ul className="space-y-1.5">
                              {linkedAssignments.map((a: any) => (
                                <li key={a.id} className="flex items-center justify-between rounded-md border border-[var(--line)] bg-white px-3 py-2 text-xs">
                                  <div className="flex items-center gap-2">
                                    <FileText className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                                    <span className="font-medium text-[var(--navy)]">{a.title}</span>
                                    {a.due_date && (
                                      <span className="text-slate-500">
                                        Due {new Date(a.due_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                                      </span>
                                    )}
                                  </div>
                                  <Link href="/assignments" className="text-[11px] font-semibold text-emerald-700 hover:underline flex items-center gap-1">
                                    View &rarr;
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          )}
                          <Link
                            href="/assignments"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 hover:underline mt-1"
                          >
                            <Plus className="h-3 w-3" />
                            Add assignment for this session
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </div>

                        {/* Footer */}
                        <div className="flex justify-end pt-1 border-t border-[var(--line)]">
                          <Link href="/sessions" className="text-xs font-semibold text-slate-500 hover:text-[var(--navy)] flex items-center gap-1">
                            Open in Sessions Calendar
                            <ExternalLink className="h-3 w-3" />
                          </Link>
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

      {/* TAB 3: GRADE & CLASS SETTINGS */}
      {activeTab === 'settings' && (
        <div className="rounded-[13px] border border-[var(--line)] bg-white p-6 space-y-6">
          <div>
            <h2 className="text-base font-semibold text-[var(--navy)]">Grade & Class Settings</h2>
            <p className="text-xs text-slate-500">
              Configure the grade level, class name, cohort composition, and active status.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor="settings-cohort-select" className="block text-xs font-semibold text-[var(--navy)]">
                Grade / Cohort *
              </label>
              <select
                id="settings-cohort-select"
                value={selectGradeValue}
                onChange={(e) => {
                  const val = e.target.value
                  if (val === '__custom__') {
                    setIsCustomGrade(true)
                  } else {
                    setIsCustomGrade(false)
                    const newFullName = formatClassSectionName(val, className)
                    const preset = ALL_COHORT_PRESETS.find((p) => p.label === val)
                    onUpdate({
                      grade_notes: val,
                      name: newFullName,
                      ...(preset && d.grouping === 'unspecified' ? { grouping: preset.grouping } : {}),
                    })
                  }
                }}
                className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] font-medium shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                <option value="" disabled>
                  Select a grade or cohort...
                </option>
                {STANDARD_COHORT_GROUPS.map((group) => (
                  <optgroup key={group.category} label={group.category}>
                    {group.options.map((opt) => (
                      <option key={opt.label} value={opt.label}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
                {customSchoolGrades.length > 0 && (
                  <optgroup label="School Cohorts">
                    {customSchoolGrades.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Custom">
                  <option value="__custom__">+ Build your own / Custom cohort...</option>
                </optgroup>
              </select>

              {(isCustomGrade || selectGradeValue === '__custom__') && (
                <div className="space-y-1 pt-1">
                  <label className="block text-[11px] font-medium text-slate-600">
                    Custom Cohort Name *
                  </label>
                  <Input
                    value={d.grade_notes || ''}
                    maxLength={100}
                    placeholder="e.g. Forest Pod, Mixed Studio, or STEM Explorers"
                    onChange={(e) => {
                      const newGrade = e.target.value
                      const newFullName = formatClassSectionName(newGrade, className)
                      onUpdate({
                        grade_notes: newGrade,
                        name: newFullName,
                      })
                    }}
                    className="text-sm font-medium"
                  />
                </div>
              )}
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--navy)]">Class Name *</span>
              <Input
                value={className}
                maxLength={100}
                required
                placeholder="e.g. Class A, Room 101, Morning Cohort"
                onChange={(e) => {
                  const newClassName = e.target.value
                  const newFullName = formatClassSectionName(d.grade_notes || '', newClassName)
                  onUpdate({ name: newFullName })
                }}
              />
              <span className="block text-[11px] text-slate-500">
                Full class identifier:{' '}
                <code className="font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
                  {d.name || '(empty)'}
                </code>
              </span>
            </label>

            {multiProgramEnabled && programs.length > 0 && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--navy)]">Program (optional)</span>
                <select
                  value={d.program_id || ''}
                  onChange={(e) => onUpdate({ program_id: e.target.value || null })}
                  className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] font-medium shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                >
                  <option value="">None (General school program)</option>
                  {programs.map((prog) => (
                    <option key={prog.id} value={prog.id}>
                      {prog.name}{prog.age_band ? ` (${prog.age_band})` : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {/* Sibling Classes in this grade */}
          {grade && grade.toLowerCase() !== 'general' && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-slate-600" />
                  <span className="text-xs font-semibold text-[var(--navy)]">
                    All Classes in {grade} ({siblingClasses.length + 1})
                  </span>
                </div>
                {onAddSiblingClass && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onAddSiblingClass(grade)}
                    className="text-xs h-7 text-emerald-700 hover:bg-white"
                  >
                    <Plus className="mr-1 h-3 w-3" />
                    Add class to {grade}
                  </Button>
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                <div className="rounded-lg border-2 border-[var(--navy)] bg-white p-3 text-xs shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[var(--navy)]">{className}</span>
                    <span className="rounded bg-[var(--navy)] text-white px-1.5 py-0.5 text-[9px] font-semibold">
                      Current
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {enrolledStudents.length} student(s) · {enrolledTeachers.length} teacher(s)
                  </p>
                </div>

                {siblingClasses.map((sib) => {
                  const sibInfo = parseGradeAndSection(sib)
                  const sibStudentCount = currentPersonIds(sib.student_ids, students, true).length
                  const sibTeacherCount = currentPersonIds(sib.guide_ids, teachers, true).length
                  return (
                    <div
                      key={sib.id}
                      className="rounded-lg border border-[var(--line)] bg-white p-3 text-xs hover:border-slate-300 transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800">{sibInfo.className}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            if (dirty && !(await confirm({ title: 'Discard unsaved class changes?', description: 'Your changes have not been saved and will be lost.', variant: 'warning', confirmLabel: 'Discard' }))) return
                            onSwitchClass?.(sib.id)
                          }}
                          className="text-[11px] font-semibold text-emerald-700 hover:underline"
                        >
                          Switch &rarr;
                        </button>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {sibStudentCount} student(s) · {sibTeacherCount} teacher(s)
                      </p>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          <div className="space-y-3 pt-2 border-t border-[var(--line)]">
            <span className="block text-xs font-semibold text-[var(--navy)]">
              Cohort Composition
            </span>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 cursor-pointer text-sm">
                <input
                  type="radio"
                  name="cohort-composition"
                  checked={d.grouping === 'same_age'}
                  onChange={() => onUpdate({ grouping: 'same_age' })}
                  className="accent-[var(--navy)]"
                />
                Same-age cohort (Standard grade level)
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-sm">
                <input
                  type="radio"
                  name="cohort-composition"
                  checked={d.grouping === 'mixed_age'}
                  onChange={() => onUpdate({ grouping: 'mixed_age' })}
                  className="accent-[var(--navy)]"
                />
                Mixed-age cohort (Multi-age classroom)
              </label>
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-[var(--line)]">
            <div>
              <span className="block text-xs font-semibold text-[var(--navy)]">
                Dual-Rostering Cohort Purpose
              </span>
              <p className="text-xs text-slate-500 mt-0.5">
                Choose whether this is a learner's main class or a smaller group for extra skill practice or enrichment.
              </p>
            </div>
            {(() => {
              const currentCohortType = classifyCohortType({
                name: d.name,
                grade_notes: d.grade_notes,
              })
              const handleSelectCohortType = (nextType: CohortType) => {
                const nextGradeNotes = injectCohortTag(d.grade_notes, nextType)
                onUpdate({ grade_notes: nextGradeNotes })
              }
              return (
                <div className="grid gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => handleSelectCohortType('homeroom')}
                    className={`rounded-lg border p-3 text-left transition-all ${
                      currentCohortType === 'homeroom'
                        ? 'border-blue-500 bg-blue-50/70 ring-1 ring-blue-500'
                        : 'border-[var(--line)] bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-blue-900">Main class</span>
                      {currentCohortType === 'homeroom' && (
                        <span className="h-2 w-2 rounded-full bg-blue-600" />
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600">
                      Where learners spend most of their day with their peers.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectCohortType('skill_tutoring')}
                    className={`rounded-lg border p-3 text-left transition-all ${
                      currentCohortType === 'skill_tutoring'
                        ? 'border-amber-500 bg-amber-50/70 ring-1 ring-amber-500'
                        : 'border-[var(--line)] bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-900">Skill Tutoring</span>
                      {currentCohortType === 'skill_tutoring' && (
                        <span className="h-2 w-2 rounded-full bg-amber-600" />
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600">
                      Cross-grade literacy clinic or math intervention.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectCohortType('enrichment')}
                    className={`rounded-lg border p-3 text-left transition-all ${
                      currentCohortType === 'enrichment'
                        ? 'border-purple-500 bg-purple-50/70 ring-1 ring-purple-500'
                        : 'border-[var(--line)] bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-purple-900">Enrichment</span>
                      {currentCohortType === 'enrichment' && (
                        <span className="h-2 w-2 rounded-full bg-purple-600" />
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600">
                      Electives, STEM lab, robotics, or arts.
                    </p>
                  </button>
                </div>
              )
            })()}
          </div>

          <div className="space-y-2 pt-2 border-t border-[var(--line)]">
            <label className="flex items-center gap-2 cursor-pointer text-sm font-medium text-[var(--navy)]">
              <input
                type="checkbox"
                checked={d.archived}
                onChange={(e) => onUpdate({ archived: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 accent-[var(--navy)]"
              />
              Archive this class
            </label>
            <p className="text-xs text-slate-500">
              Archiving hides this class from active schedules and rosters, but retains all student records.
            </p>
          </div>

          {editor.id && (
            <div className="rounded-xl border border-red-200 bg-red-50/40 p-4 space-y-3">
              <div>
                <h3 className="text-xs font-bold text-red-900">Danger Zone</h3>
                <p className="text-xs text-red-700 mt-0.5">
                  Permanently delete this class cohort and all associated scheduled sessions.
                </p>
              </div>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setDeleteDialogOpen(true)}
                className="text-xs"
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                Delete class
              </Button>
            </div>
          )}
        </div>
      )}

      {editor.id && (
        <DeleteClassDialog
          open={deleteDialogOpen}
          onOpenChange={setDeleteDialogOpen}
          schoolClass={
            allClasses.find((c) => c.id === editor.id) || {
              id: editor.id,
              name: d.name,
              grouping: d.grouping,
              grade_notes: d.grade_notes,
              archived: d.archived,
              student_ids: d.student_ids,
              guide_ids: d.guide_ids,
              assignments: d.assignments,
              custom_subjects: d.custom_subjects,
              materials: d.materials,
              version: editor.version ?? 1,
              updated_at: '',
            }
          }
          onDeleted={(deletedId) => {
            const target = allClasses.find((c) => c.id === deletedId) || {
              id: deletedId,
              name: d.name,
              grouping: d.grouping,
              grade_notes: d.grade_notes,
              archived: d.archived,
              student_ids: d.student_ids,
              guide_ids: d.guide_ids,
              assignments: d.assignments,
              custom_subjects: d.custom_subjects,
              materials: d.materials,
              version: editor.version ?? 1,
              updated_at: '',
            }
            onDeleteClass?.(target)
            onClose()
          }}
          onArchiveInstead={() => {
            onUpdate({ archived: true })
            setDeleteDialogOpen(false)
          }}
        />
      )}

      {/* Dialogs */}
      <AddPeopleDialog
        open={addPeopleOpen}
        onOpenChange={setAddPeopleOpen}
        currentStudentIds={d.student_ids}
        currentGuideIds={d.guide_ids}
        allStudents={students}
        allTeachers={teachers}
        onAddStudents={handleAddStudents}
        onAddTeachers={handleAddTeachers}
      />

      <ManageSubjectsDialog
        open={manageSubjectsOpen}
        onOpenChange={setManageSubjectsOpen}
        assignedPlanIds={assignedPlanIds}
        plans={plans}
        subjects={subjects}
        onTogglePlan={handleTogglePlan}
        customSubjects={customSubjects}
        onAddCustomSubject={handleAddCustomSubject}
        onUpdateCustomSubject={handleUpdateCustomSubject}
        onRemoveCustomSubject={handleRemoveCustomSubject}
        assignedTeachers={enrolledTeachers}
        onGenerateSchedule={handleGenerateWeeklySchedule}
        generatingSchedule={generatingSchedule}
      />

      {/* Modal: Upload Document */}
      <Dialog open={uploadDocOpen} onOpenChange={setUploadDocOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold text-[var(--navy)]">
              <Upload className="h-5 w-5 text-emerald-600" />
              Upload Class Document
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreateDocument} className="space-y-3 pt-2">
            <div>
              <label className="block text-xs font-semibold text-[var(--navy)] mb-1">
                Document File *
              </label>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.docx,.pptx,.xlsx"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null
                  setSelectedFile(file)
                  if (file && !materialTitle) {
                    setMaterialTitle(file.name.replace(/\.[^/.]+$/, ''))
                  }
                }}
                className="block w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-[var(--navy)] file:text-white hover:file:bg-[var(--navy-hover)]"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                PDF, Word, Excel, PowerPoint, text, or images up to 10 MB.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--navy)] mb-1">
                Display Title (optional)
              </label>
              <Input
                placeholder="e.g. Unit 1 Syllabus, Weekly Problem Set"
                value={materialTitle}
                onChange={(e) => setMaterialTitle(e.target.value)}
                maxLength={200}
                className="text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--navy)] mb-1">
                Link to Subject (optional)
              </label>
              <select
                value={materialSubjectId}
                onChange={(e) => setMaterialSubjectId(e.target.value)}
                className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-xs text-[var(--navy)]"
              >
                <option value="">General (No specific subject)</option>
                {customSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (Custom Subject)
                  </option>
                ))}
                {assignedPlanIds.map((pId) => {
                  const plan = plans.find((p) => p.id === pId)
                  return (
                    <option key={pId} value={pId}>
                      {plan?.title || pId} (Curriculum Plan)
                    </option>
                  )
                })}
              </select>
            </div>

            {materialError && (
              <p className="text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="h-3.5 w-3.5" />
                {materialError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line)]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setUploadDocOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={uploadingFile || !selectedFile}
                className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] text-xs"
              >
                {uploadingFile ? 'Uploading…' : 'Upload File'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Add Text / Notes */}
      <Dialog open={addTextOpen} onOpenChange={setAddTextOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold text-[var(--navy)]">
              <AlignLeft className="h-5 w-5 text-blue-600" />
              Add Text / Lesson Instructions
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreateText} className="space-y-3 pt-2">
            <div>
              <label className="block text-xs font-semibold text-[var(--navy)] mb-1">
                Title *
              </label>
              <Input
                placeholder="e.g. Week 1 Lesson Notes, Lab Safety Guidelines"
                value={materialTitle}
                onChange={(e) => setMaterialTitle(e.target.value)}
                maxLength={200}
                required
                className="text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--navy)] mb-1">
                Link to Subject (optional)
              </label>
              <select
                value={materialSubjectId}
                onChange={(e) => setMaterialSubjectId(e.target.value)}
                className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-xs text-[var(--navy)]"
              >
                <option value="">General (No specific subject)</option>
                {customSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (Custom Subject)
                  </option>
                ))}
                {assignedPlanIds.map((pId) => {
                  const plan = plans.find((p) => p.id === pId)
                  return (
                    <option key={pId} value={pId}>
                      {plan?.title || pId} (Curriculum Plan)
                    </option>
                  )
                })}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--navy)] mb-1">
                Content & Instructions *
              </label>
              <Textarea
                placeholder="Write lesson notes, required readings, prompts, or classroom instructions..."
                value={textContent}
                onChange={(e) => setTextContent(e.target.value)}
                rows={6}
                required
                className="text-xs"
              />
            </div>

            {materialError && (
              <p className="text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="h-3.5 w-3.5" />
                {materialError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line)]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAddTextOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!materialTitle.trim() || !textContent.trim()}
                className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] text-xs"
              >
                Save Notes
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Add Media Link */}
      <Dialog open={addMediaOpen} onOpenChange={setAddMediaOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold text-[var(--navy)]">
              <Video className="h-5 w-5 text-purple-600" />
              Add Media Link
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreateMedia} className="space-y-3 pt-2">
            <div>
              <label className="block text-xs font-semibold text-[var(--navy)] mb-1">
                Title *
              </label>
              <Input
                placeholder="e.g. Solar System Documentary, Figma Design Board"
                value={materialTitle}
                onChange={(e) => setMaterialTitle(e.target.value)}
                maxLength={200}
                required
                className="text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--navy)] mb-1">
                Media URL *
              </label>
              <Input
                type="url"
                placeholder="https://youtube.com/watch?v=... or https://figma.com/..."
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                maxLength={2000}
                required
                className="text-xs font-mono"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                YouTube, Vimeo, Loom, Figma, or any web resource.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--navy)] mb-1">
                Link to Subject (optional)
              </label>
              <select
                value={materialSubjectId}
                onChange={(e) => setMaterialSubjectId(e.target.value)}
                className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-xs text-[var(--navy)]"
              >
                <option value="">General (No specific subject)</option>
                {customSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (Custom Subject)
                  </option>
                ))}
                {assignedPlanIds.map((pId) => {
                  const plan = plans.find((p) => p.id === pId)
                  return (
                    <option key={pId} value={pId}>
                      {plan?.title || pId} (Curriculum Plan)
                    </option>
                  )
                })}
              </select>
            </div>

            {materialError && (
              <p className="text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="h-3.5 w-3.5" />
                {materialError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line)]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAddMediaOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!materialTitle.trim() || !mediaUrl.trim()}
                className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] text-xs"
              >
                Add Media
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Import from Curriculum */}
      <Dialog open={importCurriculumOpen} onOpenChange={setImportCurriculumOpen}>
        <DialogContent className="max-w-xl max-h-[85vh] flex flex-col p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold text-[var(--navy)]">
              <FolderOpen className="h-5 w-5 text-emerald-600" />
              Bring in Topics from Curriculum
            </DialogTitle>
            <p className="text-xs text-slate-500">
              Browse your school's curriculum outlines and import units directly into this class workspace.
            </p>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto space-y-3 min-h-0 border border-[var(--line)] rounded-lg p-3">
            {plans.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <BookOpen className="mx-auto h-7 w-7 text-slate-300" />
                <p className="text-xs font-semibold text-slate-600">No curriculum outlines created yet</p>
                <p className="text-[11px] text-slate-400">
                  You can plan classes with custom subjects and uploaded materials, or create courses in Curriculum Studio.
                </p>
                <Button asChild size="sm" variant="outline" className="text-xs">
                  <Link href="/curriculum" className="flex items-center gap-1.5">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Curriculum Studio
                  </Link>
                </Button>
              </div>
            ) : (
              plans.map((plan) => {
                const subject = subjects.find((s) => s.id === plan.subject_id)
                const units = plan.units || []

                return (
                  <div key={plan.id} className="rounded-lg border border-[var(--line)] bg-white p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-xs text-[var(--navy)]">{plan.title}</span>
                          {subject && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] text-slate-600 font-medium">
                              {subject.name}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400">
                          {units.length} unit(s)
                          {plan.source_name ? ` · ${plan.source_name}` : ''}
                        </p>
                      </div>
                    </div>

                    {units.length === 0 ? (
                      <p className="text-[11px] text-slate-400 italic pl-2">No units in this plan.</p>
                    ) : (
                      <div className="space-y-1.5 pt-1 pl-2 border-l-2 border-slate-200">
                        {units.map((unit, idx) => {
                          const alreadyImported = materials.some(
                            (m) => m.type === 'curriculum_topic' && m.planId === plan.id && m.unitTitle === unit.title,
                          )

                          return (
                            <div
                              key={idx}
                              className="flex items-center justify-between rounded bg-slate-50/70 p-2 text-xs"
                            >
                              <div className="min-w-0 pr-2">
                                <span className="font-medium text-slate-800">{unit.title}</span>
                                {unit.goals && (
                                  <p className="text-[11px] text-slate-500 truncate">{unit.goals}</p>
                                )}
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                disabled={alreadyImported}
                                onClick={() => handleImportCurriculumTopic(plan, unit.title, unit.goals)}
                                className={`text-[11px] h-7 px-2 shrink-0 ${
                                  alreadyImported
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                                    : 'bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]'
                                }`}
                              >
                                {alreadyImported ? 'Imported' : '+ Import to Class'}
                              </Button>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>

          <div className="pt-3 flex justify-end">
            <Button
              type="button"
              onClick={() => setImportCurriculumOpen(false)}
              className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] text-xs"
            >
              Done
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal: Generate Recurring Schedule */}
      <Dialog open={generateScheduleOpen} onOpenChange={setGenerateScheduleOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold text-[var(--navy)]">
              <Calendar className="h-5 w-5 text-emerald-600" />
              Generate Recurring Schedule
            </DialogTitle>
            <p className="text-xs text-slate-500 mt-1">
              Create a sequence of class sessions across the term based on a recurring weekly pattern.
            </p>
          </DialogHeader>

          <form onSubmit={handleGenerateSessions} className="space-y-4 pt-2">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[var(--navy)] mb-1">Term Start Date *</label>
                <Input type="date" value={genStartDate} onChange={(e) => setGenStartDate(e.target.value)} required className="text-xs" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--navy)] mb-1">Term End Date *</label>
                <Input type="date" value={genEndDate} onChange={(e) => setGenEndDate(e.target.value)} required className="text-xs" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--navy)] mb-2">Meeting Days *</label>
              <div className="flex flex-wrap gap-2">
                {(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const).map((day) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleGenDay(day)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      genDays.includes(day) ? 'bg-[var(--navy)] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {day.charAt(0).toUpperCase() + day.slice(1, 3)}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[var(--navy)] mb-1">Start Time *</label>
                <Input type="time" value={genStartTime} onChange={(e) => setGenStartTime(e.target.value)} required className="text-xs" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--navy)] mb-1">End Time *</label>
                <Input type="time" value={genEndTime} onChange={(e) => setGenEndTime(e.target.value)} required className="text-xs" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--navy)] mb-1">Topic / Series Title (optional)</label>
              <Input
                placeholder={`e.g. ${d.name || 'Course Sessions'}`}
                value={genTitle}
                onChange={(e) => setGenTitle(e.target.value)}
                maxLength={200}
                className="text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--navy)] mb-1">Timezone (optional)</label>
              <Input
                placeholder="e.g. America/Toronto (defaults to school timezone)"
                value={genTimezone}
                onChange={(e) => setGenTimezone(e.target.value)}
                maxLength={100}
                className="text-xs font-mono"
              />
            </div>

            {genFeedback?.type === 'error' && (
              <p className="text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="h-3.5 w-3.5" />
                {genFeedback.message}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line)]">
              <Button type="button" variant="outline" size="sm" onClick={() => setGenerateScheduleOpen(false)} className="text-xs">
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={generatingSessions || !genStartDate || !genEndDate || genDays.length === 0}
                className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] text-xs"
              >
                {generatingSessions ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    Generating…
                  </>
                ) : (
                  'Generate Sessions'
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
