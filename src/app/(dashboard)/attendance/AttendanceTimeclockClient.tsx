'use client'

import { useState, useTransition, useMemo, useEffect } from 'react'
import {
  Clock,
  LogIn,
  LogOut,
  UserCheck,
  Download,
  Calendar,
  AlertCircle,
  Search,
  Filter,
  ChevronLeft,
  ChevronRight,
  Edit3,
  X,
  CheckCircle2,
  ShieldAlert,
  Printer,
  Phone,
  ShieldCheck,
  ClipboardCheck,
} from 'lucide-react'
import {
  formatTimeInSchoolZone,
  computeShiftDurationMinutes,
  formatShiftDuration,
  type StudentAttendanceRow,
  type StaffTimeEntryRow,
} from '@/lib/attendance-timeclock'
import {
  calculateEmergencyHeadcount,
  isStaleShift,
  suggestShiftEndTime,
} from '@/lib/operator-actions'
import { useToast } from '@/components/ui/ToastProvider'
import {
  filterAttendanceRoster,
  type AttendanceRosterFilter,
} from '@/lib/ux-enhancements'
import {
  getStudentAdvanceNoticeForDate,
  type AdvanceAbsence,
} from '@/lib/advance-absences'
import { AdvanceNoticeBadge } from '@/components/attendance/AdvanceNoticeBadge'
import { PickupsDialog } from '@/components/attendance/PickupsDialog'
import { AttendanceHealthAlerts } from '@/components/attendance/AttendanceHealthAlerts'
import { FastCheckInModal } from '@/components/attendance/FastCheckInModal'
import type { ModuleVisibility } from '@/lib/modules'

type Student = {
  id: string
  first_name: string
  last_name: string
  grade_level?: string | null
  status?: string | null
  primary_guardian_name?: string | null
  primary_guardian_phone?: string | null
  secondary_guardian_name?: string | null
  secondary_guardian_phone?: string | null
  pickup_guardian?: string | null
  pickup_people?: Array<{ name: string; relationship?: string; phone?: string }>
  emergency_contacts?: Array<{ name: string; relationship?: string; phone: string }>
  allergies?: string | null
  medical_notes?: string | null
  medicalNotes?: string | null
  special_considerations?: string | null
  carries_epipen?: boolean | null
  carriesEpipen?: boolean | null
  epipen_location?: string | null
  epipenLocation?: string | null
  notes?: string | null
}

type SchoolClass = {
  id: string
  name: string
  student_ids: string[]
}

type StaffMember = {
  id: string
  name: string | null
  email: string
  role?: string
  status: string
}

