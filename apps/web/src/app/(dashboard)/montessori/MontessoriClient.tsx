'use client'

import React, { useState, useTransition, useMemo, useRef, useEffect } from 'react'
import {
  type MontessoriArea,
  type MontessoriStatus,
  type MontessoriEngagement,
  type MontessoriInterestLevel,
  type MontessoriLessonRecord,
  type MontessoriChildPlan,
  type MontessoriStudentSummary,
  MONTESSORI_AREAS,
  MONTESSORI_STATUS_CONFIG,
  MONTESSORI_INTEREST_LEVELS,
  computeStudentProgress,
} from '@/lib/montessori'
import {
  Search,
  Users,
  Plus,
  BookOpen,
  CheckCircle2,
  Printer,
  ChevronRight,
  ChevronDown,
  Loader2,
  FileText,
  Trash2,
  X,
  Layers,
} from 'lucide-react'

interface PeerMatch {
  student_id: string
  first_name: string
  last_name: string
  status: MontessoriStatus
  engagement_level: MontessoriEngagement
  repetition_count: number
}

export interface MontessoriClientProps {
  schoolId: string
  role?: 'operator' | 'teacher_guide'
  students: MontessoriStudentSummary[]
  initialSelectedStudentId?: string | null
  initialPlan?: MontessoriChildPlan | null
  initialRecords?: MontessoriLessonRecord[]
  initialArea?: string
  embedded?: boolean
}

const STATUS_SELECT_STYLES: Record<MontessoriStatus, string> = {
  planned: 'border-slate-200 bg-slate-50 text-slate-700',
  presented: 'border-amber-200 bg-amber-50/60 text-amber-800',
  practicing: 'border-sky-200 bg-sky-50/60 text-sky-800',
  mastered: 'border-emerald-200 bg-emerald-50/60 text-emerald-800',
}

function calculateAge(dateOfBirth?: string | null): string {
  if (!dateOfBirth) return ''
  const birth = new Date(dateOfBirth)
  if (isNaN(birth.getTime())) return ''
  const now = new Date()
  let years = now.getFullYear() - birth.getFullYear()
  let months = now.getMonth() - birth.getMonth()
  if (months < 0 || (months === 0 && now.getDate() < birth.getDate())) {
    years--
    months += 12
  }
  if (years < 0) return ''
  if (years === 0) return `${months}m`
  return months > 0 ? `${years}y ${months}m` : `${years}y`
}

