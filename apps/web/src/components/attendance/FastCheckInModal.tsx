'use client'

import { formatGradeLabel } from '@/lib/grades'
import { useState, useMemo, useEffect, useRef } from 'react'
import {
  Zap,
  Search,
  X,
  CheckCircle2,
  UserCheck,
  Users,
  AlertCircle,
} from 'lucide-react'
import {
  filterFastCheckInStudents,
  formatGuardianAndPickupInfo,
  getFastCheckInStats,
  getStudentInitials,
  isStudentCheckedIn,
  type FastCheckInStudent,
  type FastCheckInFilterType,
} from '@/lib/fast-check-in'
import { AttendanceHealthAlerts } from '@/components/attendance/AttendanceHealthAlerts'

export interface FastCheckInModalProps {
  isOpen: boolean
  onClose: () => void
  students: FastCheckInStudent[]
  attendanceMap: Map<string, { check_in_at?: string | null; check_out_at?: string | null }>
  onCheckIn: (studentId: string) => Promise<void> | void
  onBatchCheckIn?: (studentIds: string[]) => Promise<void> | void
  currentDate?: string
}

export function FastCheckInModal({
  isOpen,
  onClose,
  students = [],
  attendanceMap,
  onCheckIn,
  onBatchCheckIn,
  currentDate,
}: FastCheckInModalProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [filterType, setFilterType] = useState<FastCheckInFilterType>('pending')
  const [optimisticCheckedIds, setOptimisticCheckedIds] = useState<Set<string>>(new Set())
  const [pendingActionIds, setPendingActionIds] = useState<Set<string>>(new Set())
  const [showBatchConfirm, setShowBatchConfirm] = useState(false)
  const [isSubmittingBatch, setIsSubmittingBatch] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)

  // Focus search input when modal opens & reset temporary states
  useEffect(() => {
    if (isOpen) {
      setSearchQuery('')
      setFilterType('pending')
      setShowBatchConfirm(false)
      const timer = setTimeout(() => {
        searchInputRef.current?.focus()
      }, 50)
      return () => clearTimeout(timer)
    } else {
      setOptimisticCheckedIds(new Set())
      setPendingActionIds(new Set())
    }
  }, [isOpen])

  // Esc key closes modal (or closes confirmation dialog first)
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (showBatchConfirm) {
          setShowBatchConfirm(false)
        } else {
          onClose()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, showBatchConfirm, onClose])

  // Synthetic attendance map incorporating optimistic check-ins
  const mergedAttendanceMap = useMemo(() => {
    const map = new Map(attendanceMap)
    for (const id of optimisticCheckedIds) {
      const existing = map.get(id)
      map.set(id, {
        ...existing,
        check_in_at: existing?.check_in_at || new Date().toISOString(),
      })
    }
    return map
  }, [attendanceMap, optimisticCheckedIds])

  // Overall attendance statistics
  const overallStats = useMemo(() => {
    let checkedIn = 0
    for (const s of students) {
      if (isStudentCheckedIn(s.id, mergedAttendanceMap)) {
        checkedIn += 1
      }
    }
    return getFastCheckInStats(students.length, checkedIn)
  }, [students, mergedAttendanceMap])

  // Filtered students for list display
  const filteredStudents = useMemo(() => {
    return filterFastCheckInStudents(students, {
      query: searchQuery,
      filter: filterType,
      attendanceMap: mergedAttendanceMap,
    })
  }, [students, searchQuery, filterType, mergedAttendanceMap])

  // Pending students currently eligible for batch check-in
  const eligibleBatchStudents = useMemo(() => {
    return filteredStudents.filter((s) => !isStudentCheckedIn(s.id, mergedAttendanceMap))
  }, [filteredStudents, mergedAttendanceMap])

  // 1-Tap check in action
  const handleSingleCheckIn = async (studentId: string) => {
    if (pendingActionIds.has(studentId)) return

    // Optimistically mark as checked in immediately
    setOptimisticCheckedIds((prev) => new Set(prev).add(studentId))
    setPendingActionIds((prev) => new Set(prev).add(studentId))

    try {
      await onCheckIn(studentId)
    } catch {
      // Revert optimistic state on failure
      setOptimisticCheckedIds((prev) => {
        const next = new Set(prev)
        next.delete(studentId)
        return next
      })
    } finally {
      setPendingActionIds((prev) => {
        const next = new Set(prev)
        next.delete(studentId)
        return next
      })
    }
  }

  // Batch check-in all visible pending students
  const handleConfirmBatchCheckIn = async () => {
    if (eligibleBatchStudents.length === 0 || isSubmittingBatch) return
    const ids = eligibleBatchStudents.map((s) => s.id)

    setIsSubmittingBatch(true)
    // Optimistically mark all checked in
    setOptimisticCheckedIds((prev) => {
      const next = new Set(prev)
      for (const id of ids) next.add(id)
      return next
    })

    try {
      if (onBatchCheckIn) {
        await onBatchCheckIn(ids)
      } else {
        // Fallback: trigger single check-ins sequentially
        await Promise.all(ids.map((id) => onCheckIn(id)))
      }
      setShowBatchConfirm(false)
    } catch {
      // Revert optimistic updates if batch failed
      setOptimisticCheckedIds((prev) => {
        const next = new Set(prev)
        for (const id of ids) next.delete(id)
        return next
      })
    } finally {
      setIsSubmittingBatch(false)
    }
  }

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fast-checkin-title"
    >
      <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-[13px] border border-[var(--line)] bg-white shadow-2xl font-[family-name:var(--font-jakarta)]">
        {/* Header */}
        <div className="flex flex-col gap-3 border-b border-[var(--line)] bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--navy)] text-white shadow-xs shrink-0">
              <Zap className="h-5 w-5 fill-amber-300 text-amber-300" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="fast-checkin-title" className="text-base sm:text-lg font-bold text-[var(--navy)]">
                  Fast Check-In
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-[var(--emerald-dark)]">
                  <span className="h-2 w-2 rounded-full bg-[var(--emerald)] animate-pulse" />
                  {overallStats.counterText}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                1-tap morning drop-off arrivals {currentDate ? `• ${currentDate}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            {eligibleBatchStudents.length > 0 && (
              <button
                type="button"
                onClick={() => setShowBatchConfirm(true)}
                className="flex items-center gap-1.5 rounded-lg bg-[var(--navy)] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[var(--navy-hover)] transition active:scale-95"
              >
                <Users className="h-3.5 w-3.5" />
                <span>Check In All ({eligibleBatchStudents.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition"
              aria-label="Close fast check-in"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Filter and Instant Search Controls */}
        <div className="border-b border-[var(--line)] bg-white p-3 sm:p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center sm:justify-between">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search learners by name or grade level..."
                className="w-full rounded-lg border border-[var(--line)] bg-slate-50/50 py-2 pl-9 pr-8 text-sm text-[var(--navy)] placeholder-slate-400 focus:border-[var(--emerald)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Filter Toggle: Pending vs All */}
            <div className="flex items-center rounded-lg bg-slate-100 p-1 shrink-0">
              <button
                type="button"
                onClick={() => setFilterType('pending')}
                className={`rounded-[9px] px-3 py-1.5 text-xs font-semibold transition ${
                  filterType === 'pending'
                    ? 'bg-white text-[var(--navy)] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pending Check-In ({overallStats.pending})
              </button>
              <button
                type="button"
                onClick={() => setFilterType('all')}
                className={`rounded-[9px] px-3 py-1.5 text-xs font-semibold transition ${
                  filterType === 'all'
                    ? 'bg-white text-[var(--navy)] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Learners ({overallStats.total})
              </button>
            </div>
          </div>
        </div>

        {/* Confirmation Banner for Batch Action */}
        {showBatchConfirm && (
          <div className="border-b border-amber-200 bg-amber-50/80 p-3.5 sm:px-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-amber-600 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-amber-900">
                    Batch admit {eligibleBatchStudents.length} learners now?
                  </p>
                  <p className="text-xs text-amber-700">
                    All currently visible pending learners will be marked present for today.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={() => setShowBatchConfirm(false)}
                  disabled={isSubmittingBatch}
                  className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100/50 transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmBatchCheckIn}
                  disabled={isSubmittingBatch}
                  className="flex items-center gap-1.5 rounded-lg bg-[var(--navy)] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--navy-hover)] transition disabled:opacity-50"
                >
                  {isSubmittingBatch ? 'Admitting...' : `Confirm Check In (${eligibleBatchStudents.length})`}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Learner Roster List */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5">
          {filteredStudents.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-[var(--emerald)] mb-3">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-bold text-[var(--navy)]">
                {filterType === 'pending'
                  ? 'All learners in this view are checked in!'
                  : 'No matching learners found'}
              </h3>
              <p className="mt-1 text-xs text-slate-500 max-w-sm">
                {filterType === 'pending'
                  ? 'Great job! Morning rush for these learners is complete. Toggle to "All Learners" to view everyone.'
                  : `No students match "${searchQuery}". Check spelling or try searching by grade.`}
              </p>
            </div>
          ) : (
            filteredStudents.map((student) => {
              const isChecked = isStudentCheckedIn(student.id, mergedAttendanceMap)
              const guardianInfo = formatGuardianAndPickupInfo(student)
              const initials = getStudentInitials(student.first_name, student.last_name)
              const isPendingThis = pendingActionIds.has(student.id)

              return (
                <div
                  key={student.id}
                  className="group flex flex-col gap-3 rounded-[13px] border border-[var(--line)] bg-white p-3.5 shadow-xs transition hover:border-slate-300 hover:shadow-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  {/* Learner Details */}
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 border border-slate-200 text-xs font-bold text-[var(--navy)]">
                      {initials}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <span className="font-bold text-[var(--navy)] text-sm sm:text-base">
                          {student.first_name} {student.last_name}
                        </span>
                        {student.grade_level && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                            {formatGradeLabel(student.grade_level)}
                          </span>
                        )}
                        <AttendanceHealthAlerts student={student} />
                      </div>

                      {/* Primary Guardian & Authorized Pickup Door Verification */}
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                        <UserCheck className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{guardianInfo.displaySummary}</span>
                        {guardianInfo.primaryGuardianPhone && (
                          <span className="text-slate-400">· {guardianInfo.primaryGuardianPhone}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 1-Tap Action Button */}
                  <div className="flex items-center justify-end sm:shrink-0">
                    {isChecked ? (
                      <span className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-bold text-[var(--emerald-dark)] shadow-xs">
                        <CheckCircle2 className="h-4 w-4 text-[var(--emerald)]" />
                        <span>Checked In</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSingleCheckIn(student.id)}
                        disabled={isPendingThis}
                        className="flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[var(--navy)] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[var(--navy-hover)] transition active:scale-95 disabled:opacity-50"
                      >
                        <UserCheck className="h-4 w-4" />
                        <span>{isPendingThis ? 'Checking In...' : 'Check In'}</span>
                      </button>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Footer info bar */}
        <div className="flex items-center justify-between border-t border-[var(--line)] bg-slate-50/70 px-4 py-2.5 text-xs text-slate-500">
          <span>Esc to exit • 1-tap fast drop-off arrival</span>
          <span>Showing {filteredStudents.length} of {students.length} students</span>
        </div>
      </div>
    </div>
  )
}
