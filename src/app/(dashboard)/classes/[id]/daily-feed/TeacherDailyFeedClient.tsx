'use client'

import { useState, useEffect, useTransition } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  Apple,
  Moon,
  Droplets,
  Palette,
  Camera,
  Trash2,
  Edit2,
  Check,
  Clock,
  Award,
  ChevronDown,
  Calendar,
  X,
  Plus,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  type DailyFeedEntry,
  type DailyFeedEntryType,
  type DailySummary,
  type MealType,
  type MealAmountConsumed,
  type NapQuality,
  type PottyEventType,
  type PottyResult,
  type ActivityCategory,
  type MilestoneDomain,
  filterDailyFeedForChild,
  aggregateDailySummary,
} from '@/lib/daily-feed'

interface StudentItem {
  id: string
  first_name: string
  last_name: string
  grade_level?: string | null
}

interface ClassInfo {
  id: string
  name: string
  grouping?: string | null
  school_id: string
  student_ids: string[]
}

interface TeacherDailyFeedClientProps {
  classInfo: ClassInfo
  students: StudentItem[]
  schoolName: string
  timeZone: string
  backLink: string
  userRole: 'operator' | 'teacher_guide'
}

type ModalType = 'meal' | 'nap' | 'potty' | 'activity' | 'milestone' | 'photo' | null

