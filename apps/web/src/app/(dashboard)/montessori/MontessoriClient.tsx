'use client'

import React, { useState, useTransition, useMemo } from 'react'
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
  MONTESSORI_ENGAGEMENT_LEVELS,
  MONTESSORI_INTEREST_LEVELS,
  computeStudentProgress,
} from '@/lib/montessori'
import {
  Search,
  Users,
  Sparkles,
  Plus,
  BookOpen,
  CheckCircle2,
  Clock,
  Printer,
  ChevronRight,
  FileText,
  Trash2,
  X,
  AlertCircle,
  Calendar,
  Layers,
  ArrowRight,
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

  // Observation notes modal
  const [notesModalRecord, setNotesModalRecord] = useState<MontessoriLessonRecord | null>(null)
  const [observationDraft, setObservationDraft] = useState('')
  const [notesRepetitionDraft, setNotesRepetitionDraft] = useState<number>(0)
  const [notesInterestDraft, setNotesInterestDraft] = useState<MontessoriInterestLevel>('engaged')
  const [notesStatusDraft, setNotesStatusDraft] = useState<MontessoriStatus>('planned')

  // Spontaneous Cohort Peer matching modal
  const [cohortModalRecord, setCohortModalRecord] = useState<MontessoriLessonRecord | null>(null)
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

  // Save observation note, repetitions, status & interest
  const handleSaveObservationNote = async () => {
    if (!notesModalRecord) return
    try {
      const res = await fetch('/api/montessori/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: notesModalRecord.id,
          studentId: notesModalRecord.student_id,
          area: notesModalRecord.area,
          subArea: notesModalRecord.sub_area,
          activityName: notesModalRecord.activity_name,
          status: notesStatusDraft,
          repetitionCount: notesRepetitionDraft,
          engagementLevel: notesInterestDraft,
          observationNotes: observationDraft,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        setRecords((prev) =>
          prev.map((r) => (r.id === notesModalRecord.id ? data.record : r))
        )
        setNoticeMessage(`Saved observation notes for ${notesModalRecord.activity_name}`)
        setNotesModalRecord(null)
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

  // Open Spontaneous Group matching modal
  const handleOpenCohortModal = async (record: MontessoriLessonRecord) => {
    setCohortModalRecord(record)
    setSelectedGroupPeerIds([])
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
    if (!cohortModalRecord || !selectedStudentId) return
    setIsBatchGroupSaving(true)
    const allStudentIds = [selectedStudentId, ...selectedGroupPeerIds]
    try {
      const res = await fetch('/api/montessori/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'batch_group',
          studentIds: allStudentIds,
          area: cohortModalRecord.area,
          subArea: cohortModalRecord.sub_area,
          activityName: cohortModalRecord.activity_name,
          status: newStatus,
        }),
      })
      if (res.ok) {
        // Update current child's record in local state
        setRecords((prev) =>
          prev.map((r) =>
            r.id === cohortModalRecord.id ||
            (r.area === cohortModalRecord.area && r.activity_name === cohortModalRecord.activity_name)
              ? { ...r, status: newStatus }
              : r
          )
        )
        setNoticeMessage(
          newStatus === 'presented'
            ? `Presented "${cohortModalRecord.activity_name}" to group of ${allStudentIds.length} children`
            : `Planned "${cohortModalRecord.activity_name}" for group of ${allStudentIds.length} children`
        )
        setCohortModalRecord(null)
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
      {/* Top Banner */}
      <div className={embedded ? 'rounded-2xl border border-slate-200 bg-white' : 'border-b border-slate-200 bg-white'}>
        <div className={embedded ? 'p-4 sm:p-6' : 'mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8'}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm shadow-emerald-200">
                <BookOpen className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                    Montessori Curriculum
                  </h1>
                  <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 border border-emerald-200">
                    AMI Standards
                  </span>
                </div>
                <p className="text-sm text-slate-500">
                  Child-wise individualized learning plans, 5 Montessori albums, and observation tracking.
                </p>
              </div>
            </div>

            {selectedStudent && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 transition-colors"
                >
                  <Printer className="h-4 w-4 text-slate-500" />
                  Print Conference Plan
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadAlbum('all')}
                  disabled={isPending}
                  className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition-colors disabled:opacity-50"
                  title="Populate the full 5-album AMI catalog (103 works)"
                >
                  <Sparkles className="h-4 w-4" />
                  Load Full AMI Catalog (103 Works)
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadAlbum(activeArea)}
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50 transition-colors disabled:opacity-50"
                  title={`Populate standard works for ${activeAreaMeta.label} only`}
                >
                  {activeAreaMeta.label} Only
                </button>
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-slate-800 transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  Add Custom Activity
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Minimal Feedback Banner */}
        {noticeMessage && (
          <div className="mb-6 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 shadow-sm">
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
        {/* Child Selector Strip */}
        <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Children ({students.length})
              </span>
            </div>
            <div className="relative w-full md:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search child by name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-4 text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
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
                    <Sparkles className="h-3.5 w-3.5" />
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
                      <Sparkles className="h-4 w-4" />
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
                      {items.map((item) => {
                        const statusConfig = MONTESSORI_STATUS_CONFIG[item.status]
                        return (
                          <div
                            key={item.id}
                            className="p-4 sm:p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between hover:bg-slate-50/50 transition-colors"
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h5 className="font-semibold text-slate-900 text-base">
                                  {item.activity_name}
                                </h5>
                                <span
                                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold border ${statusConfig.colorClass}`}
                                >
                                  {statusConfig.label}
                                </span>
                                {item.engagement_level && item.engagement_level !== 'moderate' && (
                                  <span
                                    className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${
                                      item.engagement_level === 'deep'
                                        ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                                    }`}
                                  >
                                    {item.engagement_level === 'deep' ? 'Flow State (Deep)' : 'Emerging Focus'}
                                  </span>
                                )}
                              </div>

                              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                                {item.presented_at && (
                                  <span className="flex items-center gap-1">
                                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                                    Presented: {new Date(item.presented_at).toLocaleDateString()}
                                  </span>
                                )}
                                {item.mastered_at && (
                                  <span className="flex items-center gap-1 text-emerald-800 font-medium">
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                    Mastered: {new Date(item.mastered_at).toLocaleDateString()}
                                  </span>
                                )}
                                {item.observation_notes && (
                                  <span className="text-slate-600 truncate max-w-md italic">
                                    “{item.observation_notes}”
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Stepper & Controls */}
                            <div className="flex flex-wrap items-center gap-3 shrink-0">
                              {/* 1-Click Status Stepper */}
                              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                                {(['planned', 'presented', 'practicing', 'mastered'] as MontessoriStatus[]).map(
                                  (st) => {
                                    const isCurrent = item.status === st
                                    return (
                                      <button
                                        key={st}
                                        type="button"
                                        onClick={() => handleUpdateStatus(item, st)}
                                        className={`rounded-md px-2.5 py-1 font-medium capitalize transition-colors ${
                                          isCurrent
                                            ? 'bg-white text-slate-900 shadow-sm font-semibold'
                                            : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                      >
                                        {st}
                                      </button>
                                    )
                                  }
                                )}
                              </div>

                              {/* Repetition Counter */}
                              <div className="flex items-center rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-700">
                                <span className="text-slate-500 mr-2 font-medium">Rep:</span>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateRepetition(item, -1)}
                                  className="h-5 w-5 rounded hover:bg-slate-100 flex items-center justify-center font-bold text-slate-500"
                                >
                                  -
                                </button>
                                <span className="w-6 text-center font-bold text-slate-900">
                                  {item.repetition_count || 0}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateRepetition(item, 1)}
                                  className="h-5 w-5 rounded hover:bg-slate-100 flex items-center justify-center font-bold text-slate-700"
                                >
                                  +
                                </button>
                              </div>

                              {/* Engagement Selector */}
                              <select
                                value={item.engagement_level || 'moderate'}
                                onChange={(e) =>
                                  handleUpdateEngagement(item, e.target.value as MontessoriEngagement)
                                }
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-emerald-500 focus:outline-none"
                              >
                                {MONTESSORI_ENGAGEMENT_LEVELS.map((eng) => (
                                  <option key={eng.key} value={eng.key}>
                                    {eng.label}
                                  </option>
                                ))}
                              </select>

                              {/* Observations Button */}
                              <button
                                type="button"
                                onClick={() => {
                                  setNotesModalRecord(item)
                                  setObservationDraft(item.observation_notes || '')
                                  setNotesRepetitionDraft(item.repetition_count || 0)
                                  const interestLevel: MontessoriInterestLevel =
                                    item.engagement_level === 'deep'
                                      ? 'high_interest'
                                      : item.engagement_level === 'moderate'
                                      ? 'engaged'
                                      : 'neutral'
                                  setNotesInterestDraft(interestLevel)
                                  setNotesStatusDraft(item.status)
                                }}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                                  item.observation_notes
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                }`}
                                title="Add/view observation notes"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                {item.observation_notes ? 'Notes' : 'Note'}
                              </button>

                              {/* Spontaneous Peer Group matching */}
                              <button
                                type="button"
                                onClick={() => handleOpenCohortModal(item)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-800 hover:bg-sky-100 transition-colors"
                                title="Find peers ready for a spontaneous group presentation"
                              >
                                <Users className="h-3.5 w-3.5 text-sky-600" />
                                Peer Group
                              </button>

                              {/* Delete Lesson */}
                              <button
                                type="button"
                                onClick={() => handleDeleteRecord(item.id)}
                                className="rounded p-1 text-slate-400 hover:text-rose-600 transition-colors"
                                title="Delete lesson record"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        )
                      })}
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

      {/* Follow-the-Child Observation Notes Modal */}
      {notesModalRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900">Follow-the-Child Observation</h3>
                <p className="text-xs text-slate-500">
                  {notesModalRecord.activity_name} ({selectedStudent?.first_name} {selectedStudent?.last_name})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNotesModalRecord(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {/* Progress Stage */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Lesson Stage
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['planned', 'presented', 'practicing', 'mastered'] as MontessoriStatus[]).map((st) => {
                    const isSelected = notesStatusDraft === st
                    const cfg = MONTESSORI_STATUS_CONFIG[st]
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setNotesStatusDraft(st)}
                        className={`rounded-lg py-1.5 text-xs font-medium capitalize border transition-all ${
                          isSelected
                            ? `${cfg.colorClass} ring-1 font-semibold`
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {st}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Interest Level: 4 clean pills */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Interest Level
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {MONTESSORI_INTEREST_LEVELS.map((interest) => {
                    const isSelected = notesInterestDraft === interest.key
                    return (
                      <button
                        key={interest.key}
                        type="button"
                        onClick={() => setNotesInterestDraft(interest.key)}
                        className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border text-center transition-all ${
                          isSelected
                            ? `${interest.colorClass} ring-1 font-semibold shadow-sm`
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {interest.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Repetition Stepper */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Repetitions Completed
                </label>
                <div className="flex items-center gap-3">
                  <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1 shadow-inner">
                    <button
                      type="button"
                      onClick={() => setNotesRepetitionDraft((prev) => Math.max(0, prev - 1))}
                      className="h-8 w-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center font-bold text-slate-600 hover:bg-slate-100 shadow-sm"
                    >
                      -
                    </button>
                    <span className="w-14 text-center font-bold text-base text-slate-900">
                      {notesRepetitionDraft}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotesRepetitionDraft((prev) => prev + 1)}
                      className="h-8 w-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center font-bold text-slate-600 hover:bg-slate-100 shadow-sm"
                    >
                      +
                    </button>
                  </div>
                  <span className="text-xs text-slate-500">
                    {notesRepetitionDraft === 1 ? '1 repetition recorded' : `${notesRepetitionDraft} repetitions recorded`}
                  </span>
                </div>
              </div>

              {/* Teacher Reflection */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Teacher Reflection
                </label>
                <textarea
                  rows={4}
                  value={observationDraft}
                  onChange={(e) => setObservationDraft(e.target.value)}
                  placeholder="e.g., Deep focus on pouring water; repeated 4 times. Next step: introduce sponge squeeze."
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setNotesModalRecord(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveObservationNote}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 shadow-sm"
              >
                Save Observations
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Small-Group Cohort Presentation Modal */}
      {cohortModalRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900">Small-Group Presentation</h3>
                  <p className="text-xs text-slate-500">
                    Activity: {cohortModalRecord.activity_name} ({cohortModalRecord.sub_area || activeAreaMeta.label})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCohortModalRecord(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4">
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-200 mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-xs font-bold text-white">
                    {selectedStudent?.first_name[0]}{selectedStudent?.last_name[0]}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900 text-xs">
                      {selectedStudent?.first_name} {selectedStudent?.last_name}
                    </span>
                    <p className="text-[11px] text-slate-500">Active child · Focus: {selectedStudent?.focus_area.replace('_', ' ')}</p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 border border-emerald-200">
                  Group Lead
                </span>
              </div>

              <p className="text-xs text-slate-600 mb-2">
                Select 1–4 peers to join this presentation group:
              </p>

              {loadingCohort ? (
                <div className="py-8 text-center text-sm text-slate-500">Checking classroom peers...</div>
              ) : cohortPeers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                  No other children have this lesson recorded yet. This presentation can be given as a 1-on-1 lesson!
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden max-h-60 overflow-y-auto">
                  {cohortPeers.map((peer) => {
                    const stConfig = MONTESSORI_STATUS_CONFIG[peer.status]
                    const isSelected = selectedGroupPeerIds.includes(peer.student_id)
                    return (
                      <label
                        key={peer.student_id}
                        className={`p-3 flex items-center justify-between cursor-pointer transition-colors ${
                          isSelected ? 'bg-sky-50/60' : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedGroupPeerIds((prev) => [...prev, peer.student_id])
                              } else {
                                setSelectedGroupPeerIds((prev) => prev.filter((id) => id !== peer.student_id))
                              }
                            }}
                            className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 h-4 w-4"
                          />
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-700">
                            {peer.first_name[0]}
                            {peer.last_name[0]}
                          </div>
                          <div>
                            <span className="font-semibold text-slate-900 text-sm">
                              {peer.first_name} {peer.last_name}
                            </span>
                            <div className="text-xs text-slate-500">
                              {peer.repetition_count} reps completed
                            </div>
                          </div>
                        </div>
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold border ${stConfig.colorClass}`}>
                          {stConfig.label}
                        </span>
                      </label>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-slate-100">
              <span className="text-xs text-slate-500">
                {selectedGroupPeerIds.length === 0
                  ? 'No peers selected'
                  : `${selectedGroupPeerIds.length + 1} children in small group`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCohortModalRecord(null)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isBatchGroupSaving || selectedGroupPeerIds.length === 0}
                  onClick={() => handleBatchGroupPresentation('planned')}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  Plan for Group
                </button>
                <button
                  type="button"
                  disabled={isBatchGroupSaving || selectedGroupPeerIds.length === 0}
                  onClick={() => handleBatchGroupPresentation('presented')}
                  className="rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-sky-700 disabled:opacity-50 shadow-sm"
                >
                  Present to Selected Group ({1 + selectedGroupPeerIds.length})
                </button>
              </div>
            </div>
          </div>
        </div>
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
                              <p className="mt-1 text-slate-600 italic">“{obs.observation_notes}”</p>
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