export default function MontessoriClient({
  schoolId,
  role = 'operator',
  students: initialStudents,
  initialSelectedStudentId = initialStudents[0]?.student_id || null,
  initialPlan = null,
  initialRecords = [],
  initialArea = 'practical_life',
  embedded = false,
}: MontessoriClientProps) {
  const [students, setStudents] = useState<MontessoriStudentSummary[]>(initialStudents)
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(initialSelectedStudentId)
  const [plan, setPlan] = useState<MontessoriChildPlan | null>(initialPlan)
  const [records, setRecords] = useState<MontessoriLessonRecord[]>(initialRecords)
  const [activeArea, setActiveArea] = useState<MontessoriArea>(
    (initialArea as MontessoriArea) || 'practical_life'
  )
  const [searchQuery, setSearchQuery] = useState('')
  const [isPending, startTransition] = useTransition()

  // Slide-over detail drawer (unified notes + cohort)
  const [drawerRecord, setDrawerRecord] = useState<MontessoriLessonRecord | null>(null)
  const [observationDraft, setObservationDraft] = useState('')
  const [notesRepetitionDraft, setNotesRepetitionDraft] = useState<number>(0)
  const [notesInterestDraft, setNotesInterestDraft] = useState<MontessoriInterestLevel>('engaged')
  const [notesStatusDraft, setNotesStatusDraft] = useState<MontessoriStatus>('planned')

  // Spontaneous Cohort state (used in drawer)
  const [cohortPeers, setCohortPeers] = useState<PeerMatch[]>([])
  const [loadingCohort, setLoadingCohort] = useState(false)
  const [selectedGroupPeerIds, setSelectedGroupPeerIds] = useState<string[]>([])
  const [isBatchGroupSaving, setIsBatchGroupSaving] = useState(false)

  // Minimal feedback banner
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null)

  // Add custom activity modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [newActivitySubArea, setNewActivitySubArea] = useState('')
  const [newActivityName, setNewActivityName] = useState('')
  const [newActivityStatus, setNewActivityStatus] = useState<MontessoriStatus>('planned')

  // Print conference summary modal
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)

  // Catalog seeding dropdown
  const [isCatalogMenuOpen, setIsCatalogMenuOpen] = useState(false)
  const catalogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isCatalogMenuOpen) return
    function handleClickOutside(event: MouseEvent) {
      if (catalogRef.current && !catalogRef.current.contains(event.target as Node)) {
        setIsCatalogMenuOpen(false)
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsCatalogMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isCatalogMenuOpen])

  // Plan notes saving state
  const [planNotesDraft, setPlanNotesDraft] = useState(initialPlan?.notes || '')
  const [isSavingPlan, setIsSavingPlan] = useState(false)

  const selectedStudent = useMemo(() => {
    return students.find((s) => s.student_id === selectedStudentId) || null
  }, [students, selectedStudentId])

  const filteredStudents = useMemo(() => {
    if (!searchQuery.trim()) return students
    const q = searchQuery.toLowerCase()
    return students.filter(
      (s) =>
        s.first_name.toLowerCase().includes(q) ||
        s.last_name.toLowerCase().includes(q) ||
        s.focus_area.toLowerCase().includes(q)
    )
  }, [students, searchQuery])

  // Select a student
  const handleSelectStudent = async (studentId: string) => {
    setSelectedStudentId(studentId)
    startTransition(async () => {
      try {
        const [planRes, recordsRes] = await Promise.all([
          fetch(`/api/montessori/plans?studentId=${studentId}`),
          fetch(`/api/montessori/records?studentId=${studentId}`),
        ])
        if (planRes.ok) {
          const planData = await planRes.json()
          setPlan(planData.plan)
          setPlanNotesDraft(planData.plan?.notes || '')
        }
        if (recordsRes.ok) {
          const recordsData = await recordsRes.json()
          setRecords(recordsData.records || [])
        }
      } catch (err) {
        console.error('Error fetching student data:', err)
      }
    })
  }

  // Save Plan Focus Area & Notes
  const handleSavePlan = async (focusArea?: MontessoriArea, notes?: string) => {
    if (!selectedStudentId) return
    setIsSavingPlan(true)
    try {
      const areaToSave = focusArea || plan?.focus_area || 'practical_life'
      const notesToSave = notes !== undefined ? notes : planNotesDraft
      const res = await fetch('/api/montessori/plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: selectedStudentId,
          focusArea: areaToSave,
          notes: notesToSave,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        setPlan(data.plan)
        setStudents((prev) =>
          prev.map((s) =>
            s.student_id === selectedStudentId
              ? { ...s, focus_area: data.plan.focus_area, notes: data.plan.notes }
              : s
          )
        )
      }
    } catch (err) {
      console.error('Failed to save plan:', err)
    } finally {
      setIsSavingPlan(false)
    }
  }

  // Populate Default AMI Album activities
  const handleLoadAlbum = async (targetArea?: MontessoriArea | 'all') => {
    if (!selectedStudentId) return
    const isAll = targetArea === 'all'
    startTransition(async () => {
      try {
        const res = await fetch('/api/montessori/records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'populate_album',
            studentId: selectedStudentId,
            area: isAll ? 'all' : (targetArea || activeArea),
          }),
        })
        if (res.ok) {
          const data = await res.json()
          setRecords(data.records || [])
          setNoticeMessage(
            isAll
              ? `Loaded 103 AMI sequenced lessons across all 5 albums`
              : `Loaded ${data.added ?? 0} AMI sequenced lessons for ${activeAreaMeta.label}`
          )
          // Update student count in list
          setStudents((prev) =>
            prev.map((s) =>
              s.student_id === selectedStudentId
                ? { ...s, total_lessons: (data.records || []).length }
                : s
            )
          )
        }
      } catch (err) {
        console.error('Failed to populate album:', err)
      }
    })
  }

  // Update status stepper
  const handleUpdateStatus = async (record: MontessoriLessonRecord, newStatus: MontessoriStatus) => {
    if (record.status === newStatus) return
    startTransition(async () => {
      try {
        const res = await fetch('/api/montessori/records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: record.id,
            studentId: record.student_id,
            area: record.area,
            subArea: record.sub_area,
            activityName: record.activity_name,
            status: newStatus,
          }),
        })
        if (res.ok) {
          const data = await res.json()
          setRecords((prev) =>
            prev.map((r) => (r.id === record.id ? data.record : r))
          )
        }
      } catch (err) {
        console.error('Failed to update status:', err)
      }
    })
  }

  // Update repetition count
  const handleUpdateRepetition = async (record: MontessoriLessonRecord, delta: number) => {
    const newCount = Math.max(0, (record.repetition_count || 0) + delta)
    try {
      const res = await fetch('/api/montessori/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: record.id,
          studentId: record.student_id,
          area: record.area,
          subArea: record.sub_area,
          activityName: record.activity_name,
          status: record.status,
          repetitionCount: newCount,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        setRecords((prev) =>
          prev.map((r) => (r.id === record.id ? data.record : r))
        )
      }
    } catch (err) {
      console.error('Failed to update repetitions:', err)
    }
  }

  // Update engagement level
  const handleUpdateEngagement = async (
    record: MontessoriLessonRecord,
    engagement: MontessoriEngagement
  ) => {
    try {
      const res = await fetch('/api/montessori/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: record.id,
          studentId: record.student_id,
          area: record.area,
          subArea: record.sub_area,
          activityName: record.activity_name,
          status: record.status,
          engagementLevel: engagement,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        setRecords((prev) =>
          prev.map((r) => (r.id === record.id ? data.record : r))
        )
      }
    } catch (err) {
      console.error('Failed to update engagement:', err)
    }
  }

  // Save observation note, repetitions, status & interest from drawer
  const handleSaveObservationNote = async () => {
    if (!drawerRecord) return
    try {
      const res = await fetch('/api/montessori/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: drawerRecord.id,
          studentId: drawerRecord.student_id,
          area: drawerRecord.area,
          subArea: drawerRecord.sub_area,
          activityName: drawerRecord.activity_name,
          status: notesStatusDraft,
          repetitionCount: notesRepetitionDraft,
          engagementLevel: notesInterestDraft,
          observationNotes: observationDraft,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        setRecords((prev) =>
          prev.map((r) => (r.id === drawerRecord.id ? data.record : r))
        )
        setNoticeMessage(`Saved observation notes for ${drawerRecord.activity_name}`)
        setDrawerRecord(null)
      }
    } catch (err) {
      console.error('Failed to save observation notes:', err)
    }
  }

  // Add custom activity
  const handleAddCustomActivity = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedStudentId || !newActivityName.trim()) return
    try {
      const res = await fetch('/api/montessori/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: selectedStudentId,
          area: activeArea,
          subArea: newActivitySubArea.trim(),
          activityName: newActivityName.trim(),
          status: newActivityStatus,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        setRecords((prev) => [...prev, data.record])
        setIsAddModalOpen(false)
        setNewActivityName('')
        setNewActivitySubArea('')
      }
    } catch (err) {
      console.error('Failed to add custom activity:', err)
    }
  }

  // Delete record
  const handleDeleteRecord = async (recordId: string) => {
    if (!confirm('Remove this lesson from the child’s plan?')) return
    try {
      const res = await fetch(`/api/montessori/records?id=${recordId}`, {
        method: 'DELETE',
      })
      if (res.ok) {
        setRecords((prev) => prev.filter((r) => r.id !== recordId))
      }
    } catch (err) {
      console.error('Failed to delete record:', err)
    }
  }

  // Open detail drawer and load cohort peers simultaneously
  const handleOpenDrawer = async (record: MontessoriLessonRecord) => {
    setDrawerRecord(record)
    setObservationDraft(record.observation_notes || '')
    setNotesRepetitionDraft(record.repetition_count || 0)
    const interestLevel: MontessoriInterestLevel =
      record.engagement_level === 'deep'
        ? 'high_interest'
        : record.engagement_level === 'moderate'
        ? 'engaged'
        : 'neutral'
    setNotesInterestDraft(interestLevel)
    setNotesStatusDraft(record.status)
    setSelectedGroupPeerIds([])
    setCohortPeers([])
    setLoadingCohort(true)
    try {
      const res = await fetch(
        `/api/montessori/cohort?studentId=${record.student_id}&activityName=${encodeURIComponent(
          record.activity_name
        )}`
      )
      if (res.ok) {
        const data = await res.json()
        setCohortPeers(data.peers || [])
      }
    } catch (err) {
      console.error('Failed to load cohort peers:', err)
    } finally {
      setLoadingCohort(false)
    }
  }

  // Batch-plan or batch-present to selected group
  const handleBatchGroupPresentation = async (newStatus: 'presented' | 'planned') => {
    if (!drawerRecord || !selectedStudentId) return
    setIsBatchGroupSaving(true)
    const allStudentIds = [selectedStudentId, ...selectedGroupPeerIds]
    try {
      const res = await fetch('/api/montessori/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'batch_group',
          studentIds: allStudentIds,
          area: drawerRecord.area,
          subArea: drawerRecord.sub_area,
          activityName: drawerRecord.activity_name,
          status: newStatus,
        }),
      })
      if (res.ok) {
        setRecords((prev) =>
          prev.map((r) =>
            r.id === drawerRecord.id ||
            (r.area === drawerRecord.area && r.activity_name === drawerRecord.activity_name)
              ? { ...r, status: newStatus }
              : r
          )
        )
        setDrawerRecord((prev) => prev ? { ...prev, status: newStatus } : null)
        setNotesStatusDraft(newStatus)
        setNoticeMessage(
          newStatus === 'presented'
            ? `Presented "${drawerRecord.activity_name}" to group of ${allStudentIds.length} children`
            : `Planned "${drawerRecord.activity_name}" for group of ${allStudentIds.length} children`
        )
      }
    } catch (err) {
      console.error('Failed to execute batch group update:', err)
    } finally {
      setIsBatchGroupSaving(false)
    }
  }

  // Filter records by active area
  const areaRecords = useMemo(() => {
    return records.filter((r) => r.area === activeArea)
  }, [records, activeArea])

  // Group records by sub_area
  const recordsBySubArea = useMemo(() => {
    const map = new Map<string, MontessoriLessonRecord[]>()
    for (const r of areaRecords) {
      const sub = r.sub_area || 'General Lessons'
      if (!map.has(sub)) map.set(sub, [])
      map.get(sub)!.push(r)
    }
    return Array.from(map.entries())
  }, [areaRecords])

  const progress = useMemo(() => {
    return computeStudentProgress(records)
  }, [records])

  const albumProgressBreakdown = useMemo(() => {
    return MONTESSORI_AREAS.map((area) => {
      const areaItems = records.filter((r) => r.area === area.key)
      const mastered = areaItems.filter((r) => r.status === 'mastered').length
      const practicing = areaItems.filter((r) => r.status === 'practicing').length
      const presented = areaItems.filter((r) => r.status === 'presented').length
      const planned = areaItems.filter((r) => r.status === 'planned').length
      const total = areaItems.length
      const pct = total > 0 ? Math.round((mastered / total) * 100) : 0
      return {
        ...area,
        total,
        mastered,
        practicing,
        presented,
        planned,
        pct,
      }
    })
  }, [records])

  const observationHighlights = useMemo(() => {
    return records
      .filter(
        (r) =>
          (r.observation_notes && r.observation_notes.trim().length > 0) ||
          (r.repetition_count && r.repetition_count >= 2)
      )
      .slice(0, 10)
  }, [records])

  const activeAreaMeta = useMemo(() => {
    return MONTESSORI_AREAS.find((a) => a.key === activeArea)!
  }, [activeArea])

  return (
    <div className={embedded ? 'pb-12' : 'min-h-screen bg-slate-50/50 pb-20'}>
      {/* Standalone Header (hidden when embedded in Curriculum tab) */}
      {!embedded && (
        <div className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Montessori Albums
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Individualized learning plans and AMI catalog progression.
            </p>
          </div>
        </div>
      )}

      <div className={embedded ? 'space-y-6 pt-1' : 'mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6'}>
        {/* Minimal Feedback Banner */}
        {noticeMessage && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 shadow-sm">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 flex-shrink-0" />
              <span>{noticeMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setNoticeMessage(null)}
              className="rounded p-1 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Child Selector Strip & Action Toolbar */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Children ({students.length})
              </span>
              <div className="relative w-48 sm:w-64">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search child by name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 py-1.5 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>

            {selectedStudent && (
              <div className="flex flex-wrap items-center gap-2">
                {/* Catalog Seeding Dropdown */}
                <div className="relative" ref={catalogRef}>
                  <button
                    type="button"
                    onClick={() => setIsCatalogMenuOpen((prev) => !prev)}
                    disabled={isPending}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 transition-colors disabled:opacity-50"
                    aria-expanded={isCatalogMenuOpen}
                    aria-haspopup="true"
                    title="Load standard AMI curriculum activities"
                  >
                    {isPending ? (
                      <Loader2 className="h-4 w-4 text-slate-500 animate-spin" />
                    ) : (
                      <BookOpen className="h-4 w-4 text-slate-500" />
                    )}
                    <span>Catalog</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
                        isCatalogMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isCatalogMenuOpen && (
                    <div
                      className="absolute right-0 top-full mt-1.5 z-30 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg ring-1 ring-black/5"
                      role="menu"
                    >
                      <div className="px-2.5 py-1 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                        Load Standard Works
                      </div>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsCatalogMenuOpen(false)
                          handleLoadAlbum('all')
                        }}
                        disabled={isPending}
                        className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors disabled:opacity-50"
                      >
                        <BookOpen className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                        <div>
                          <div className="font-medium text-slate-900">Full AMI Catalog (103 Works)</div>
                          <div className="text-xs text-slate-500">All 5 albums sequenced</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsCatalogMenuOpen(false)
                          handleLoadAlbum(activeArea)
                        }}
                        disabled={isPending}
                        className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors disabled:opacity-50"
                      >
                        <Layers className="h-4 w-4 text-slate-500 mt-0.5 shrink-0" />
                        <div>
                          <div className="font-medium text-slate-900">{activeAreaMeta.label} Album Only</div>
                          <div className="text-xs text-slate-500">Populate {activeAreaMeta.label.toLowerCase()} works</div>
                        </div>
                      </button>
                    </div>
                  )}
                </div>

                {/* Print Conference Plan */}
                <button
                  type="button"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 transition-colors"
                >
                  <Printer className="h-4 w-4 text-slate-500" />
                  <span>Print Plan</span>
                </button>

                {/* Add Custom Activity */}
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-slate-800 transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Activity</span>
                </button>
              </div>
            )}
          </div>

          <div className="mt-4 flex gap-2.5 overflow-x-auto pb-2 scrollbar-thin">
            {filteredStudents.map((child) => {
              const isSelected = child.student_id === selectedStudentId
              const age = calculateAge(child.birth_date)
              return (
                <button
                  key={child.student_id}
                  type="button"
                  onClick={() => handleSelectStudent(child.student_id)}
                  className={`flex shrink-0 items-center gap-3 rounded-xl border p-3 text-left transition-all ${
                    isSelected
                      ? 'border-emerald-600 bg-emerald-50/40 shadow-sm ring-1 ring-emerald-600'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-bold text-sm ${
                      isSelected
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {child.first_name[0]}
                    {child.last_name[0]}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-900 text-sm truncate">
                        {child.first_name} {child.last_name}
                      </span>
                      {age && (
                        <span className="text-xs text-slate-500">({age})</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="capitalize text-emerald-800 font-medium">
                        {child.focus_area.replace('_', ' ')}
                      </span>
                      <span>•</span>
                      <span>{child.mastered_count} mastered</span>
                    </div>
                  </div>
                </button>
              )
            })}
            {filteredStudents.length === 0 && (
              <div className="p-4 text-sm text-slate-500">No children match your search.</div>
            )}
          </div>
        </div>

        {selectedStudent ? (
          <div className="space-y-6">
            {/* Child Plan Banner & Progress */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                {/* Child Profile & Focus Area */}
                <div className="lg:col-span-1">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white text-lg font-bold">
                      {selectedStudent.first_name[0]}
                      {selectedStudent.last_name[0]}
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        {selectedStudent.first_name} {selectedStudent.last_name}
                      </h2>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        {selectedStudent.birth_date && (
                          <span>DOB: {new Date(selectedStudent.birth_date).toLocaleDateString()}</span>
                        )}
                        <span>•</span>
                        <span>Age: {calculateAge(selectedStudent.birth_date)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Current Focus Area
                    </label>
                    <select
                      value={plan?.focus_area || 'practical_life'}
                      onChange={(e) => handleSavePlan(e.target.value as MontessoriArea)}
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    >
                      {MONTESSORI_AREAS.map((a) => (
                        <option key={a.key} value={a.key}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Mastery Progress Bar & Stats */}
                <div className="lg:col-span-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Album Progression</h3>
                      <p className="text-xs text-slate-500">
                        {progress.mastered} of {progress.total} lessons mastered across all albums
                      </p>
                    </div>
                    <span className="text-2xl font-extrabold text-emerald-800">
                      {progress.percentage}%
                    </span>
                  </div>

                  {/* Multi-segment Progress Bar */}
                  <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100 flex">
                    <div
                      style={{ width: `${progress.total > 0 ? (progress.mastered / progress.total) * 100 : 0}%` }}
                      className="bg-emerald-500 transition-all"
                      title={`Mastered: ${progress.mastered}`}
                    />
                    <div
                      style={{ width: `${progress.total > 0 ? (progress.practicing / progress.total) * 100 : 0}%` }}
                      className="bg-sky-500 transition-all"
                      title={`Practicing: ${progress.practicing}`}
                    />
                    <div
                      style={{ width: `${progress.total > 0 ? (progress.presented / progress.total) * 100 : 0}%` }}
                      className="bg-amber-400 transition-all"
                      title={`Presented: ${progress.presented}`}
                    />
                    <div
                      style={{ width: `${progress.total > 0 ? (progress.planned / progress.total) * 100 : 0}%` }}
                      className="bg-slate-300 transition-all"
                      title={`Planned: ${progress.planned}`}
                    />
                  </div>

                  {/* Legend / Counter pills */}
                  <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-medium">
                    <div className="flex items-center gap-1.5 text-emerald-800">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                      <span>{progress.mastered} Mastered</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-sky-800">
                      <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                      <span>{progress.practicing} Practicing</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-amber-800">
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                      <span>{progress.presented} Presented</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-600">
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                      <span>{progress.planned} Planned</span>
                    </div>
                  </div>

                  {/* Guide Observation & Conference Note */}
                  <div className="mt-4 pt-4 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Guide Observations & Conference Notes
                      </label>
                      <button
                        type="button"
                        onClick={() => handleSavePlan(undefined, planNotesDraft)}
                        disabled={isSavingPlan}
                        className="text-xs font-medium text-emerald-700 hover:text-emerald-800"
                      >
                        {isSavingPlan ? 'Saving...' : 'Save Notes'}
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={planNotesDraft}
                      onChange={(e) => setPlanNotesDraft(e.target.value)}
                      placeholder="Individualized observations, sensitive periods noticed, normalization progress..."
                      className="mt-1 w-full rounded-lg border border-slate-200 p-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 5 Area Navigation Tabs */}
            <div className="flex gap-2 overflow-x-auto border-b border-slate-200 pb-2">
              {MONTESSORI_AREAS.map((area) => {
                const isActive = activeArea === area.key
                const count = records.filter((r) => r.area === area.key).length
                const areaMastered = records.filter((r) => r.area === area.key && r.status === 'mastered').length

                return (
                  <button
                    key={area.key}
                    type="button"
                    onClick={() => setActiveArea(area.key)}
                    className={`flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all shrink-0 ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span>{area.label}</span>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                        isActive ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {areaMastered}/{count}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Active Area Info & Sub-Area Records */}
            <div className="space-y-6">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl bg-white p-4 border border-slate-200">
                <div>
                  <h3 className="font-bold text-slate-900">{activeAreaMeta.label} Album</h3>
                  <p className="text-xs text-slate-500">{activeAreaMeta.description}</p>
                </div>
                {areaRecords.length === 0 && (
                  <button
                    type="button"
                    onClick={() => handleLoadAlbum(activeArea)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Load AMI Standard {activeAreaMeta.label} Lessons
                  </button>
                )}
              </div>

              {recordsBySubArea.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                  <Layers className="mx-auto h-10 w-10 text-slate-400" />
                  <h4 className="mt-3 text-base font-bold text-slate-900">
                    No lessons recorded in {activeAreaMeta.label} yet
                  </h4>
                  <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
                    Start this child’s album by populating the standard AMI lessons or adding a custom classroom activity.
                  </p>
                  <div className="mt-6 flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleLoadAlbum('all')}
                      disabled={isPending}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 shadow-sm disabled:opacity-50"
                    >
                      <BookOpen className="h-4 w-4" />
                      Load Full AMI Catalog (103 Works)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadAlbum(activeArea)}
                      disabled={isPending}
                      className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-100 shadow-sm disabled:opacity-50"
                    >
                      Load {activeAreaMeta.label} Only
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsAddModalOpen(true)}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Plus className="h-4 w-4" />
                      Add Custom Activity
                    </button>
                  </div>
                </div>
              ) : (
                recordsBySubArea.map(([subArea, items]) => (
                  <div key={subArea} className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
                    <div className="bg-slate-50/80 px-5 py-3 border-b border-slate-200 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-emerald-600" />
                        <h4 className="font-bold text-slate-800 text-sm">{subArea}</h4>
                      </div>
                      <span className="text-xs text-slate-500 font-medium">
                        {items.filter((i) => i.status === 'mastered').length} of {items.length} mastered
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {items.map((item) => (
                        <div
                          key={item.id}
                          className="px-4 py-3 flex items-center gap-3 hover:bg-slate-50/60 transition-colors cursor-pointer group"
                          onClick={() => handleOpenDrawer(item)}
                        >
                          {/* Name + inline hints */}
                          <div className="flex-1 min-w-0 flex items-center gap-2">
                            <span className="text-sm font-medium text-slate-900 truncate">
                              {item.activity_name}
                            </span>
                            {(item.repetition_count ?? 0) > 0 && (
                              <span className="text-xs font-medium text-slate-400 shrink-0">
                                {item.repetition_count}×
                              </span>
                            )}
                            {item.observation_notes && (
                              <FileText className="h-3 w-3 text-slate-400 shrink-0" />
                            )}
                          </div>

                          {/* Compact status dropdown + icon actions */}
                          <div
                            className="flex items-center gap-1 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <select
                              value={item.status}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => {
                                e.stopPropagation()
                                handleUpdateStatus(item, e.target.value as MontessoriStatus)
                              }}
                              className={`text-xs font-medium rounded-lg border px-2 py-1 cursor-pointer focus:outline-none focus:ring-1 focus:ring-offset-0 shrink-0 transition-colors ${STATUS_SELECT_STYLES[item.status]}`}
                            >
                              <option value="planned">Planned</option>
                              <option value="presented">Presented</option>
                              <option value="practicing">Practicing</option>
                              <option value="mastered">Mastered</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => handleOpenDrawer(item)}
                              className="rounded p-1.5 text-slate-400 hover:text-sky-600 hover:bg-sky-50 transition-colors"
                              title="Spontaneous Group"
                            >
                              <Users className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenDrawer(item)}
                              className="rounded p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors"
                              title="Details & Notes"
                            >
                              <FileText className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRecord(item.id)}
                              className="rounded p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
            <BookOpen className="mx-auto h-12 w-12 text-slate-400" />
            <h3 className="mt-3 text-lg font-bold text-slate-900">Select a child</h3>
            <p className="mt-1 text-sm text-slate-500">
              Select an enrolled student above to manage their AMI Montessori curriculum and progress.
            </p>
          </div>
        )}
      </div>

      {/* Slide-Over Detail Drawer */}
      {drawerRecord && (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setDrawerRecord(null)}
          />
          <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-96 md:w-[420px] bg-white shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden">
            {/* Header */}
            <div className="flex items-start justify-between px-5 py-4 border-b border-slate-100">
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-slate-900 text-base leading-tight truncate">
                  {drawerRecord.activity_name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {activeAreaMeta.label}
                  {drawerRecord.sub_area ? ` / ${drawerRecord.sub_area}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerRecord(null)}
                className="ml-3 shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable body */}
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">

              {/* § 1 — Lesson Stage */}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Lesson Stage
                </p>
                <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
                  {(['planned', 'presented', 'practicing', 'mastered'] as MontessoriStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setNotesStatusDraft(st)}
                      className={`rounded-lg py-2 text-xs font-medium capitalize transition-all ${
                        notesStatusDraft === st
                          ? 'bg-white shadow text-slate-900 font-semibold'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                {drawerRecord.presented_at && (
                  <p className="mt-1.5 text-xs text-slate-400">
                    Presented: {new Date(drawerRecord.presented_at).toLocaleDateString()}
                  </p>
                )}
                {drawerRecord.mastered_at && (
                  <p className="mt-0.5 text-xs text-emerald-700 font-medium">
                    Mastered: {new Date(drawerRecord.mastered_at).toLocaleDateString()}
                  </p>
                )}
              </div>

              {/* § 2 — Repetition Counter */}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Repetitions
                </p>
                <div className="flex items-center gap-4">
                  <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setNotesRepetitionDraft((prev) => Math.max(0, prev - 1))}
                      className="h-10 w-10 flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 text-lg font-bold transition-colors"
                    >
                      −
                    </button>
                    <span className="w-12 text-center text-lg font-bold text-slate-900 select-none">
                      {notesRepetitionDraft}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotesRepetitionDraft((prev) => prev + 1)}
                      className="h-10 w-10 flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 text-lg font-bold transition-colors"
                    >
                      +
                    </button>
                  </div>
                  <span className="text-xs text-slate-400">
                    {notesRepetitionDraft === 1 ? '1 repetition' : `${notesRepetitionDraft} repetitions`}
                  </span>
                </div>
              </div>

              {/* § 3 — Spontaneous Group */}
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <Users className="h-4 w-4 text-sky-500" />
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Spontaneous Group Presentation
                  </p>
                </div>

                {loadingCohort ? (
                  <p className="rounded-xl border border-slate-100 bg-slate-50 py-4 text-center text-xs text-slate-500">
                    Checking classroom peers…
                  </p>
                ) : cohortPeers.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 py-4 px-3 text-center text-xs text-slate-500">
                    No peers have this lesson recorded yet — present 1-on-1!
                  </p>
                ) : (
                  <>
                    <div className="rounded-xl border border-slate-200 overflow-hidden mb-3 max-h-44 overflow-y-auto">
                      {cohortPeers.map((peer) => {
                        const isSelected = selectedGroupPeerIds.includes(peer.student_id)
                        const stConfig = MONTESSORI_STATUS_CONFIG[peer.status]
                        return (
                          <label
                            key={peer.student_id}
                            className={`flex items-center gap-3 p-3 cursor-pointer transition-colors border-b border-slate-100 last:border-0 ${
                              isSelected ? 'bg-sky-50' : 'bg-white hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedGroupPeerIds((prev) => [...prev, peer.student_id])
                                } else {
                                  setSelectedGroupPeerIds((prev) =>
                                    prev.filter((id) => id !== peer.student_id)
                                  )
                                }
                              }}
                              className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 h-4 w-4"
                            />
                            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700 shrink-0">
                              {peer.first_name[0]}{peer.last_name[0]}
                            </div>
                            <span className="flex-1 min-w-0 text-sm font-medium text-slate-900 truncate">
                              {peer.first_name} {peer.last_name}
                            </span>
                            <span className="text-xs text-slate-400 shrink-0">{peer.repetition_count}×</span>
                            <span className={`text-xs rounded-full px-2 py-0.5 font-medium border shrink-0 ${stConfig.colorClass}`}>
                              {stConfig.label}
                            </span>
                          </label>
                        )
                      })}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isBatchGroupSaving || selectedGroupPeerIds.length === 0}
                        onClick={() => handleBatchGroupPresentation('planned')}
                        className="flex-1 rounded-lg border border-slate-300 bg-white py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
                      >
                        Queue for Group
                      </button>
                      <button
                        type="button"
                        disabled={isBatchGroupSaving || selectedGroupPeerIds.length === 0}
                        onClick={() => handleBatchGroupPresentation('presented')}
                        className="flex-1 rounded-lg bg-sky-600 py-2 text-xs font-medium text-white hover:bg-sky-700 disabled:opacity-50 shadow-sm transition-colors"
                      >
                        Present Now ({1 + selectedGroupPeerIds.length})
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* § 4 — Observation Notes */}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Follow-the-Child Notes
                </p>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 mb-3">
                  {MONTESSORI_INTEREST_LEVELS.map((interest) => (
                    <button
                      key={interest.key}
                      type="button"
                      onClick={() => setNotesInterestDraft(interest.key)}
                      className={`rounded-lg py-2 text-xs font-medium text-center transition-all ${
                        notesInterestDraft === interest.key
                          ? 'bg-white shadow text-slate-900 font-semibold'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      {interest.label}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  value={observationDraft}
                  onChange={(e) => setObservationDraft(e.target.value)}
                  placeholder="e.g., Deep focus on pouring water; repeated 4 times."
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 resize-none"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-4 border-t border-slate-100 flex gap-2">
              <button
                type="button"
                onClick={() => setDrawerRecord(null)}
                className="flex-1 rounded-lg border border-slate-200 bg-white py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleSaveObservationNote}
                className="flex-1 rounded-lg bg-emerald-600 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 shadow-sm transition-colors"
              >
                Save Changes
              </button>
            </div>
          </div>
        </>
      )}

      {/* Add Custom Activity Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleAddCustomActivity}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900">Add Custom Activity</h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Area
                </label>
                <div className="rounded-lg bg-slate-50 p-2 text-sm font-semibold text-slate-800 border border-slate-200">
                  {activeAreaMeta.label}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Sub-Area (optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Care of Self, Visual Dimensions..."
                  value={newActivitySubArea}
                  onChange={(e) => setNewActivitySubArea(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 p-2.5 text-sm text-slate-800 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Activity Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Buttoning Frame, Binomial Cube..."
                  value={newActivityName}
                  onChange={(e) => setNewActivityName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 p-2.5 text-sm text-slate-800 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Initial Status
                </label>
                <select
                  value={newActivityStatus}
                  onChange={(e) => setNewActivityStatus(e.target.value as MontessoriStatus)}
                  className="w-full rounded-lg border border-slate-200 p-2.5 text-sm text-slate-800 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="planned">Planned</option>
                  <option value="presented">Presented</option>
                  <option value="practicing">Practicing</option>
                  <option value="mastered">Mastered</option>
                </select>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
              >
                Add Activity
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Export / Printable Summary Modal */}
      {isPrintModalOpen && selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm print:p-0 print:bg-white print:static print:inset-auto">
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-8 shadow-2xl border border-slate-200 print:border-none print:shadow-none print:max-h-full print:p-0 print:w-full">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 print:hidden">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Conference Summary & Learning Plan
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 shadow-sm"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print 8.5x11 Plan
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrintModalOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Printable Content */}
            <div className="mt-4 space-y-6 print:mt-0 print:space-y-4 text-slate-800">
              <div className="flex justify-between items-start border-b border-slate-200 pb-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    Sage Montessori Microschool
                  </span>
                  <h2 className="text-2xl font-bold text-slate-900 mt-0.5">
                    Individualized Learning Plan & Conference Summary
                  </h2>
                  <p className="text-sm text-slate-600 mt-1">
                    Student: <strong>{selectedStudent.first_name} {selectedStudent.last_name}</strong>
                    {selectedStudent.birth_date && ` · Age: ${calculateAge(selectedStudent.birth_date)}`}
                  </p>
                </div>
                <div className="text-right">
                  <span className="inline-block rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 border border-emerald-200">
                    Focus: {plan?.focus_area.replace('_', ' ').toUpperCase()}
                  </span>
                  <p className="text-xs text-slate-400 mt-1">
                    Date: {new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}
                  </p>
                </div>
              </div>

              {/* Overall Progress & 5-Album AMI Breakdown */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Overall Album Mastery ({progress.percentage}% Complete · {progress.mastered} of {records.length} works)
                </h4>
                <div className="grid grid-cols-4 gap-3 text-center mb-3">
                  <div className="rounded-xl bg-emerald-50 p-2.5 border border-emerald-200">
                    <span className="text-lg font-bold text-emerald-800">{progress.mastered}</span>
                    <p className="text-[11px] text-emerald-700">Mastered</p>
                  </div>
                  <div className="rounded-xl bg-sky-50 p-2.5 border border-sky-200">
                    <span className="text-lg font-bold text-sky-800">{progress.practicing}</span>
                    <p className="text-[11px] text-sky-700">Practicing</p>
                  </div>
                  <div className="rounded-xl bg-amber-50 p-2.5 border border-amber-200">
                    <span className="text-lg font-bold text-amber-800">{progress.presented}</span>
                    <p className="text-[11px] text-amber-700">Presented</p>
                  </div>
                  <div className="rounded-xl bg-slate-100 p-2.5 border border-slate-200">
                    <span className="text-lg font-bold text-slate-700">{progress.planned}</span>
                    <p className="text-[11px] text-slate-600">Planned</p>
                  </div>
                </div>

                {/* 5-Album Progress Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                  {albumProgressBreakdown.map((ab) => (
                    <div key={ab.key} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                      <div className="font-semibold text-slate-800 truncate text-[11px] mb-1">{ab.label}</div>
                      <div className="flex items-baseline justify-between text-[11px] text-slate-600">
                        <span>{ab.mastered}/{ab.total}</span>
                        <span className="font-bold text-emerald-800">{ab.pct}%</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${ab.pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Guide Conference Notes */}
              {plan?.notes && (
                <div className="rounded-xl bg-slate-50 p-4 border border-slate-200">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Guide Observations & Conference Notes
                  </h4>
                  <p className="text-sm text-slate-800 whitespace-pre-wrap">{plan.notes}</p>
                </div>
              )}

              {/* Observation Highlights */}
              {observationHighlights.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Follow-the-Child Observation Highlights & Repetitions
                  </h4>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden bg-white text-xs">
                    {observationHighlights.map((obs) => {
                      const stConfig = MONTESSORI_STATUS_CONFIG[obs.status]
                      return (
                        <div key={obs.id} className="p-3 flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-slate-900">{obs.activity_name}</span>
                              <span className="text-[10px] text-slate-500">
                                ({obs.sub_area || obs.area.replace('_', ' ')})
                              </span>
                              <span className={`rounded px-1.5 py-0.2 text-[10px] font-semibold border ${stConfig.colorClass}`}>
                                {obs.status}
                              </span>
                            </div>
                            {obs.observation_notes && (
                              <p className="mt-1 text-slate-600 italic">"{obs.observation_notes}"</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0 text-[11px] text-slate-500">
                            {obs.repetition_count ? (
                              <span className="rounded bg-slate-100 px-2 py-0.5 font-bold text-slate-700">
                                {obs.repetition_count} reps
                              </span>
                            ) : null}
                            {obs.engagement_level && (
                              <span className="capitalize font-medium text-emerald-800">
                                {obs.engagement_level}
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Lessons by Area */}
              <div className="space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Comprehensive Album Records
                </h4>
                {MONTESSORI_AREAS.map((area) => {
                  const areaItems = records.filter((r) => r.area === area.key)
                  if (areaItems.length === 0) return null

                  return (
                    <div key={area.key} className="rounded-xl border border-slate-200 p-4 break-inside-avoid">
                      <div className="flex items-center justify-between mb-2">
                        <h5 className="font-bold text-slate-900 text-sm">{area.label}</h5>
                        <span className="text-xs text-slate-500">
                          {areaItems.filter((i) => i.status === 'mastered').length} of {areaItems.length} Mastered
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {areaItems.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100"
                          >
                            <span className="font-medium text-slate-800 truncate mr-2">{item.activity_name}</span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold border shrink-0 ${
                                MONTESSORI_STATUS_CONFIG[item.status].colorClass
                              }`}
                            >
                              {item.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