export default function AttendanceTimeclockClient({
  schoolName,
  timeZone,
  today,
  initialDate,
  initialTab,
  students,
  classes,
  staff,
  initialAttendance,
  initialStaffEntries,
  initialOpenEntries,
  initialAdvanceNotices = [],
  initialShowHeadcount = false,
  moduleVisibility,
}: {
  schoolId: string
  schoolName: string
  timeZone: string
  today: string
  initialDate: string
  initialTab: 'students' | 'staff'
  students: Student[]
  classes: SchoolClass[]
  staff: StaffMember[]
  initialAttendance: StudentAttendanceRow[]
  initialStaffEntries: StaffTimeEntryRow[]
  initialOpenEntries: StaffTimeEntryRow[]
  initialAdvanceNotices?: AdvanceAbsence[]
  initialShowHeadcount?: boolean
  moduleVisibility?: ModuleVisibility
}) {
  const [activeTab, setActiveTab] = useState<'students' | 'staff'>(initialTab)
  const [currentDate, setCurrentDate] = useState<string>(initialDate)
  const [attendance, setAttendance] = useState<StudentAttendanceRow[]>(initialAttendance)
  const [advanceNotices, setAdvanceNotices] = useState<AdvanceAbsence[]>(initialAdvanceNotices)
  const [pickupsFor, setPickupsFor] = useState<Student | null>(null)
  const [staffEntries, setStaffEntries] = useState<StaffTimeEntryRow[]>(initialStaffEntries)
  const [openEntries, setOpenEntries] = useState<StaffTimeEntryRow[]>(initialOpenEntries)

  const { toast } = useToast()
  const [rosterFilter, setRosterFilter] = useState<AttendanceRosterFilter>('all')

  const [searchQuery, setSearchQuery] = useState('')
  const [selectedClassId, setSelectedClassId] = useState<string>('all')
  const [isPending, startTransition] = useTransition()
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Emergency Headcount & Evacuation Roll Call state
  const isHealthSafetyActive = moduleVisibility?.health_safety !== false
  const [showHeadcountModal, setShowHeadcountModal] = useState(isHealthSafetyActive && initialShowHeadcount)

  // Morning Fast Check-In state
  const [showFastCheckInModal, setShowFastCheckInModal] = useState(false)

  // Fast Roster Batch Check-In state
  const [showBatchCheckInModal, setShowBatchCheckInModal] = useState(false)

  // Door-Side Guardian Emergency Quick-Card state
  const [emergencyStudent, setEmergencyStudent] = useState<Student | null>(null)

  // Stale shift 1-tap close state
  const [staleShiftToClose, setStaleShiftToClose] = useState<{
    id: string
    name: string
    clock_in_at: string
    suggestedOut: string
  } | null>(null)
  const [closeShiftTime, setCloseShiftTime] = useState('')
  const [closeShiftNote, setCloseShiftNote] = useState('Operator shift close (stale shift auto-reconciliation)')

  // Check URL query param ?view=headcount on mount
  useEffect(() => {
    if (typeof window !== 'undefined' && isHealthSafetyActive) {
      const params = new URLSearchParams(window.location.search)
      if (params.get('view') === 'headcount') {
        setShowHeadcountModal(true)
      }
    }
  }, [isHealthSafetyActive])

  // Modal for editing staff time entry
  const [editingEntry, setEditingEntry] = useState<StaffTimeEntryRow | null>(null)
  const [editInDate, setEditInDate] = useState('')
  const [editOutDate, setEditOutDate] = useState('')
  const [editNote, setEditNote] = useState('')
  const [editError, setEditError] = useState<string | null>(null)

  // Export date range state
  const [exportRange, setExportRange] = useState({ from: currentDate, to: currentDate })
  const [showExportModal, setShowExportModal] = useState(false)

  // Map student_id -> attendance row
  const attendanceMap = useMemo(() => {
    const map = new Map<string, StudentAttendanceRow>()
    for (const row of attendance) {
      map.set(row.student_id, row)
    }
    return map
  }, [attendance])

  // Map staff_member_id -> open entry
  const openEntryMap = useMemo(() => {
    const map = new Map<string, StaffTimeEntryRow>()
    for (const row of openEntries) {
      map.set(row.staff_member_id, row)
    }
    return map
  }, [openEntries])

  // Map student_id -> class names
  const studentClassesMap = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const c of classes) {
      for (const sId of c.student_ids || []) {
        const list = map.get(sId) || []
        list.push(c.name)
        map.set(sId, list)
      }
    }
    return map
  }, [classes])

  // Filter students by search and class
  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const fullName = `${s.first_name} ${s.last_name}`.toLowerCase()
      const matchesSearch = fullName.includes(searchQuery.toLowerCase())
      if (!matchesSearch) return false

      if (selectedClassId === 'all') return true
      const targetClass = classes.find((c) => c.id === selectedClassId)
      return targetClass ? targetClass.student_ids?.includes(s.id) : true
    })
  }, [students, searchQuery, selectedClassId, classes])

  // Filter students by door check-in status (all / present / absent / checked_out)
  const rosterStudents = useMemo(() => {
    return filterAttendanceRoster(filteredStudents, rosterFilter, attendanceMap)
  }, [filteredStudents, rosterFilter, attendanceMap])

  // Student Attendance Statistics
  const studentStats = useMemo(() => {
    let checkedIn = 0
    let checkedOut = 0
    for (const s of students) {
      const row = attendanceMap.get(s.id)
      if (row?.check_out_at) {
        checkedOut += 1
      } else if (row?.check_in_at) {
        checkedIn += 1
      }
    }
    const notArrived = students.length - checkedIn - checkedOut
    return {
      total: students.length,
      checkedIn,
      checkedOut,
      notArrived: Math.max(0, notArrived),
    }
  }, [students, attendanceMap])

  // Students enriched with class name for emergency headcount
  const studentsWithClasses = useMemo(() => {
    return students.map((s) => ({
      ...s,
      className: studentClassesMap.get(s.id)?.[0] || 'Unassigned',
    }))
  }, [students, studentClassesMap])

  // Active Emergency Headcount & Evacuation Roll Call Data
  const emergencyHeadcount = useMemo(() => {
    return calculateEmergencyHeadcount(studentsWithClasses, attendance, openEntries, staff)
  }, [studentsWithClasses, attendance, openEntries, staff])

  // Visible students who are not yet checked in
  const notCheckedInVisibleStudents = useMemo(() => {
    return filteredStudents.filter((s) => !attendanceMap.get(s.id)?.check_in_at)
  }, [filteredStudents, attendanceMap])

  // Switch Date
  const handleDateChange = async (newDate: string) => {
    setCurrentDate(newDate)
    setActionMessage(null)
    startTransition(async () => {
      try {
        const [attRes, timeRes] = await Promise.all([
          fetch(`/api/attendance?date=${newDate}`),
          fetch(`/api/time-clock?from=${newDate}&to=${newDate}`),
        ])
        if (attRes.ok) {
          const attJson = await attRes.json()
          setAttendance(attJson.attendance || [])
          setAdvanceNotices(attJson.advance_notices || [])
        }
        if (timeRes.ok) {
          const timeJson = await timeRes.json()
          setStaffEntries(timeJson.entries || [])
          setOpenEntries(timeJson.open_entries || [])
        }
      } catch {
        setActionMessage({ type: 'error', text: 'Failed to load records for selected date.' })
      }
    })
  }

  const shiftDate = (deltaDays: number) => {
    const d = new Date(`${currentDate}T12:00:00Z`)
    d.setDate(d.getDate() + deltaDays)
    const yyyy = d.getFullYear()
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    const dd = String(d.getDate()).padStart(2, '0')
    handleDateChange(`${yyyy}-${mm}-${dd}`)
  }

  // Student 1-Tap Check-In / Check-Out
  const handleStudentCheck = async (studentId: string, direction: 'in' | 'out') => {
    setActionMessage(null)
    const targetStudent = students.find((s) => s.id === studentId)
    const studentName = targetStudent
      ? `${targetStudent.first_name} ${targetStudent.last_name}`
      : 'Student'

    startTransition(async () => {
      try {
        const res = await fetch('/api/attendance/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            student_id: studentId,
            direction,
            date: currentDate,
          }),
        })

        const data = await res.json()
        if (!res.ok) {
          const err = data.error || 'Failed to record check.'
          setActionMessage({ type: 'error', text: err })
          toast({ title: 'Attendance Error', description: err, type: 'error' })
          return
        }

        if (data.record) {
          setAttendance((prev) => {
            const next = prev.filter((r) => r.student_id !== studentId)
            return [...next, data.record]
          })
          setActionMessage({
            type: 'success',
            text: `Recorded check-${direction} successfully.`,
          })
          if (direction === 'in') {
            toast({
              title: 'Student Checked In',
              description: `${studentName} marked present on campus.`,
              type: 'success',
            })
          } else {
            toast({
              title: 'Student Checked Out',
              description: `${studentName} marked departed.`,
              type: 'info',
            })
          }
        }
      } catch {
        const err = 'Network error recording check.'
        setActionMessage({ type: 'error', text: err })
        toast({ title: 'Network Error', description: err, type: 'error' })
      }
    })
  }

  // Fast Roster Batch Check-In
  const handleBatchCheckInStudents = async (studentIds: string[]) => {
    if (!studentIds || studentIds.length === 0) return
    setActionMessage(null)
    startTransition(async () => {
      try {
        const res = await fetch('/api/attendance/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            student_ids: studentIds,
            direction: 'in',
            date: currentDate,
          }),
        })

        const data = await res.json()
        if (!res.ok) {
          const err = data.error || 'Failed to check in batch.'
          setActionMessage({ type: 'error', text: err })
          toast({ title: 'Batch Check-In Error', description: err, type: 'error' })
          return
        }

        if (data.records && Array.isArray(data.records)) {
          setAttendance((prev) => {
            const updatedIds = new Set(data.records.map((r: StudentAttendanceRow) => r.student_id))
            const remaining = prev.filter((r) => !updatedIds.has(r.student_id))
            return [...remaining, ...data.records]
          })
          setActionMessage({
            type: 'success',
            text: `Checked in ${data.records.length} students successfully.`,
          })
          toast({
            title: 'Batch Check-In Complete',
            description: `Checked in ${data.records.length} students`,
            type: 'success',
          })
        }
        setShowBatchCheckInModal(false)
      } catch {
        const err = 'Network error during batch check-in.'
        setActionMessage({ type: 'error', text: err })
        toast({ title: 'Network Error', description: err, type: 'error' })
      }
    })
  }

  const handleBatchCheckIn = async () => {
    if (notCheckedInVisibleStudents.length === 0) return
    await handleBatchCheckInStudents(notCheckedInVisibleStudents.map((s) => s.id))
  }

  // 1-Tap Operator Stale Shift Closure
  const handleConfirmCloseStaleShift = async () => {
    if (!staleShiftToClose) return
    const clockOutIso = closeShiftTime ? new Date(closeShiftTime).toISOString() : new Date().toISOString()
    const guideName = staleShiftToClose.name || 'Guide'

    startTransition(async () => {
      try {
        const res = await fetch(`/api/time-clock/${staleShiftToClose.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clock_out_at: clockOutIso,
            note: closeShiftNote.trim() || 'Stale shift closed by operator',
          }),
        })

        const data = await res.json()
        if (!res.ok) {
          const err = data.error || 'Failed to close stale shift.'
          setActionMessage({ type: 'error', text: err })
          toast({ title: 'Shift Closure Error', description: err, type: 'error' })
          return
        }

        setOpenEntries((prev) => prev.filter((e) => e.id !== staleShiftToClose.id))
        setStaffEntries((prev) =>
          prev.map((e) => (e.id === staleShiftToClose.id ? (data.entry as StaffTimeEntryRow) : e)),
        )
        setStaleShiftToClose(null)
        setActionMessage({ type: 'success', text: `Closed shift for ${guideName}.` })
        toast({
          title: 'Stale Shift Closed',
          description: `Closed shift for ${guideName}`,
          type: 'info',
        })
      } catch {
        const err = 'Network error closing shift.'
        setActionMessage({ type: 'error', text: err })
        toast({ title: 'Network Error', description: err, type: 'error' })
      }
    })
  }

  // Staff 1-Tap Clock-In / Clock-Out
  const handleStaffClock = async (staffMemberId: string, direction: 'in' | 'out') => {
    setActionMessage(null)
    const targetStaff = staff.find((s) => s.id === staffMemberId)
    const staffName = targetStaff?.name || 'Staff'

    startTransition(async () => {
      try {
        const res = await fetch('/api/time-clock', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            staff_member_id: staffMemberId,
            direction,
          }),
        })

        const data = await res.json()
        if (!res.ok) {
          const err = data.error || 'Failed to update time clock.'
          setActionMessage({ type: 'error', text: err })
          toast({ title: 'Time Clock Error', description: err, type: 'error' })
          return
        }

        // Refresh time entries for current date
        const refreshRes = await fetch(`/api/time-clock?from=${currentDate}&to=${currentDate}`)
        if (refreshRes.ok) {
          const refreshJson = await refreshRes.json()
          setStaffEntries(refreshJson.entries || [])
          setOpenEntries(refreshJson.open_entries || [])
        }

        setActionMessage({
          type: 'success',
          text: `Staff clocked ${direction} successfully.`,
        })
        if (direction === 'in') {
          toast({
            title: 'Staff Clocked In',
            description: `${staffName} clocked in for today's shift.`,
            type: 'success',
          })
        } else {
          toast({
            title: 'Staff Clocked Out',
            description: `${staffName} clocked out. Shift logged.`,
            type: 'info',
          })
        }
      } catch {
        const err = 'Network error updating time clock.'
        setActionMessage({ type: 'error', text: err })
        toast({ title: 'Network Error', description: err, type: 'error' })
      }
    })
  }

  // Open Edit Modal for Staff Time Entry
  const openEditModal = (entry: StaffTimeEntryRow) => {
    setEditingEntry(entry)
    setEditInDate(entry.clock_in_at ? new Date(entry.clock_in_at).toISOString().slice(0, 16) : '')
    setEditOutDate(entry.clock_out_at ? new Date(entry.clock_out_at).toISOString().slice(0, 16) : '')
    setEditNote(entry.note || '')
    setEditError(null)
  }

  // Save Staff Time Entry Correction
  const handleSaveCorrection = async () => {
    if (!editingEntry?.id) return
    setEditError(null)

    const clockInIso = editInDate ? new Date(editInDate).toISOString() : ''
    const clockOutIso = editOutDate ? new Date(editOutDate).toISOString() : null

    if (!clockInIso) {
      setEditError('Clock-in time is required.')
      return
    }

    if (clockOutIso && new Date(clockOutIso).getTime() < new Date(clockInIso).getTime()) {
      setEditError('Clock-out time cannot be earlier than clock-in time.')
      return
    }

    startTransition(async () => {
      try {
        const res = await fetch(`/api/time-clock/${editingEntry.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clock_in_at: clockInIso,
            clock_out_at: clockOutIso,
            note: editNote.trim() || null,
          }),
        })

        const data = await res.json()
        if (!res.ok) {
          setEditError(data.error || 'Failed to save correction.')
          return
        }

        // Update local entries
        setStaffEntries((prev) =>
          prev.map((e) => (e.id === editingEntry.id ? (data.entry as StaffTimeEntryRow) : e)),
        )

        // If shift was closed or updated, update open entries
        if (clockOutIso) {
          setOpenEntries((prev) => prev.filter((e) => e.id !== editingEntry.id))
        }

        setEditingEntry(null)
        setActionMessage({ type: 'success', text: 'Time entry corrected successfully.' })
      } catch {
        setEditError('Network error saving correction.')
      }
    })
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-[var(--navy)]">Door Tablet & Attendance</h1>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {schoolName || 'School'}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Timestamped arrivals, departures, and staff time clock in {timeZone}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowFastCheckInModal(true)}
            className="flex items-center gap-2 border-2 border-[var(--navy)] bg-[var(--navy)] rounded-[7px] px-3.5 py-2 text-sm font-bold text-white shadow-2xs hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_var(--navy)] active:translate-x-0 active:translate-y-0 transition-all"
          >
            <span>⚡ Fast Check-In</span>
            {studentStats.notArrived > 0 && (
              <span className="text-xs font-bold text-emerald-300">
                ({studentStats.notArrived} pending)
              </span>
            )}
          </button>

          {/* Tab Switcher */}
          <div className="flex items-center gap-1 rounded-[7px] border border-[var(--line)] bg-slate-100 p-1">
          <button
            onClick={() => {
              setActiveTab('students')
              setActionMessage(null)
            }}
            className={`flex items-center gap-2 rounded-[5px] px-3.5 py-1.5 text-sm font-bold transition ${
              activeTab === 'students'
                ? 'bg-white text-[var(--navy)] border border-slate-200 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck className="h-4 w-4" />
            Student Check-In
          </button>
          <button
            onClick={() => {
              setActiveTab('staff')
              setActionMessage(null)
            }}
            className={`flex items-center gap-2 rounded-[5px] px-3.5 py-1.5 text-sm font-bold transition ${
              activeTab === 'staff'
                ? 'bg-white text-[var(--navy)] border border-slate-200 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="h-4 w-4" />
            Staff Time Clock
            {openEntries.length > 0 && (
              <span className="ml-1 text-xs font-bold text-emerald-600">
                ({openEntries.length})
              </span>
            )}
          </button>
        </div>
      </div>
      </div>

      {/* Action Notice */}
      {actionMessage && (
        <div
          className={`flex items-center justify-between rounded-lg p-3 text-sm font-medium ${
            actionMessage.type === 'success'
              ? 'bg-emerald-50 text-[var(--emerald-dark)] border border-emerald-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionMessage.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <AlertCircle className="h-4 w-4" />
            )}
            <span>{actionMessage.text}</span>
          </div>
          <button onClick={() => setActionMessage(null)} className="text-slate-400 hover:text-slate-600">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Date & Filter Navigation Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[var(--line)] bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => shiftDate(-1)}
            disabled={isPending}
            className="rounded-lg border border-[var(--line)] p-2 hover:bg-slate-50 disabled:opacity-50"
            title="Previous Day"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-slate-400" />
            <input
              type="date"
              value={currentDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-sm font-semibold text-[var(--navy)] focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
            />
          </div>
          <button
            onClick={() => shiftDate(1)}
            disabled={isPending}
            className="rounded-lg border border-[var(--line)] p-2 hover:bg-slate-50 disabled:opacity-50"
            title="Next Day"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          {currentDate !== today && (
            <button
              onClick={() => handleDateChange(today)}
              className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
            >
              Today
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isHealthSafetyActive && (
            <button
              onClick={() => setShowHeadcountModal(true)}
              className="flex items-center gap-1.5 border border-[var(--line)] bg-white text-slate-600 hover:text-[var(--navy)] text-xs font-medium px-3 py-1.5 rounded-lg shadow-sm transition-colors"
              title="State licensing roll call & emergency safety manifest"
            >
              <ClipboardCheck className="h-3.5 w-3.5 text-slate-400" />
              <span>Safety Manifest</span>
              <span className="text-[11px] font-semibold text-slate-400">
                ({emergencyHeadcount.totalCount})
              </span>
            </button>
          )}

          <button
            onClick={() => {
              setExportRange({ from: currentDate, to: currentDate })
              setShowExportModal(true)
            }}
            className="flex items-center gap-2 border-2 border-[var(--navy)] bg-white rounded-[7px] px-3.5 py-1.5 text-sm font-bold text-[var(--navy)] shadow-2xs hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_var(--navy)] active:translate-x-0 active:translate-y-0 transition-all"
          >
            <Download className="h-4 w-4 text-[var(--navy)]" />
            Export CSV
          </button>
        </div>
      </div>

      {/* TAB 1: Student Check-In / Out */}
      {activeTab === 'students' && (
        <div className="space-y-6">
          {/* Quick Attendance Counters */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--line)] bg-white p-4">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Active</span>
              <p className="mt-1 text-2xl font-bold text-[var(--navy)]">{studentStats.total}</p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
              <span className="text-xs font-semibold text-[var(--emerald-dark)] uppercase tracking-wider">Checked In</span>
              <p className="mt-1 text-2xl font-bold text-[var(--emerald-dark)]">{studentStats.checkedIn}</p>
            </div>
            <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4">
              <span className="text-xs font-semibold text-sky-800 uppercase tracking-wider">Checked Out</span>
              <p className="mt-1 text-2xl font-bold text-sky-900">{studentStats.checkedOut}</p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
              <span className="text-xs font-semibold text-amber-800 uppercase tracking-wider">Not Arrived</span>
              <p className="mt-1 text-2xl font-bold text-amber-900">{studentStats.notArrived}</p>
            </div>
          </div>

          {/* Search and Class Filter */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search students by name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-[var(--line)] bg-white py-2 pl-9 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Filter className="h-4 w-4 text-slate-400" />
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
              >
                <option value="all">All Classes ({students.length})</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.student_ids?.length || 0})
                  </option>
                ))}
              </select>

              <select
                value={rosterFilter}
                onChange={(e) => setRosterFilter(e.target.value as AttendanceRosterFilter)}
                className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
              >
                <option value="all">All Statuses ({studentStats.total})</option>
                <option value="present">On Site ({studentStats.checkedIn})</option>
                <option value="absent">Not Checked In ({studentStats.notArrived})</option>
                <option value="checked_out">Checked Out ({studentStats.checkedOut})</option>
              </select>

              <button
                type="button"
                onClick={() => setShowFastCheckInModal(true)}
                className="flex items-center gap-1.5 border-2 border-[var(--navy)] bg-[var(--navy)] rounded-[7px] px-3.5 py-2 text-sm font-bold text-white shadow-2xs hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_var(--navy)] active:translate-x-0 active:translate-y-0 transition-all shrink-0"
              >
                <span>⚡ Fast Check-In</span>
              </button>

              {notCheckedInVisibleStudents.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowBatchCheckInModal(true)}
                  disabled={isPending}
                  className="flex items-center gap-1.5 border-2 border-[var(--navy)] bg-[var(--emerald)] rounded-[7px] px-3.5 py-2 text-sm font-bold text-white shadow-2xs hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_var(--navy)] active:translate-x-0 active:translate-y-0 transition-all disabled:opacity-50 shrink-0"
                >
                  <UserCheck className="h-4 w-4" />
                  <span>Check In All Visible ({notCheckedInVisibleStudents.length})</span>
                </button>
              )}
            </div>
          </div>

          {/* Roster Cards / Table (1-Tap Big Touch Targets for Classroom Door Tablet) */}
          <div className="overflow-hidden rounded-[12px] border border-[var(--line)] bg-white shadow-xs">
            <div className="divide-y divide-[var(--line)]">
              {rosterStudents.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No students found matching your search or filter.
                </div>
              ) : (
                rosterStudents.map((student) => {
                  const att = attendanceMap.get(student.id)
                  const checkInTime = att?.check_in_at
                    ? formatTimeInSchoolZone(att.check_in_at, timeZone)
                    : null
                  const checkOutTime = att?.check_out_at
                    ? formatTimeInSchoolZone(att.check_out_at, timeZone)
                    : null
                  const isCheckedIn = Boolean(att?.check_in_at && !att?.check_out_at)
                  const isCheckedOut = Boolean(att?.check_out_at)
                  const classNames = studentClassesMap.get(student.id) || []
                  const notice = getStudentAdvanceNoticeForDate(advanceNotices, student.id, currentDate)
                  const initials = `${student.first_name?.[0] || ''}${student.last_name?.[0] || ''}`.toUpperCase()

                  return (
                    <div
                      key={student.id}
                      className="flex flex-col gap-4 p-4 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                    >
                      {/* Learner Info */}
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        <div className="w-8 h-8 rounded-[6px] border border-slate-200 bg-slate-100 text-slate-800 font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                          {initials}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                            <h3 className="font-bold text-[var(--navy)] text-base">
                              {student.last_name}, {student.first_name}
                            </h3>
                            {isCheckedOut ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                                <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                                Departed {checkOutTime}
                              </span>
                            ) : isCheckedIn ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                Arrived {checkInTime}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                Not Arrived
                              </span>
                            )}

                            {notice && <AdvanceNoticeBadge notice={notice} />}
                            {isHealthSafetyActive && <AttendanceHealthAlerts student={student} />}
                            {moduleVisibility?.daily_care && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                                🍼 Daily Care
                              </span>
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            {student.grade_level && <span>Grade {student.grade_level}</span>}
                            {classNames.length > 0 && (
                              <>
                                <span>·</span>
                                <span>{classNames.join(', ')}</span>
                              </>
                            )}
                            {att?.notes && (
                              <>
                                <span>·</span>
                                <span className="italic text-slate-600">{att.notes}</span>
                              </>
                            )}
                            {isHealthSafetyActive && (
                              <>
                                {(student.grade_level || classNames.length > 0 || att?.notes) && (
                                  <span>·</span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setEmergencyStudent(student)}
                                  title="Door-side emergency contact & authorized pickup quick-card"
                                  className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--line)] bg-white px-2 py-0.5 text-xs font-semibold text-slate-700 hover:border-[var(--navy)] hover:text-[var(--navy)] transition shadow-2xs"
                                >
                                  <Phone className="h-3 w-3 text-slate-500" />
                                  <span>Contacts & Pickup</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Big Touch-Friendly Door Tablet Action Buttons */}
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          onClick={() => handleStudentCheck(student.id, 'in')}
                          disabled={isPending}
                          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-[7px] border-2 border-[var(--navy)] font-bold px-5 py-2 text-sm shadow-2xs hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_var(--navy)] active:translate-x-0 active:translate-y-0 transition-all disabled:opacity-50 ${
                            isCheckedIn
                              ? 'bg-emerald-50 text-[var(--emerald-dark)] hover:bg-emerald-100'
                              : 'bg-[var(--emerald)] text-white hover:bg-[var(--emerald-dark)]'
                          }`}
                        >
                          <LogIn className="h-4 w-4" />
                          {isCheckedIn ? 'Arrived (Re-stamp)' : 'Check In'}
                        </button>

                        <button
                          onClick={() => handleStudentCheck(student.id, 'out')}
                          disabled={isPending || (!att?.check_in_at && !isCheckedIn)}
                          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-[7px] border-2 border-[var(--navy)] font-bold px-5 py-2 text-sm shadow-2xs hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_var(--navy)] active:translate-x-0 active:translate-y-0 transition-all disabled:opacity-40 ${
                            isCheckedOut
                              ? 'bg-slate-100 text-slate-800'
                              : 'bg-white text-[var(--navy)] hover:bg-slate-100'
                          }`}
                        >
                          <LogOut className="h-4 w-4" />
                          {isCheckedOut ? 'Departed (Re-stamp)' : 'Check Out'}
                        </button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Staff Time Clock */}
      {activeTab === 'staff' && (
        <div className="space-y-6">
          {/* Active Staff "On the Clock Now" Banner */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-[var(--emerald-dark)]" />
                <h2 className="text-base font-bold text-[var(--navy)]">On the Clock Now</h2>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {openEntries.length} Active
              </span>
            </div>

            {openEntries.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">
                No staff members currently clocked in.
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {openEntries.map((entry) => {
                  const inTime = formatTimeInSchoolZone(entry.clock_in_at, timeZone)
                  const mins = computeShiftDurationMinutes(entry.clock_in_at, new Date().toISOString())
                  const duration = formatShiftDuration(mins)
                  const stale = isStaleShift(entry.clock_in_at, 10)

                  return (
                    <div
                      key={entry.id}
                      className={`flex items-center justify-between rounded-lg border p-3 shadow-xs ${
                        stale ? 'border-amber-300 bg-amber-50/60' : 'border-emerald-300 bg-white'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-semibold text-[var(--navy)]">
                            {entry.staff_members?.name || entry.staff_members?.email || 'Staff Member'}
                          </p>
                          {stale && (
                            <span className="rounded bg-amber-200 px-1.5 py-0.2 text-[10px] font-bold text-amber-900 border border-amber-300">
                              Stale Shift (&gt;10 hrs)
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          Since {inTime} ({duration})
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {stale && (
                          <button
                            onClick={() => {
                              const suggested = suggestShiftEndTime(entry.clock_in_at)
                              setStaleShiftToClose({
                                id: entry.id || '',
                                name: entry.staff_members?.name || entry.staff_members?.email || 'Staff',
                                clock_in_at: entry.clock_in_at,
                                suggestedOut: suggested,
                              })
                              setCloseShiftTime(suggested.slice(0, 16))
                              setCloseShiftNote('Operator closed stale shift (>10 hrs open)')
                            }}
                            className="rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700 active:scale-95"
                          >
                            Close Shift
                          </button>
                        )}
                        <button
                          onClick={() => handleStaffClock(entry.staff_member_id, 'out')}
                          disabled={isPending}
                          className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700 active:scale-95"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          Clock Out
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Staff Roster Quick Clock In / Out */}
          <div className="rounded-xl border border-[var(--line)] bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-[var(--navy)] mb-4">Staff Member Clock Actions</h2>
            <div className="divide-y divide-[var(--line)]">
              {staff.map((member) => {
                const openShift = openEntryMap.get(member.id)
                const isOnClock = Boolean(openShift)

                return (
                  <div
                    key={member.id}
                    className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">{member.name || member.email}</span>
                        {isOnClock ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            On Clock
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                            <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                            Off Clock
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">{member.email}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      {isOnClock ? (
                        <button
                          onClick={() => handleStaffClock(member.id, 'out')}
                          disabled={isPending}
                          className="flex min-h-[40px] items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
                        >
                          <LogOut className="h-4 w-4" />
                          Clock Out
                        </button>
                      ) : (
                        <button
                          onClick={() => handleStaffClock(member.id, 'in')}
                          disabled={isPending}
                          className="flex min-h-[40px] items-center gap-2 rounded-lg bg-[var(--emerald)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--emerald-dark)]"
                        >
                          <LogIn className="h-4 w-4" />
                          Clock In
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Today's Shift Log Table with Inline Operator Corrections */}
          <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-white shadow-sm">
            <div className="border-b border-[var(--line)] bg-slate-50 px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-[var(--navy)]">Shifts for {currentDate}</h3>
                <p className="text-xs text-slate-500">
                  Full shift logs with operator audit tracking.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--line)] bg-slate-50/50 text-xs font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-5 py-3">Staff Member</th>
                    <th className="px-4 py-3">Clock In</th>
                    <th className="px-4 py-3">Clock Out</th>
                    <th className="px-4 py-3">Duration</th>
                    <th className="px-4 py-3">Notes</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {staffEntries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-sm text-slate-500">
                        No time clock entries recorded for this date.
                      </td>
                    </tr>
                  ) : (
                    staffEntries.map((entry) => {
                      const inTime = formatTimeInSchoolZone(entry.clock_in_at, timeZone)
                      const outTime = entry.clock_out_at
                        ? formatTimeInSchoolZone(entry.clock_out_at, timeZone)
                        : 'Active Shift'
                      const mins = computeShiftDurationMinutes(entry.clock_in_at, entry.clock_out_at)
                      const duration = formatShiftDuration(mins)
                      const wasEdited = Boolean(entry.edited_at)

                      const isStale = !entry.clock_out_at && isStaleShift(entry.clock_in_at, 10)

                      return (
                        <tr key={entry.id} className="hover:bg-slate-50">
                          <td className="px-5 py-3.5 font-medium text-slate-900">
                            {entry.staff_members?.name || entry.staff_members?.email || 'Staff'}
                          </td>
                          <td className="px-4 py-3.5 text-slate-700">{inTime}</td>
                          <td className="px-4 py-3.5">
                            {entry.clock_out_at ? (
                              <span className="text-slate-700">{outTime}</span>
                            ) : (
                              <div className="flex flex-col gap-1">
                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                  In Progress
                                </span>
                                {isStale && (
                                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-300 inline-block w-fit">
                                    Stale Shift (&gt;10 hrs)
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-slate-800">{duration}</td>
                          <td className="px-4 py-3.5 text-xs text-slate-500">
                            <div className="flex items-center gap-1.5">
                              {entry.note || '—'}
                              {wasEdited && (
                                <span
                                  title={`Edited by operator at ${entry.edited_at}`}
                                  className="rounded bg-amber-100 px-1.5 py-0.2 text-[10px] font-bold text-amber-800"
                                >
                                  Edited
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {isStale && (
                                <button
                                  onClick={() => {
                                    const suggested = suggestShiftEndTime(entry.clock_in_at)
                                    setStaleShiftToClose({
                                      id: entry.id || '',
                                      name: entry.staff_members?.name || entry.staff_members?.email || 'Staff',
                                      clock_in_at: entry.clock_in_at,
                                      suggestedOut: suggested,
                                    })
                                    setCloseShiftTime(suggested.slice(0, 16))
                                    setCloseShiftNote('Operator closed stale shift (>10 hrs open)')
                                  }}
                                  className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-200 transition"
                                >
                                  Close
                                </button>
                              )}
                              <button
                                onClick={() => openEditModal(entry)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[var(--navy)]"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Edit
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Operator Time Entry Correction Modal */}
      {editingEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-4">
              <h3 className="font-bold text-[var(--navy)] text-base">Edit Time Clock Entry</h3>
              <button onClick={() => setEditingEntry(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            {editError && (
              <div className="mt-4 rounded-lg bg-red-50 p-3 text-xs font-medium text-red-700">
                {editError}
              </div>
            )}

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Staff Member
                </label>
                <p className="text-sm font-medium text-slate-900">
                  {editingEntry.staff_members?.name || editingEntry.staff_members?.email || 'Staff'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Clock In Time (Local)
                </label>
                <input
                  type="datetime-local"
                  value={editInDate}
                  onChange={(e) => setEditInDate(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Clock Out Time (Local, leave blank if open shift)
                </label>
                <input
                  type="datetime-local"
                  value={editOutDate}
                  onChange={(e) => setEditOutDate(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Correction Note (Reason)
                </label>
                <textarea
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="e.g. Staff forgot to clock out at departure"
                  rows={2}
                  className="w-full rounded-lg border border-[var(--line)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3 border-t border-[var(--line)] pt-4">
              <button
                onClick={() => setEditingEntry(null)}
                className="rounded-lg border border-[var(--line)] px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveCorrection}
                disabled={isPending}
                className="rounded-lg bg-[var(--emerald)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--emerald-dark)] disabled:opacity-50"
              >
                Save Correction
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CSV Export Dialog */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-4">
              <h3 className="font-bold text-[var(--navy)] text-base">
                Export {activeTab === 'students' ? 'Student Attendance' : 'Staff Hours'} CSV
              </h3>
              <button onClick={() => setShowExportModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <p className="text-xs text-slate-500">
                Generates an RFC-4180 CSV with timestamps rendered in {timeZone}.
              </p>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  value={exportRange.from}
                  onChange={(e) => setExportRange((prev) => ({ ...prev, from: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--line)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  To Date
                </label>
                <input
                  type="date"
                  value={exportRange.to}
                  onChange={(e) => setExportRange((prev) => ({ ...prev, to: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--line)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3 border-t border-[var(--line)] pt-4">
              <button
                onClick={() => setShowExportModal(false)}
                className="rounded-lg border border-[var(--line)] px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <a
                href={`/api/attendance/export?kind=${activeTab === 'students' ? 'students' : 'staff'}&from=${exportRange.from}&to=${exportRange.to}`}
                onClick={() => setShowExportModal(false)}
                download
                className="flex items-center gap-2 rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                <Download className="h-4 w-4" />
                Download CSV
              </a>
            </div>
          </div>
        </div>
      )}

      {/* 1. Emergency Headcount / Evacuation Roll Call Modal */}
      {showHeadcountModal && isHealthSafetyActive && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-2 sm:p-4 overflow-y-auto">
          <style>{`
            @media print {
              body * {
                visibility: hidden !important;
              }
              #evacuation-roll-call-print, #evacuation-roll-call-print * {
                visibility: visible !important;
              }
              #evacuation-roll-call-print {
                position: fixed !important;
                left: 0 !important;
                top: 0 !important;
                width: 100vw !important;
                min-height: 100vh !important;
                background: white !important;
                color: black !important;
                padding: 24px !important;
                margin: 0 !important;
                z-index: 99999 !important;
              }
              .no-print {
                display: none !important;
              }
            }
          `}</style>
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div id="evacuation-roll-call-print" className="space-y-6">
              {/* Modal Top Bar */}
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-6 w-6 text-red-600" />
                  <div>
                    <h2 className="text-xl font-bold text-[var(--navy)]">
                      Emergency Headcount & Evacuation Roll Call
                    </h2>
                    <p className="text-xs text-slate-500">
                      Official building occupancy manifest for {schoolName} · Stamped {emergencyHeadcount.timestamp}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 no-print">
                  <button
                    onClick={() => window.print()}
                    className="flex items-center gap-1.5 rounded-lg bg-[var(--navy)] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800 transition"
                  >
                    <Printer className="h-4 w-4" />
                    Print / Export Roll Call
                  </button>
                  <button
                    onClick={() => setShowHeadcountModal(false)}
                    className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Headcount Executive Banner */}
              <div className="rounded-xl border-2 border-red-500 bg-red-50 p-4 text-red-950">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-lg font-extrabold tracking-tight">
                    🚨 {emergencyHeadcount.totalCount} humans in the building: {emergencyHeadcount.studentsOnSite.length} students, {emergencyHeadcount.staffOnSite.length} staff
                  </span>
                  <span className="rounded-md bg-red-200/80 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-red-900">
                    Live Occupancy
                  </span>
                </div>
                <p className="mt-1 text-xs text-red-800">
                  Take roll immediately at the designated assembly point. Keep this manifest with the evacuation coordinator.
                </p>
              </div>

              {/* Students on site section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-[var(--navy)] text-sm uppercase tracking-wider">
                    Students Checked In On Site ({emergencyHeadcount.studentsOnSite.length})
                  </h3>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600 uppercase">
                      <tr>
                        <th className="px-3.5 py-2.5">Learner Name</th>
                        <th className="px-3 py-2.5">Class / Grade</th>
                        <th className="px-3 py-2.5">Primary Guardian Phone</th>
                        <th className="px-3 py-2.5">Pickup Person</th>
                        <th className="px-3 py-2.5">Arrived At</th>
                        <th className="px-3 py-2.5 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {emergencyHeadcount.studentsOnSite.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-4 text-center text-slate-400">
                            No students currently checked in.
                          </td>
                        </tr>
                      ) : (
                        emergencyHeadcount.studentsOnSite.map((s) => (
                          <tr key={s.id} className="hover:bg-slate-50">
                            <td className="px-3.5 py-2.5 font-bold text-slate-900">
                              {s.last_name}, {s.first_name}
                            </td>
                            <td className="px-3 py-2.5 text-slate-600">
                              {s.className || 'General'} {s.grade_level ? `(Gr ${s.grade_level})` : ''}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-slate-800">
                              {s.primary_guardian_phone ? (
                                <a
                                  href={`tel:${s.primary_guardian_phone}`}
                                  className="text-emerald-700 hover:underline"
                                >
                                  {s.primary_guardian_phone}
                                </a>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-slate-600">
                              {s.pickup_guardian || 'Primary Guardian'}
                            </td>
                            <td className="px-3 py-2.5 text-slate-500 font-mono">
                              {s.check_in_at ? formatTimeInSchoolZone(s.check_in_at, timeZone) : 'Present'}
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <span className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-emerald-700">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                Present
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Staff on duty section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-[var(--navy)] text-sm uppercase tracking-wider">
                    Staff Guides On Duty ({emergencyHeadcount.staffOnSite.length})
                  </h3>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600 uppercase">
                      <tr>
                        <th className="px-3.5 py-2.5">Staff Member</th>
                        <th className="px-3 py-2.5">Email / Role</th>
                        <th className="px-3 py-2.5">Shift Clock In</th>
                        <th className="px-3 py-2.5 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {emergencyHeadcount.staffOnSite.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="p-4 text-center text-slate-400">
                            No staff members currently on the clock.
                          </td>
                        </tr>
                      ) : (
                        emergencyHeadcount.staffOnSite.map((st) => (
                          <tr key={st.id} className="hover:bg-slate-50">
                            <td className="px-3.5 py-2.5 font-bold text-slate-900">
                              {st.name || st.email}
                            </td>
                            <td className="px-3 py-2.5 text-slate-600">
                              {st.email} {st.role ? `· ${st.role}` : ''}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-slate-800">
                              {st.clock_in_at ? formatTimeInSchoolZone(st.clock_in_at, timeZone) : 'Active'}
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <span className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-emerald-700">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                On Duty
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Close Button on Footer */}
              <div className="flex justify-end pt-4 border-t border-slate-200 no-print">
                <button
                  onClick={() => setShowHeadcountModal(false)}
                  className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Fast Roster Batch Check-In Confirmation Modal */}
      {showBatchCheckInModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-4">
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-[var(--emerald)]" />
                <h3 className="font-bold text-[var(--navy)] text-base">
                  Batch Check-In Confirmation
                </h3>
              </div>
              <button
                onClick={() => setShowBatchCheckInModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <p className="text-sm text-slate-700">
                Check in <strong className="font-bold text-[var(--navy)]">{notCheckedInVisibleStudents.length} students</strong> as present now for <span className="font-semibold">{currentDate}</span>?
              </p>
              <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
                {notCheckedInVisibleStudents.map((s) => (
                  <div key={s.id} className="flex justify-between">
                    <span>{s.last_name}, {s.first_name}</span>
                    <span className="text-slate-400">{studentClassesMap.get(s.id)?.[0] || 'Unassigned'}</span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-500">
                This will timestamp their arrival at the current school time and mark them present on the door tablet roster.
              </p>
            </div>

            <div className="mt-6 flex justify-end gap-3 border-t border-[var(--line)] pt-4">
              <button
                onClick={() => setShowBatchCheckInModal(false)}
                className="rounded-lg border border-[var(--line)] px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={handleBatchCheckIn}
                disabled={isPending}
                className="flex items-center gap-1.5 rounded-lg bg-[var(--emerald)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--emerald-dark)] disabled:opacity-50"
              >
                <UserCheck className="h-4 w-4" />
                Confirm Check-In ({notCheckedInVisibleStudents.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. 1-Tap Operator Stale Shift Closure Modal */}
      {staleShiftToClose && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-4">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-amber-600" />
                <h3 className="font-bold text-[var(--navy)] text-base">
                  Close Stale Shift (&gt;10 hrs)
                </h3>
              </div>
              <button
                onClick={() => setStaleShiftToClose(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Staff Member
                </label>
                <p className="text-sm font-bold text-slate-900">
                  {staleShiftToClose.name}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Clocked in: {formatTimeInSchoolZone(staleShiftToClose.clock_in_at, timeZone)}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Suggested Clock-Out Time (Prefilled)
                </label>
                <input
                  type="datetime-local"
                  value={closeShiftTime}
                  onChange={(e) => setCloseShiftTime(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Defaults to 5:00 PM standard shift end or +8 hrs from clock-in. Adjust if needed.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Correction Note
                </label>
                <input
                  type="text"
                  value={closeShiftNote}
                  onChange={(e) => setCloseShiftNote(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3 border-t border-[var(--line)] pt-4">
              <button
                onClick={() => setStaleShiftToClose(null)}
                className="rounded-lg border border-[var(--line)] px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmCloseStaleShift}
                disabled={isPending}
                className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                Close Shift Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Door-Side Guardian Emergency Quick-Card Modal */}
      {emergencyStudent && isHealthSafetyActive && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-4">
              <div className="flex items-center gap-2">
                <Phone className="h-5 w-5 text-emerald-600" />
                <h3 className="font-bold text-[var(--navy)] text-base">
                  Emergency & Pickup Quick-Card
                </h3>
              </div>
              <button
                onClick={() => setEmergencyStudent(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-base font-bold text-[var(--navy)]">
                  {emergencyStudent.last_name}, {emergencyStudent.first_name}
                </p>
                <p className="text-xs text-slate-500">
                  {studentClassesMap.get(emergencyStudent.id)?.join(', ') || 'General Roster'}
                  {emergencyStudent.grade_level ? ` · Grade ${emergencyStudent.grade_level}` : ''}
                </p>
                <AttendanceHealthAlerts student={emergencyStudent} className="mt-2" />
              </div>

              {/* Primary Guardian */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    Primary Guardian
                  </span>
                  <span className="rounded bg-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">
                    Primary
                  </span>
                </div>
                <p className="font-semibold text-slate-900 text-sm">
                  {emergencyStudent.primary_guardian_name || 'Primary Guardian'}
                </p>
                {emergencyStudent.primary_guardian_phone ? (
                  <div className="pt-1">
                    <a
                      href={`tel:${emergencyStudent.primary_guardian_phone}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--emerald)] px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[var(--emerald-dark)] transition"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      Call {emergencyStudent.primary_guardian_phone}
                    </a>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 italic">No phone recorded</p>
                )}
              </div>

              {/* Secondary Guardian */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Secondary Guardian
                  </span>
                  <span className="flex items-center gap-1 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
                    <ShieldCheck className="h-3 w-3" />
                    Authorized for Pickup
                  </span>
                </div>
                <p className="font-semibold text-slate-900 text-sm">
                  {emergencyStudent.secondary_guardian_name || 'Secondary Guardian'}
                </p>
                {emergencyStudent.secondary_guardian_phone ? (
                  <div className="pt-1">
                    <a
                      href={`tel:${emergencyStudent.secondary_guardian_phone}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-200 transition"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      Call {emergencyStudent.secondary_guardian_phone}
                    </a>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 italic">No phone recorded</p>
                )}
              </div>

              {/* Pickup Guardian & Authorized Contacts */}
              {(emergencyStudent.pickup_guardian || (emergencyStudent.pickup_people && emergencyStudent.pickup_people.length > 0)) && (
                <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 text-xs">
                  <span className="font-bold text-slate-700 uppercase tracking-wider block">
                    Authorized Pickup Persons
                  </span>
                  {emergencyStudent.pickup_guardian && (
                    <div className="flex justify-between items-center text-slate-800">
                      <span className="font-medium">{emergencyStudent.pickup_guardian}</span>
                      <span className="text-slate-500 font-mono text-[11px]">Authorized</span>
                    </div>
                  )}
                  {emergencyStudent.pickup_people?.map((p, idx) => (
                    <div key={idx} className="flex justify-between items-center text-slate-800">
                      <div>
                        <span className="font-medium">{p.name}</span>
                        {p.relationship && <span className="text-slate-500 ml-1">({p.relationship})</span>}
                      </div>
                      {p.phone && (
                        <a href={`tel:${p.phone}`} className="text-emerald-700 hover:underline font-mono">
                          {p.phone}
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Emergency Contacts */}
              {emergencyStudent.emergency_contacts && emergencyStudent.emergency_contacts.length > 0 && (
                <div className="rounded-xl border border-red-200 bg-red-50/40 p-3 space-y-2 text-xs">
                  <span className="font-bold text-red-900 uppercase tracking-wider block">
                    Emergency Contacts
                  </span>
                  {emergencyStudent.emergency_contacts.map((c, idx) => (
                    <div key={idx} className="flex justify-between items-center">
                      <div>
                        <span className="font-semibold text-slate-900">{c.name}</span>
                        {c.relationship && <span className="text-slate-500 ml-1">({c.relationship})</span>}
                      </div>
                      {c.phone && (
                        <a href={`tel:${c.phone}`} className="text-red-700 hover:underline font-mono font-medium">
                          {c.phone}
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end border-t border-[var(--line)] pt-4">
              <button
                onClick={() => setEmergencyStudent(null)}
                className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200"
              >
                Close Quick-Card
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Morning Fast Check-In Modal */}
      <FastCheckInModal
        isOpen={showFastCheckInModal}
        onClose={() => setShowFastCheckInModal(false)}
        students={students}
        attendanceMap={attendanceMap}
        onCheckIn={async (studentId) => {
          await handleStudentCheck(studentId, 'in')
        }}
        onBatchCheckIn={handleBatchCheckInStudents}
        currentDate={currentDate}
      />
    </div>
  )
}