export default function TeacherDailyFeedClient({
  classInfo,
  students,
  schoolName,
  timeZone,
  backLink,
  userRole,
}: TeacherDailyFeedClientProps) {
  const [entries, setEntries] = useState<DailyFeedEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Filters (using <select> dropdowns ONLY)
  const [selectedStudentFilter, setSelectedStudentFilter] = useState<string>('all')
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('all')
  const [selectedDateFilter, setSelectedDateFilter] = useState<string>(() => {
    return new Date().toISOString().slice(0, 10)
  })

  // Modal State
  const [activeModal, setActiveModal] = useState<ModalType>(null)
  const [editingEntry, setEditingEntry] = useState<DailyFeedEntry | null>(null)

  // Quick-Log Form States
  const [targetStudentMode, setTargetStudentMode] = useState<'all' | 'specific'>('all')
  const [taggedStudentIds, setTaggedStudentIds] = useState<string[]>([])

  // Meal Form
  const [mealType, setMealType] = useState<MealType>('lunch')
  const [amountConsumed, setAmountConsumed] = useState<MealAmountConsumed>('all')
  const [mealTitle, setMealTitle] = useState('Lunch: Organic Pasta & Mixed Greens')
  const [mealNotes, setMealNotes] = useState('')

  // Nap Form
  const [napStartTime, setNapStartTime] = useState('12:30')
  const [napEndTime, setNapEndTime] = useState('14:00')
  const [napQuality, setNapQuality] = useState<NapQuality>('sound')
  const [napTitle, setNapTitle] = useState('Afternoon Rest & Nap')
  const [napNotes, setNapNotes] = useState('')

  // Potty Form
  const [pottyEventType, setPottyEventType] = useState<PottyEventType>('toilet')
  const [pottyResult, setPottyResult] = useState<PottyResult>('dry')
  const [pottyTime, setPottyTime] = useState(() => {
    const d = new Date()
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  })
  const [pottyTitle, setPottyTitle] = useState('Routine Potty Check')
  const [pottyNotes, setPottyNotes] = useState('')

  // Activity Form
  const [activityCategory, setActivityCategory] = useState<ActivityCategory>('circle_time')
  const [activityTitle, setActivityTitle] = useState('')
  const [activityNotes, setActivityNotes] = useState('')

  // Milestone Form
  const [milestoneDomain, setMilestoneDomain] = useState<MilestoneDomain>('practical_life')
  const [milestoneStandardTitle, setMilestoneStandardTitle] = useState('')
  const [milestoneRating, setMilestoneRating] = useState('Mastered')
  const [milestoneNotes, setMilestoneNotes] = useState('')

  // Photo Form
  const [photoUrl, setPhotoUrl] = useState('')
  const [photoCaption, setPhotoCaption] = useState('')

  // Fetch entries
  const loadEntries = async () => {
    setLoading(true)
    setError(null)
    try {
      const url = new URL('/api/daily-feed', window.location.origin)
      url.searchParams.set('classId', classInfo.id)
      if (selectedDateFilter) {
        url.searchParams.set('date', selectedDateFilter)
      }
      const res = await fetch(url.toString(), { cache: 'no-store' })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Could not load daily feed.')
      }
      const data = await res.json()
      setEntries(data.entries || [])
    } catch (err: any) {
      setError(err.message || 'Error loading feed.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadEntries()
  }, [selectedDateFilter, classInfo.id])

  // Open modal handler
  const openModal = (type: ModalType, entryToEdit?: DailyFeedEntry) => {
    setError(null)
    setNotice(null)
    setActiveModal(type)
    setEditingEntry(entryToEdit || null)

    if (entryToEdit) {
      // Pre-populate for editing
      const hasSpecific =
        entryToEdit.student_ids &&
        entryToEdit.student_ids.length > 0 &&
        !entryToEdit.student_ids.includes('all')
      setTargetStudentMode(hasSpecific ? 'specific' : 'all')
      setTaggedStudentIds(entryToEdit.student_ids || [])

      if (type === 'meal') {
        setMealType((entryToEdit.metadata?.meal_type as MealType) || 'lunch')
        setAmountConsumed((entryToEdit.metadata?.amount_consumed as MealAmountConsumed) || 'all')
        setMealTitle(entryToEdit.title || '')
        setMealNotes(entryToEdit.description || entryToEdit.metadata?.notes || '')
      } else if (type === 'nap') {
        setNapStartTime(entryToEdit.metadata?.start_time || '12:30')
        setNapEndTime(entryToEdit.metadata?.end_time || '14:00')
        setNapQuality((entryToEdit.metadata?.quality as NapQuality) || 'sound')
        setNapTitle(entryToEdit.title || 'Afternoon Rest & Nap')
        setNapNotes(entryToEdit.description || '')
      } else if (type === 'potty') {
        setPottyEventType((entryToEdit.metadata?.event_type as PottyEventType) || 'toilet')
        setPottyResult((entryToEdit.metadata?.result as PottyResult) || 'dry')
        setPottyTime(entryToEdit.metadata?.time || '10:00')
        setPottyTitle(entryToEdit.title || 'Potty Check')
        setPottyNotes(entryToEdit.description || '')
      } else if (type === 'activity') {
        setActivityCategory((entryToEdit.metadata?.category as ActivityCategory) || 'circle_time')
        setActivityTitle(entryToEdit.title || '')
        setActivityNotes(entryToEdit.description || '')
      } else if (type === 'milestone') {
        setMilestoneDomain((entryToEdit.metadata?.domain as MilestoneDomain) || 'practical_life')
        setMilestoneStandardTitle(entryToEdit.metadata?.standard_title || entryToEdit.title || '')
        setMilestoneRating(entryToEdit.metadata?.rating || 'Mastered')
        setMilestoneNotes(entryToEdit.description || '')
      } else if (type === 'photo') {
        setPhotoUrl(entryToEdit.media_url || '')
        setPhotoCaption(entryToEdit.title || entryToEdit.description || '')
      }
    } else {
      // Default reset
      setTargetStudentMode('all')
      setTaggedStudentIds([])
      const now = new Date()
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`

      if (type === 'meal') {
        setMealType('lunch')
        setAmountConsumed('all')
        setMealTitle('Lunch: Nutritious Meal')
        setMealNotes('')
      } else if (type === 'nap') {
        setNapStartTime('12:30')
        setNapEndTime('14:00')
        setNapQuality('sound')
        setNapTitle('Afternoon Rest & Nap')
        setNapNotes('')
      } else if (type === 'potty') {
        setPottyEventType('toilet')
        setPottyResult('dry')
        setPottyTime(timeStr)
        setPottyTitle('Routine Potty Check')
        setPottyNotes('')
      } else if (type === 'activity') {
        setActivityCategory('circle_time')
        setActivityTitle('Morning Circle Time & Calendar')
        setActivityNotes('')
      } else if (type === 'milestone') {
        setMilestoneDomain('practical_life')
        setMilestoneStandardTitle('Independent Pouring and Hand Washing')
        setMilestoneRating('Observed')
        setMilestoneNotes('')
      } else if (type === 'photo') {
        setPhotoUrl('')
        setPhotoCaption('')
      }
    }
  }

  const closeModal = () => {
    setActiveModal(null)
    setEditingEntry(null)
  }

  const toggleStudentTag = (id: string) => {
    if (taggedStudentIds.includes(id)) {
      setTaggedStudentIds(taggedStudentIds.filter((sid) => sid !== id))
    } else {
      setTaggedStudentIds([...taggedStudentIds, id])
    }
  }

  // Handle Submit
  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)

    const finalStudentIds = targetStudentMode === 'all' ? [] : taggedStudentIds

    let payload: Record<string, any> = {
      class_id: classInfo.id,
      student_ids: finalStudentIds,
      entry_type: activeModal,
    }

    if (activeModal === 'meal') {
      payload = {
        ...payload,
        title: mealTitle.trim() || `${mealType.toUpperCase()} Logged`,
        description: mealNotes.trim(),
        metadata: {
          meal_type: mealType,
          amount_consumed: amountConsumed,
          notes: mealNotes.trim(),
        },
      }
    } else if (activeModal === 'nap') {
      const startParts = napStartTime.split(':').map(Number)
      const endParts = napEndTime.split(':').map(Number)
      let durationMinutes = 90
      if (startParts.length === 2 && endParts.length === 2) {
        const totalStart = startParts[0] * 60 + startParts[1]
        const totalEnd = endParts[0] * 60 + endParts[1]
        durationMinutes = totalEnd >= totalStart ? totalEnd - totalStart : 1440 - totalStart + totalEnd
      }
      payload = {
        ...payload,
        title: napTitle.trim() || 'Nap / Rest Period',
        description: napNotes.trim(),
        metadata: {
          start_time: napStartTime,
          end_time: napEndTime,
          duration_minutes: durationMinutes,
          quality: napQuality,
        },
      }
    } else if (activeModal === 'potty') {
      payload = {
        ...payload,
        title: pottyTitle.trim() || `Potty (${pottyEventType})`,
        description: pottyNotes.trim(),
        metadata: {
          event_type: pottyEventType,
          result: pottyResult,
          time: pottyTime,
        },
      }
    } else if (activeModal === 'activity') {
      payload = {
        ...payload,
        title: activityTitle.trim() || 'Classroom Activity',
        description: activityNotes.trim(),
        metadata: {
          category: activityCategory,
        },
      }
    } else if (activeModal === 'milestone') {
      payload = {
        ...payload,
        title: milestoneStandardTitle.trim() || 'Developmental Milestone',
        description: milestoneNotes.trim(),
        metadata: {
          domain: milestoneDomain,
          standard_title: milestoneStandardTitle.trim(),
          rating: milestoneRating,
        },
      }
    } else if (activeModal === 'photo') {
      payload = {
        ...payload,
        title: photoCaption.trim() || 'Classroom Moment',
        description: photoCaption.trim(),
        media_url: photoUrl.trim() || 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=800&auto=format&fit=crop',
        metadata: {
          caption: photoCaption.trim(),
        },
      }
    }

    try {
      if (editingEntry) {
        // Edit entry
        const res = await fetch('/api/daily-feed', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: editingEntry.id, ...payload }),
        })
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}))
          throw new Error(errData.error || 'Failed to update entry.')
        }
        setNotice('Entry updated successfully.')
      } else {
        // Create new entry
        const res = await fetch('/api/daily-feed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}))
          throw new Error(errData.error || 'Failed to save entry.')
        }
        setNotice('Daily feed entry logged successfully.')
      }
      closeModal()
      await loadEntries()
    } catch (err: any) {
      setError(err.message || 'Error saving entry.')
    } finally {
      setSubmitting(false)
    }
  }

  // Delete Entry
  const handleDeleteEntry = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this daily feed entry?')) return
    try {
      const res = await fetch(`/api/daily-feed?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      if (!res.ok) {
        throw new Error('Failed to delete entry.')
      }
      setNotice('Entry deleted.')
      setEntries(entries.filter((e) => e.id !== id))
    } catch (err: any) {
      setError(err.message || 'Could not delete entry.')
    }
  }

  // Filter entries for UI display
  const filteredEntries = entries.filter((entry) => {
    // Student filter
    if (selectedStudentFilter !== 'all') {
      if (
        entry.student_ids &&
        entry.student_ids.length > 0 &&
        !entry.student_ids.includes('all') &&
        !entry.student_ids.includes(selectedStudentFilter)
      ) {
        return false
      }
    }
    // Type filter
    if (selectedTypeFilter !== 'all') {
      if (entry.entry_type !== selectedTypeFilter) {
        return false
      }
    }
    return true
  })

  // Summary aggregation for today / active date
  const summary: DailySummary = aggregateDailySummary(
    entries,
    selectedStudentFilter === 'all' ? null : selectedStudentFilter,
    selectedDateFilter,
  )

  const studentNameMap = new Map(
    students.map((s) => [s.id, `${s.first_name} ${s.last_name[0]}.`]),
  )

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      {/* Top Header & Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href={backLink}
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--slate)] hover:text-[var(--navy)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to classes
          </Link>
          <h1 className="text-2xl font-bold text-[var(--navy)] md:text-3xl">
            {classInfo.name} — Daily Activity Feed
          </h1>
          <p className="text-sm text-[var(--slate)]">
            Brightwheel-grade daily sheet, nap tracker, meal logging, and live parent photo stream.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadEntries}
            disabled={loading}
            className="flex items-center gap-1.5 border-[var(--line)] bg-white text-[var(--navy)] hover:bg-[var(--bg-soft)]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-[13px] border border-red-200 bg-red-50 p-4 text-sm text-red-800 shadow-xs"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="ml-auto text-red-600 hover:text-red-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-[13px] border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 shadow-xs"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="ml-auto text-emerald-600 hover:text-emerald-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Tablet-Friendly Quick Action Bar */}
      <section
        aria-label="Classroom quick log actions"
        className="rounded-[13px] border border-[var(--line)] bg-white p-5 shadow-xs"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
            Fast Tablet Logger — One-Tap Classroom Record
          </h2>
          <span className="text-xs text-[var(--slate)]">
            {students.length} student{students.length === 1 ? '' : 's'} enrolled
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          {/* 1. Log Meal */}
          <button
            type="button"
            onClick={() => openModal('meal')}
            className="group flex flex-col items-center justify-center rounded-[12px] border border-amber-200 bg-amber-50/70 p-4 text-center transition-all hover:border-amber-400 hover:bg-amber-100/70 hover:shadow-sm active:scale-98"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-500 text-white shadow-xs transition-transform group-hover:scale-105">
              <Apple className="h-6 w-6" />
            </div>
            <span className="mt-2.5 font-bold text-amber-950">Log Meal</span>
            <span className="text-[11px] font-medium text-amber-700">Breakfast, lunch, snack</span>
          </button>

          {/* 2. Log Nap */}
          <button
            type="button"
            onClick={() => openModal('nap')}
            className="group flex flex-col items-center justify-center rounded-[12px] border border-indigo-200 bg-indigo-50/70 p-4 text-center transition-all hover:border-indigo-400 hover:bg-indigo-100/70 hover:shadow-sm active:scale-98"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-600 text-white shadow-xs transition-transform group-hover:scale-105">
              <Moon className="h-6 w-6" />
            </div>
            <span className="mt-2.5 font-bold text-indigo-950">Log Nap / Rest</span>
            <span className="text-[11px] font-medium text-indigo-700">Sleep time &amp; quality</span>
          </button>

          {/* 3. Log Potty */}
          <button
            type="button"
            onClick={() => openModal('potty')}
            className="group flex flex-col items-center justify-center rounded-[12px] border border-cyan-200 bg-cyan-50/70 p-4 text-center transition-all hover:border-cyan-400 hover:bg-cyan-100/70 hover:shadow-sm active:scale-98"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-cyan-600 text-white shadow-xs transition-transform group-hover:scale-105">
              <Droplets className="h-6 w-6" />
            </div>
            <span className="mt-2.5 font-bold text-cyan-950">Log Potty</span>
            <span className="text-[11px] font-medium text-cyan-700">Toilet &amp; diaper checks</span>
          </button>

          {/* 4. Log Activity / Circle */}
          <button
            type="button"
            onClick={() => openModal('activity')}
            className="group flex flex-col items-center justify-center rounded-[12px] border border-rose-200 bg-rose-50/70 p-4 text-center transition-all hover:border-rose-400 hover:bg-rose-100/70 hover:shadow-sm active:scale-98"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-500 text-white shadow-xs transition-transform group-hover:scale-105">
              <Palette className="h-6 w-6" />
            </div>
            <span className="mt-2.5 font-bold text-rose-950">Log Activity</span>
            <span className="text-[11px] font-medium text-rose-700">Circle, nature, STEM, art</span>
          </button>

          {/* 5. Photo Burst */}
          <button
            type="button"
            onClick={() => openModal('photo')}
            className="group flex flex-col items-center justify-center rounded-[12px] border border-emerald-200 bg-emerald-50/70 p-4 text-center transition-all hover:border-emerald-400 hover:bg-emerald-100/70 hover:shadow-sm active:scale-98"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--emerald)] text-white shadow-xs transition-transform group-hover:scale-105">
              <Camera className="h-6 w-6" />
            </div>
            <span className="mt-2.5 font-bold text-emerald-950">Photo Burst</span>
            <span className="text-[11px] font-medium text-emerald-700">Live moments to parents</span>
          </button>
        </div>
      </section>

      {/* Today's Summary KPI Counters */}
      <section
        aria-label="Daily summary overview"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
      >
        <div className="rounded-[13px] border border-[var(--line)] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-indigo-600">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">Rest Time</span>
            <Moon className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[var(--navy)]">
            {Math.floor(summary.totalNapMinutes / 60)}h {summary.totalNapMinutes % 60}m
          </p>
          <span className="text-xs text-[var(--slate)]">{summary.napCount} rest interval(s)</span>
        </div>

        <div className="rounded-[13px] border border-[var(--line)] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-amber-600">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">Meals</span>
            <Apple className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[var(--navy)]">{summary.mealCount}</p>
          <span className="text-xs text-[var(--slate)]">logged today</span>
        </div>

        <div className="rounded-[13px] border border-[var(--line)] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-cyan-600">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">Potty</span>
            <Droplets className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[var(--navy)]">{summary.pottyCount}</p>
          <span className="text-xs text-[var(--slate)]">
            {summary.pottyResults.wet} wet · {summary.pottyResults.bm} BM
          </span>
        </div>

        <div className="rounded-[13px] border border-[var(--line)] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-rose-600">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">Activities</span>
            <Palette className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[var(--navy)]">{summary.activityCount}</p>
          <span className="text-xs text-[var(--slate)]">lessons &amp; play</span>
        </div>

        <div className="rounded-[13px] border border-[var(--line)] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-emerald-600">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">Photos</span>
            <Camera className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[var(--navy)]">{summary.photoCount}</p>
          <span className="text-xs text-[var(--slate)]">shared with parents</span>
        </div>
      </section>

      {/* Filter Toolbar — NO PILL FILTERS, STRICT <select> USAGE */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[13px] border border-[var(--line)] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          {/* Child Filter Dropdown */}
          <div className="flex items-center gap-2">
            <label htmlFor="feed-student-filter" className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
              Student:
            </label>
            <select
              id="feed-student-filter"
              aria-label="Filter timeline by student"
              value={selectedStudentFilter}
              onChange={(e) => setSelectedStudentFilter(e.target.value)}
              className="h-9 rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-semibold text-[var(--navy)] shadow-xs transition hover:border-[var(--navy)] focus:border-[var(--navy)] focus:outline-hidden"
            >
              <option value="all">All students in class</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.first_name} {student.last_name}
                </option>
              ))}
            </select>
          </div>

          {/* Entry Type Filter Dropdown */}
          <div className="flex items-center gap-2">
            <label htmlFor="feed-type-filter" className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
              Activity Type:
            </label>
            <select
              id="feed-type-filter"
              aria-label="Filter timeline by activity type"
              value={selectedTypeFilter}
              onChange={(e) => setSelectedTypeFilter(e.target.value)}
              className="h-9 rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-semibold text-[var(--navy)] shadow-xs transition hover:border-[var(--navy)] focus:border-[var(--navy)] focus:outline-hidden"
            >
              <option value="all">All activity types</option>
              <option value="meal">Meals &amp; Snacks</option>
              <option value="nap">Naps &amp; Rest</option>
              <option value="potty">Potty &amp; Diapers</option>
              <option value="activity">Group Activities</option>
              <option value="milestone">Milestones</option>
              <option value="photo">Photos &amp; Moments</option>
            </select>
          </div>
        </div>

        {/* Date Filter Dropdown */}
        <div className="flex items-center gap-2">
          <label htmlFor="feed-date-filter" className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
            Date:
          </label>
          <select
            id="feed-date-filter"
            aria-label="Filter by date"
            value={selectedDateFilter}
            onChange={(e) => setSelectedDateFilter(e.target.value)}
            className="h-9 rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-semibold text-[var(--navy)] shadow-xs transition hover:border-[var(--navy)] focus:border-[var(--navy)] focus:outline-hidden"
          >
            <option value={new Date().toISOString().slice(0, 10)}>Today</option>
            <option
              value={new Date(Date.now() - 86400000).toISOString().slice(0, 10)}
            >
              Yesterday
            </option>
            <option
              value={new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10)}
            >
              2 days ago
            </option>
            <option
              value={new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10)}
            >
              3 days ago
            </option>
          </select>
        </div>
      </div>

      {/* Live Timeline */}
      <section aria-label="Classroom activity timeline" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--navy)]">
            Timeline ({filteredEntries.length} event{filteredEntries.length === 1 ? '' : 's'})
          </h2>
          <span className="text-xs text-[var(--slate)]">Chronological live stream</span>
        </div>

        {loading ? (
          <div className="rounded-[13px] border border-[var(--line)] bg-white p-8 text-center text-sm text-[var(--slate)] shadow-xs">
            Loading classroom daily feed…
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="rounded-[13px] border border-dashed border-[var(--line)] bg-white p-12 text-center shadow-xs">
            <Clock className="mx-auto h-8 w-8 text-slate-400" />
            <h3 className="mt-3 text-base font-bold text-[var(--navy)]">No activities recorded yet today</h3>
            <p className="mt-1 text-sm text-[var(--slate)]">
              Use the tablet logger buttons above to record meals, naps, potty checks, activities or photos.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredEntries.map((entry) => {
              const formattedTime = new Date(entry.timestamp).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })

              const isAllStudents =
                !entry.student_ids ||
                entry.student_ids.length === 0 ||
                entry.student_ids.includes('all')

              const taggedNames = entry.student_ids
                ? entry.student_ids
                    .map((id) => studentNameMap.get(id))
                    .filter(Boolean)
                : []

              return (
                <article
                  key={entry.id}
                  className="flex flex-col gap-3 rounded-[13px] border border-[var(--line)] bg-white p-4 shadow-xs transition hover:shadow-md md:flex-row md:items-start md:p-5"
                >
                  {/* Icon Indicator */}
                  <div className="flex items-center gap-3 md:flex-col md:items-center">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-xs ${
                        entry.entry_type === 'meal'
                          ? 'bg-amber-500'
                          : entry.entry_type === 'nap'
                            ? 'bg-indigo-600'
                            : entry.entry_type === 'potty'
                              ? 'bg-cyan-600'
                              : entry.entry_type === 'activity'
                                ? 'bg-rose-500'
                                : entry.entry_type === 'milestone'
                                  ? 'bg-purple-600'
                                  : 'bg-[var(--emerald)]'
                      }`}
                    >
                      {entry.entry_type === 'meal' && <Apple className="h-5 w-5" />}
                      {entry.entry_type === 'nap' && <Moon className="h-5 w-5" />}
                      {entry.entry_type === 'potty' && <Droplets className="h-5 w-5" />}
                      {entry.entry_type === 'activity' && <Palette className="h-5 w-5" />}
                      {entry.entry_type === 'milestone' && <Award className="h-5 w-5" />}
                      {entry.entry_type === 'photo' && <Camera className="h-5 w-5" />}
                    </div>
                    <time className="text-xs font-bold text-[var(--slate)] md:mt-1">{formattedTime}</time>
                  </div>

                  {/* Body Content */}
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-[var(--navy)]">{entry.title}</h3>

                      {/* Entry Type Badge */}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                          entry.entry_type === 'meal'
                            ? 'bg-amber-100 text-amber-900'
                            : entry.entry_type === 'nap'
                              ? 'bg-indigo-100 text-indigo-900'
                              : entry.entry_type === 'potty'
                                ? 'bg-cyan-100 text-cyan-900'
                                : entry.entry_type === 'activity'
                                  ? 'bg-rose-100 text-rose-900'
                                  : entry.entry_type === 'milestone'
                                    ? 'bg-purple-100 text-purple-900'
                                    : 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'
                        }`}
                      >
                        {entry.entry_type}
                      </span>

                      {/* Specific metadata badges */}
                      {entry.entry_type === 'meal' && entry.metadata?.amount_consumed && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          Consumed: <strong>{entry.metadata.amount_consumed}</strong>
                        </span>
                      )}
                      {entry.entry_type === 'nap' && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          {entry.metadata?.duration_minutes} mins · Quality: <strong>{entry.metadata?.quality}</strong>
                        </span>
                      )}
                      {entry.entry_type === 'potty' && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          {entry.metadata?.event_type}: <strong>{entry.metadata?.result}</strong>
                        </span>
                      )}
                    </div>

                    {entry.description && (
                      <p className="text-sm leading-relaxed text-[var(--slate)]">{entry.description}</p>
                    )}

                    {/* Photo preview if present */}
                    {entry.media_url && (
                      <div className="mt-3">
                        <img
                          src={entry.media_url}
                          alt={entry.title}
                          className="max-h-64 rounded-lg border border-[var(--line)] object-cover shadow-xs"
                        />
                      </div>
                    )}

                    {/* Tagged Students */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                      <span className="font-semibold text-slate-500">Recipients:</span>
                      {isAllStudents ? (
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                          Whole Class ({students.length} students)
                        </span>
                      ) : (
                        taggedNames.map((name, i) => (
                          <span
                            key={i}
                            className="rounded bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800 border border-emerald-200"
                          >
                            {name}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Quick Edit & Delete Actions */}
                  <div className="flex items-center gap-1.5 self-end border-t border-[var(--line)] pt-2 md:self-start md:border-t-0 md:pt-0">
                    <button
                      type="button"
                      aria-label="Edit entry"
                      onClick={() => openModal(entry.entry_type, entry)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[var(--navy)]"
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Delete entry"
                      onClick={() => handleDeleteEntry(entry.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* QUICK LOGGING MODAL */}
      {activeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[14px] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-4">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-lg text-white ${
                    activeModal === 'meal'
                      ? 'bg-amber-500'
                      : activeModal === 'nap'
                        ? 'bg-indigo-600'
                        : activeModal === 'potty'
                          ? 'bg-cyan-600'
                          : activeModal === 'activity'
                            ? 'bg-rose-500'
                            : activeModal === 'milestone'
                              ? 'bg-purple-600'
                              : 'bg-[var(--emerald)]'
                  }`}
                >
                  {activeModal === 'meal' && <Apple className="h-5 w-5" />}
                  {activeModal === 'nap' && <Moon className="h-5 w-5" />}
                  {activeModal === 'potty' && <Droplets className="h-5 w-5" />}
                  {activeModal === 'activity' && <Palette className="h-5 w-5" />}
                  {activeModal === 'milestone' && <Award className="h-5 w-5" />}
                  {activeModal === 'photo' && <Camera className="h-5 w-5" />}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[var(--navy)]">
                    {editingEntry ? 'Edit Entry' : `Quick Log: ${activeModal.toUpperCase()}`}
                  </h3>
                  <p className="text-xs text-[var(--slate)]">
                    Stamps to student daily sheet and live parent feed
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-[var(--navy)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="mt-5 space-y-4">
              {/* Recipient Student Picker */}
              <div className="rounded-[10px] border border-[var(--line)] bg-[var(--bg-soft)] p-3.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--navy)]">
                  Recipients &amp; Student Tags
                </label>
                <div className="mt-2 flex items-center gap-4">
                  <label className="flex items-center gap-2 text-sm font-semibold text-[var(--navy)] cursor-pointer">
                    <input
                      type="radio"
                      name="targetStudentMode"
                      checked={targetStudentMode === 'all'}
                      onChange={() => setTargetStudentMode('all')}
                      className="h-4 w-4 text-[var(--navy)] focus:ring-[var(--navy)]"
                    />
                    All Students in Class ({students.length})
                  </label>
                  <label className="flex items-center gap-2 text-sm font-semibold text-[var(--navy)] cursor-pointer">
                    <input
                      type="radio"
                      name="targetStudentMode"
                      checked={targetStudentMode === 'specific'}
                      onChange={() => setTargetStudentMode('specific')}
                      className="h-4 w-4 text-[var(--navy)] focus:ring-[var(--navy)]"
                    />
                    Specific Students
                  </label>
                </div>

                {targetStudentMode === 'specific' && (
                  <div className="mt-3 grid max-h-36 grid-cols-2 gap-2 overflow-y-auto rounded-lg border border-[var(--line)] bg-white p-2 sm:grid-cols-3">
                    {students.map((student) => {
                      const isChecked = taggedStudentIds.includes(student.id)
                      return (
                        <label
                          key={student.id}
                          className={`flex items-center gap-2 rounded px-2 py-1.5 text-xs font-medium cursor-pointer transition ${
                            isChecked ? 'bg-emerald-50 text-emerald-900 font-bold' : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleStudentTag(student.id)}
                            className="rounded text-emerald-600 focus:ring-emerald-500"
                          />
                          <span className="truncate">
                            {student.first_name} {student.last_name[0]}.
                          </span>
                        </label>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* MEAL INPUTS */}
              {activeModal === 'meal' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                        Meal Type
                      </label>
                      <select
                        value={mealType}
                        onChange={(e) => setMealType(e.target.value as MealType)}
                        className="mt-1 h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-medium text-[var(--navy)]"
                      >
                        <option value="breakfast">Breakfast</option>
                        <option value="lunch">Lunch</option>
                        <option value="snack">Snack</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                        Amount Consumed
                      </label>
                      <select
                        value={amountConsumed}
                        onChange={(e) => setAmountConsumed(e.target.value as MealAmountConsumed)}
                        className="mt-1 h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-medium text-[var(--navy)]"
                      >
                        <option value="all">All (100%)</option>
                        <option value="most">Most (75%)</option>
                        <option value="some">Some (50%)</option>
                        <option value="none">None (0%)</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                      Meal Menu / Title
                    </label>
                    <input
                      type="text"
                      value={mealTitle}
                      onChange={(e) => setMealTitle(e.target.value)}
                      placeholder="e.g. Pasta with Peas, Sliced Apples & Milk"
                      className="mt-1 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-medium text-[var(--navy)]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                      Teacher Notes
                    </label>
                    <textarea
                      value={mealNotes}
                      onChange={(e) => setMealNotes(e.target.value)}
                      rows={2}
                      placeholder="Ate happily, asked for seconds of melon."
                      className="mt-1 w-full rounded-lg border border-[var(--line)] p-3 text-sm font-medium text-[var(--navy)]"
                    />
                  </div>
                </>
              )}

              {/* NAP INPUTS */}
              {activeModal === 'nap' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                        Start Time
                      </label>
                      <input
                        type="time"
                        value={napStartTime}
                        onChange={(e) => setNapStartTime(e.target.value)}
                        className="mt-1 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-medium text-[var(--navy)]"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                        End Time
                      </label>
                      <input
                        type="time"
                        value={napEndTime}
                        onChange={(e) => setNapEndTime(e.target.value)}
                        className="mt-1 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-medium text-[var(--navy)]"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                      Rest Quality
                    </label>
                    <select
                      value={napQuality}
                      onChange={(e) => setNapQuality(e.target.value as NapQuality)}
                      className="mt-1 h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-medium text-[var(--navy)]"
                    >
                      <option value="sound">Sound (Fell asleep quickly, slept peacefully)</option>
                      <option value="restless">Restless (Woke up periodically)</option>
                      <option value="short">Short (Quiet rested cot time)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                      Title
                    </label>
                    <input
                      type="text"
                      value={napTitle}
                      onChange={(e) => setNapTitle(e.target.value)}
                      className="mt-1 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-medium text-[var(--navy)]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                      Notes
                    </label>
                    <textarea
                      value={napNotes}
                      onChange={(e) => setNapNotes(e.target.value)}
                      rows={2}
                      placeholder="Fell asleep to soothing classical music."
                      className="mt-1 w-full rounded-lg border border-[var(--line)] p-3 text-sm font-medium text-[var(--navy)]"
                    />
                  </div>
                </>
              )}

              {/* POTTY INPUTS */}
              {activeModal === 'potty' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                        Event Type
                      </label>
                      <select
                        value={pottyEventType}
                        onChange={(e) => setPottyEventType(e.target.value as PottyEventType)}
                        className="mt-1 h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-medium text-[var(--navy)]"
                      >
                        <option value="toilet">Toilet</option>
                        <option value="diaper">Diaper</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                        Result
                      </label>
                      <select
                        value={pottyResult}
                        onChange={(e) => setPottyResult(e.target.value as PottyResult)}
                        className="mt-1 h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-medium text-[var(--navy)]"
                      >
                        <option value="dry">Dry / Tried</option>
                        <option value="wet">Wet</option>
                        <option value="bm">Bowel Movement (BM)</option>
                        <option value="both">Both (Wet &amp; BM)</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                      Time
                    </label>
                    <input
                      type="time"
                      value={pottyTime}
                      onChange={(e) => setPottyTime(e.target.value)}
                      className="mt-1 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-medium text-[var(--navy)]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                      Title
                    </label>
                    <input
                      type="text"
                      value={pottyTitle}
                      onChange={(e) => setPottyTitle(e.target.value)}
                      className="mt-1 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-medium text-[var(--navy)]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                      Notes
                    </label>
                    <textarea
                      value={pottyNotes}
                      onChange={(e) => setPottyNotes(e.target.value)}
                      rows={2}
                      placeholder="Prompted before playground; washed hands thoroughly."
                      className="mt-1 w-full rounded-lg border border-[var(--line)] p-3 text-sm font-medium text-[var(--navy)]"
                    />
                  </div>
                </>
              )}

              {/* ACTIVITY INPUTS */}
              {activeModal === 'activity' && (
                <>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                      Category
                    </label>
                    <select
                      value={activityCategory}
                      onChange={(e) => setActivityCategory(e.target.value as ActivityCategory)}
                      className="mt-1 h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-medium text-[var(--navy)]"
                    >
                      <option value="circle_time">Circle Time &amp; Morning Meeting</option>
                      <option value="outdoor_nature">Outdoor Play &amp; Nature Exploration</option>
                      <option value="art">Visual Art &amp; Craft</option>
                      <option value="stem">STEM &amp; Science Experiments</option>
                      <option value="free_work">Free Work / Montessori Shelf Work</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                      Activity Title
                    </label>
                    <input
                      type="text"
                      value={activityTitle}
                      onChange={(e) => setActivityTitle(e.target.value)}
                      placeholder="e.g. Botanical leaf sorting and counting"
                      className="mt-1 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-medium text-[var(--navy)]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                      Activity Notes / Description
                    </label>
                    <textarea
                      value={activityNotes}
                      onChange={(e) => setActivityNotes(e.target.value)}
                      rows={3}
                      placeholder="Learners engaged with autumn leaf specimens, categorizing by shape and texture."
                      className="mt-1 w-full rounded-lg border border-[var(--line)] p-3 text-sm font-medium text-[var(--navy)]"
                    />
                  </div>
                </>
              )}

              {/* PHOTO BURST INPUTS */}
              {activeModal === 'photo' && (
                <>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                      Photo URL
                    </label>
                    <input
                      type="url"
                      value={photoUrl}
                      onChange={(e) => setPhotoUrl(e.target.value)}
                      placeholder="https://images.unsplash.com/photo-1503676260728-1c00da094a0b"
                      className="mt-1 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-medium text-[var(--navy)]"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      Paste an image URL, or leave blank to use the classroom moment camera snapshot.
                    </p>
                  </div>
                  {photoUrl && (
                    <div className="mt-2">
                      <img
                        src={photoUrl}
                        alt="Preview"
                        className="h-32 rounded-lg border border-[var(--line)] object-cover"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                      Caption / Title
                    </label>
                    <input
                      type="text"
                      value={photoCaption}
                      onChange={(e) => setPhotoCaption(e.target.value)}
                      placeholder="Working diligently on the Montessori bead chain!"
                      className="mt-1 h-10 w-full rounded-lg border border-[var(--line)] px-3 text-sm font-medium text-[var(--navy)]"
                      required
                    />
                  </div>
                </>
              )}

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-3 border-t border-[var(--line)] pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={closeModal}
                  disabled={submitting}
                  className="border-[var(--line)] text-slate-700"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]"
                >
                  {submitting ? 'Saving…' : editingEntry ? 'Save Changes' : 'Post to Daily Feed'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
