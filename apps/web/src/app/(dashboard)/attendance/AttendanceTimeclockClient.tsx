'use client'

import { useState, useTransition, useMemo, useEffect, useRef } from 'react'
import Link from 'next/link'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import {
  Clock,
  LogIn,
  LogOut,
  UserCheck,
  Download,
  AlertCircle,
  Search,
  ChevronDown,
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
  MessageSquare,
} from 'lucide-react'
import {
  formatTimeInSchoolZone,
  formatTimeZoneLabel,
  computeShiftDurationMinutes,
  formatShiftDuration,
  getRollCallStatus,
  schoolToday,
  parseEntryCategory,
  getCategoryBadgeColor,
  getCategoryLabel,
  ROLL_CALL_STATUSES,
  type RollCallStatus,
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
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatGradeLabel } from '@/lib/grades'
import { getArchetypeVocabulary } from '@/lib/archetype-taxonomy'
import { detectArchetype } from '@/lib/modules'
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

const rollCallLabels = {
  present: 'Present',
  tardy: 'Late',
  absent: 'Absent',
  excused: 'Excused',
  unrecorded: 'Unrecorded',
}

const rollCallFilters = [...ROLL_CALL_STATUSES, 'unrecorded'] as const

const rollCallBadges = {
  present: 'bg-[var(--emerald-tint)] text-emerald-800',
  tardy: 'bg-amber-100 text-amber-900',
  absent: 'bg-rose-100 text-rose-800',
  excused: 'bg-slate-200 text-slate-800',
  unrecorded: 'bg-[var(--bg-soft)] text-[var(--slate)]',
}

const statPillStyles = {
  emerald: { pill: 'border-emerald-200 bg-emerald-50 text-emerald-800', dot: 'bg-emerald-500' },
  red: { pill: 'border-red-200 bg-red-50 text-red-800', dot: 'bg-red-500' },
  amber: { pill: 'border-amber-200 bg-amber-50 text-amber-800', dot: 'bg-amber-500' },
  slate: { pill: 'border-slate-200 bg-slate-50 text-slate-700', dot: 'bg-slate-400' },
}

const statSummaryTone = {
  present: 'emerald',
  tardy: 'amber',
  absent: 'red',
  excused: 'slate',
  unrecorded: 'slate',
}

type RollCallMark = {
  student_id: string
  status: RollCallStatus
  notes?: string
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
  teacherView = false,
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
  teacherView?: boolean
}) {
  const [activeTab, setActiveTab] = useState<'students' | 'staff'>(initialTab)
  const [staffView, setStaffView] = useState<'roster' | 'history'>('roster')
  const [currentDate, setCurrentDate] = useState<string>(initialDate)
  const [attendance, setAttendance] = useState<StudentAttendanceRow[]>(initialAttendance)
  const [advanceNotices, setAdvanceNotices] = useState<AdvanceAbsence[]>(initialAdvanceNotices)
  const [pickupsFor, setPickupsFor] = useState<Student | null>(null)
  const [staffEntries, setStaffEntries] = useState<StaffTimeEntryRow[]>(initialStaffEntries)
  const [openEntries, setOpenEntries] = useState<StaffTimeEntryRow[]>(initialOpenEntries)

  const { toast } = useToast()
  const archetype = moduleVisibility ? detectArchetype(moduleVisibility) : 'microschool'
  const isCareModel = archetype === 'childcare'
  const isAcademicModel = archetype === 'microschool' || archetype === 'hybrid_microschool' || archetype === 'elementary' || archetype === 'custom'
  const vocabulary = getArchetypeVocabulary(archetype)
  const [rosterFilter, setRosterFilter] = useState<AttendanceRosterFilter>('all')
  const [rollCallFilter, setRollCallFilter] = useState('all')
  const effectiveToday = today || schoolToday(timeZone)
  const isFutureDate = currentDate > effectiveToday
  const [rollCallNote, setRollCallNote] = useState<{
    student: Student
    status: RollCallStatus
    notes: string
  } | null>(null)
  const [futureNote, setFutureNote] = useState<{
    student: Student
    notes: string
  } | null>(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [selectedClassId, setSelectedClassId] = useState<string>('all')
  const [isPending, startTransition] = useTransition()
  const rollCallSaveInProgress = useRef(false)
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Emergency Headcount & Evacuation Roll Call state
  const isHealthSafetyActive = moduleVisibility?.health_safety !== false
  // Evacuation manifest: legacy health_safety toggle AND the evacuation_manifest submodule (absent key = on).
  const isEvacuationManifestActive = isHealthSafetyActive && moduleVisibility?.['safety.evacuation_manifest'] !== false
  const [showHeadcountModal, setShowHeadcountModal] = useState(!teacherView && isEvacuationManifestActive && initialShowHeadcount)

  // Morning Fast Check-In state
  const [showFastCheckInModal, setShowFastCheckInModal] = useState(false)

  // Fast Roster Batch Check-In state
  const [showBatchCheckInModal, setShowBatchCheckInModal] = useState(false)

  // Door-Side Guardian Emergency Quick-Card state
  const [emergencyStudent, setEmergencyStudent] = useState<Student | null>(null)

  // Staff clock-in category selection
  const CLOCK_IN_CATEGORIES = [
    { value: '', label: 'Standard (Teaching)' },
    { value: 'admin', label: 'Admin' },
    { value: 'farm', label: 'Farm' },
    { value: 'media', label: 'Media' },
    { value: 'substitute', label: 'Substitutes' },
    { value: 'professional_development', label: 'Professional Development' },
  ] as const
  const [clockInCategory, setClockInCategory] = useState<string>('')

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
    if (teacherView) return
    if (typeof window !== 'undefined' && isEvacuationManifestActive) {
      const params = new URLSearchParams(window.location.search)
      if (params.get('view') === 'headcount') {
        setShowHeadcountModal(true)
      }
    }
  }, [isEvacuationManifestActive, teacherView])

  // Modal for editing staff time entry
  const [editingEntry, setEditingEntry] = useState<StaffTimeEntryRow | null>(null)
  const [editInDate, setEditInDate] = useState('')
  const [editOutDate, setEditOutDate] = useState('')
  const [editNote, setEditNote] = useState('')
  const [editError, setEditError] = useState<string | null>(null)

  // Export date range state
  const [exportRange, setExportRange] = useState({ from: currentDate, to: currentDate })
  const [exportClassId, setExportClassId] = useState<string>('all')
  const [exportStudentId, setExportStudentId] = useState<string>('all')
  const [exportFormat, setExportFormat] = useState<'log' | 'matrix'>('log')
  const [showExportModal, setShowExportModal] = useState(false)
  const actionsButtonRef = useRef<HTMLButtonElement>(null)

  const availableExportStudents = useMemo(() => {
    if (exportClassId === 'all') {
      return [...students].sort((a, b) => a.last_name.localeCompare(b.last_name))
    }
    const targetClass = classes.find((c) => c.id === exportClassId)
    if (!targetClass) return []
    return students
      .filter((s) => targetClass.student_ids?.includes(s.id))
      .sort((a, b) => a.last_name.localeCompare(b.last_name))
  }, [students, classes, exportClassId])

  const exportUrl = useMemo(() => {
    const params = new URLSearchParams()
    params.set('kind', activeTab === 'students' ? 'students' : 'staff')
    params.set('from', exportRange.from)
    params.set('to', exportRange.to)
    if (activeTab === 'students') {
      params.set('classId', exportClassId)
      params.set('studentId', exportStudentId)
      if (exportFormat === 'matrix') params.set('format', 'matrix')
    }
    return `/api/attendance/export?${params.toString()}`
  }, [activeTab, exportRange, exportClassId, exportStudentId, exportFormat])

  // Map student_id -> attendance row
  const attendanceMap = useMemo(() => {
    const map = new Map<string, StudentAttendanceRow>()
    for (const row of attendance) {
      map.set(row.student_id, row)
    }
    return map
  }, [attendance])

  const staffRoster = useMemo(() => {
    const members = new Map(staff.map((member) => [member.id, member]))
    const shifts = new Map(openEntries.map((entry) => [entry.staff_member_id, entry]))
    // Staff removed from the active roster may still have an open shift that needs closing.
    for (const entry of openEntries) {
      if (!members.has(entry.staff_member_id)) {
        members.set(entry.staff_member_id, {
          id: entry.staff_member_id,
          name: entry.staff_members?.name || 'Staff member',
          email: entry.staff_members?.email || '',
          status: 'inactive',
        })
      }
    }
    return [...members.values()].map((member) => ({ member, shift: shifts.get(member.id) }))
      .sort((a, b) => Number(Boolean(b.shift)) - Number(Boolean(a.shift)) ||
        (a.member.name || a.member.email).localeCompare(b.member.name || b.member.email))
  }, [staff, openEntries])
  const staleShiftCount = openEntries.filter((entry) => isStaleShift(entry.clock_in_at, 10)).length

  // Map student_id -> classes
  const studentClassesMap = useMemo(() => {
    const map = new Map<string, SchoolClass[]>()
    for (const c of classes) {
      for (const sId of c.student_ids || []) {
        const list = map.get(sId) || []
        list.push(c)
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

  // Use the active workflow's status for the roster filter.
  const rosterStudents = useMemo(() => {
    if (isCareModel) return filterAttendanceRoster(filteredStudents, rosterFilter, attendanceMap)
    return rollCallFilter === 'all'
      ? filteredStudents
      : filteredStudents.filter((student) => getRollCallStatus(attendanceMap.get(student.id)) === rollCallFilter)
  }, [filteredStudents, rosterFilter, rollCallFilter, attendanceMap, isCareModel])

  // Student Attendance Statistics
  const studentStats = useMemo(() => {
    let checkedIn = 0
    let checkedOut = 0
    const rollCall = { present: 0, tardy: 0, absent: 0, excused: 0, unrecorded: 0 }
    for (const s of students) {
      const row = attendanceMap.get(s.id)
      rollCall[getRollCallStatus(row)] += 1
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
      rollCall,
    }
  }, [students, attendanceMap])

  // Students enriched with class name for emergency headcount
  const studentsWithClasses = useMemo(() => {
    return students.map((s) => ({
      ...s,
      className: studentClassesMap.get(s.id)?.[0]?.name || 'Unassigned',
    }))
  }, [students, studentClassesMap])

  // Active Emergency Headcount & Evacuation Roll Call Data
  const emergencyHeadcount = useMemo(() => {
    return calculateEmergencyHeadcount(studentsWithClasses, attendance, openEntries, staff)
  }, [studentsWithClasses, attendance, openEntries, staff])

  // Visible students who are not yet checked in
  const notCheckedInVisibleStudents = useMemo(() => {
    return rosterStudents.filter((s) => !attendanceMap.get(s.id)?.check_in_at)
  }, [rosterStudents, attendanceMap])
  const unrecordedVisibleStudents = rosterStudents.filter((student) => !attendanceMap.has(student.id))

  // Switch Date
  const handleDateChange = async (newDate: string) => {
    if (teacherView || !newDate || isPending || rollCallSaveInProgress.current) return
    setActionMessage(null)
    startTransition(async () => {
      try {
        const [attRes, timeRes] = await Promise.all([
          fetch(`/api/attendance?date=${newDate}`),
          fetch(`/api/time-clock?from=${newDate}&to=${newDate}`),
        ])
        if (!attRes.ok) throw new Error('Attendance could not be loaded.')
        const attJson = await attRes.json()
        setCurrentDate(newDate)
        setAttendance(attJson.attendance || [])
        setAdvanceNotices(attJson.advance_notices || [])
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

  function saveRollCall(marks: RollCallMark[], onlyUnrecorded = false) {
    if (!marks.length || isPending || rollCallSaveInProgress.current) return
    if (isFutureDate) {
      setActionMessage({
        type: 'error',
        text: 'Attendance cannot be recorded for future dates. Only notes may be added in advance.',
      })
      return
    }
    rollCallSaveInProgress.current = true
    setActionMessage(null)
    startTransition(async () => {
      let markedCount = 0
      try {
        // Limit each request so all school rosters fit the attendance API's batch limit.
        const batchSize = 100
        for (let index = 0; index < marks.length; index += batchSize) {
          const records = marks.slice(index, index + batchSize).map((mark) => ({ ...mark, date: currentDate }))
          const response = await fetch('/api/attendance', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ records, roll_call: true, only_unrecorded: onlyUnrecorded }),
          })
          const data = await response.json()
          if (!response.ok) throw new Error(data.error || 'Could not save attendance.')

          const saved: StudentAttendanceRow[] = data.attendance
          if (!Array.isArray(saved)) throw new Error('Could not confirm attendance was saved.')
          const updatedIds = new Set(saved.map((row) => row.student_id))
          setAttendance((previous) => [...previous.filter((row) => !updatedIds.has(row.student_id)), ...saved])
          markedCount += onlyUnrecorded ? data.marked_count ?? saved.length : saved.length
        }
        if (onlyUnrecorded) {
          setActionMessage({
            type: 'success',
            text: markedCount === 1 ? 'Marked 1 learner present.' : `Marked ${markedCount} learners present.`,
          })
        }
        setRollCallNote(null)
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'Could not save attendance.'
        setActionMessage({
          type: 'error',
          text: markedCount > 0 ? `Saved attendance for ${markedCount} learners before an error. ${reason}` : reason,
        })
      } finally {
        rollCallSaveInProgress.current = false
      }
    })
  }

  function saveNoteForDate(studentId: string, notes: string) {
    if (isPending || rollCallSaveInProgress.current) return
    rollCallSaveInProgress.current = true
    setActionMessage(null)
    startTransition(async () => {
      try {
        const response = await fetch('/api/attendance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            records: [
              {
                student_id: studentId,
                date: currentDate,
                notes: notes.trim(),
              },
            ],
            roll_call: true,
          }),
        })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Could not save note.')
        const saved: StudentAttendanceRow[] = data.attendance
        if (!Array.isArray(saved)) throw new Error('Could not confirm note was saved.')
        const updatedIds = new Set(saved.map((row) => row.student_id))
        setAttendance((previous) => [...previous.filter((row) => !updatedIds.has(row.student_id)), ...saved])
        setActionMessage({
          type: 'success',
          text: 'Saved note.',
        })
        setFutureNote(null)
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'Could not save note.'
        setActionMessage({ type: 'error', text: reason })
      } finally {
        rollCallSaveInProgress.current = false
      }
    })
  }

  // Student 1-Tap Check-In / Check-Out
  const handleStudentCheck = async (studentId: string, direction: 'in' | 'out') => {
    setActionMessage(null)
    if (isFutureDate) {
      setActionMessage({
        type: 'error',
        text: 'Attendance cannot be recorded for future dates. Only notes may be added in advance.',
      })
      return
    }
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
        const payload: Record<string, unknown> = {
          staff_member_id: staffMemberId,
          direction,
        }
        if (direction === 'in' && clockInCategory) {
          payload.category = clockInCategory
        }
        const res = await fetch('/api/time-clock', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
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
  const openStaleShiftClose = (entry: StaffTimeEntryRow, name: string) => {
    if (!entry.id) return
    const suggestedOut = suggestShiftEndTime(entry.clock_in_at)
    setStaleShiftToClose({ id: entry.id, name, clock_in_at: entry.clock_in_at, suggestedOut })
    setCloseShiftTime(suggestedOut.slice(0, 16))
    setCloseShiftNote('Operator closed stale shift (>10 hrs open)')
  }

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
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-[var(--navy)]">Attendance</h1>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {schoolName || 'School'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Tab Switcher */}
          {!teacherView && <div className="flex flex-wrap items-center gap-1 rounded-[7px] border border-[var(--line)] bg-slate-100 p-1">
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
              Students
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
          </div>}
          {activeTab === 'students' && isCareModel && !isFutureDate && (
            <Button type="button" onClick={() => setShowFastCheckInModal(true)}>
              Check in
            </Button>
          )}
          {activeTab === 'students' && isAcademicModel && !isFutureDate && (
            <Button
              type="button"
              variant="emerald"
              disabled={isPending || unrecordedVisibleStudents.length === 0}
              onClick={() => saveRollCall(unrecordedVisibleStudents.map(({ id }) => ({ student_id: id, status: 'present' })), true)}
            >
              <CheckCircle2 aria-hidden="true" className="mr-2 h-4 w-4" />
              Mark All Present
            </Button>
          )}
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

      {/* Date and Actions */}
      {!teacherView && <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => shiftDate(-1)}
            disabled={isPending}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--line)] hover:bg-slate-50 disabled:opacity-50"
            title="Previous Day"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Attendance date"
              value={currentDate}
              onChange={(e) => handleDateChange(e.target.value)}
              disabled={isPending}
              className="h-10 rounded-lg border border-[var(--line)] px-3 text-sm font-semibold text-[var(--navy)] focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
            />
          </div>
          <button
            onClick={() => shiftDate(1)}
            disabled={isPending}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--line)] hover:bg-slate-50 disabled:opacity-50"
            title="Next Day"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          {currentDate !== today && (
            <button
              onClick={() => handleDateChange(today)}
              disabled={isPending}
              className="inline-flex h-10 items-center rounded-lg bg-slate-100 px-3 text-xs font-medium text-slate-700 hover:bg-slate-200"
            >
              Today
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isEvacuationManifestActive && (
            <button
              onClick={() => setShowHeadcountModal(true)}
              type="button"
              className="inline-flex h-10 items-center rounded-[7px] border border-[var(--line)] bg-white px-4 text-sm font-bold text-[var(--navy)] hover:border-[var(--navy)] hover:bg-[var(--bg-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--navy)] focus-visible:ring-offset-2"
            >
              <ClipboardCheck aria-hidden="true" className="mr-2 h-4 w-4 text-[var(--slate)]" />
              Safety Manifest
              <span className="ml-1 font-medium text-[var(--slate)]">
                ({emergencyHeadcount.totalCount})
              </span>
            </button>
          )}

          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <Button ref={actionsButtonRef} type="button" variant="secondary" className="h-10">
                Actions
                <ChevronDown aria-hidden="true" className="ml-2 h-4 w-4 text-[var(--slate)]" />
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={4}
                onCloseAutoFocus={(event) => {
                  if (showExportModal) event.preventDefault()
                }}
                className="z-50 min-w-40 rounded-[12px] border border-[var(--line)] bg-white p-1 shadow-[var(--shadow-hover)]"
              >
                <DropdownMenu.Item
                  onSelect={() => {
                    setExportRange({ from: currentDate, to: currentDate })
                    setExportClassId(selectedClassId)
                    setExportStudentId('all')
                    setShowExportModal(true)
                  }}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm text-[var(--navy)] outline-none data-[highlighted]:bg-[var(--bg-soft)]"
                >
                  <Download aria-hidden="true" className="h-4 w-4" />
                  {activeTab === 'students' ? 'Download Attendance Report' : 'Export CSV'}
                </DropdownMenu.Item>
                {activeTab === 'students' && archetype === 'elementary' && (
                  <DropdownMenu.Item
                    asChild
                    className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm text-[var(--navy)] outline-none data-[highlighted]:bg-[var(--bg-soft)]"
                  >
                    <Link href="/sessions?view=attendance">Period attendance</Link>
                  </DropdownMenu.Item>
                )}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>}

      {/* TAB 1: Student Check-In / Out */}
      {activeTab === 'students' && (
        <div className="space-y-4">
          {isFutureDate && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm font-medium text-amber-900"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>Attendance cannot be recorded for future dates. Only notes may be added in advance.</span>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)_minmax(0,0.7fr)]">
            <div className="min-w-0">
              <label htmlFor="attendance-search" className="mb-1 block text-xs font-semibold text-[var(--navy)]">
                Search Student
              </label>
              <div className="relative">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  id="attendance-search"
                  type="search"
                  placeholder="Search by name"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[var(--line)] bg-white pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                />
              </div>
            </div>
            <div className="min-w-0">
              <label htmlFor="attendance-class" className="mb-1 block text-xs font-semibold text-[var(--navy)]">
                {vocabulary.classGroupSingular}
              </label>
              <select
                id="attendance-class"
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
              >
                <option value="all">All {vocabulary.classGroupPlural.toLowerCase()}</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label htmlFor="attendance-status" className="mb-1 block text-xs font-semibold text-[var(--navy)]">
                Attendance status
              </label>
              {isCareModel ? (
                <select
                  id="attendance-status"
                  value={rosterFilter}
                  onChange={(e) => setRosterFilter(e.target.value as AttendanceRosterFilter)}
                  className="h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                >
                  <option value="all">All statuses</option>
                  <option value="present">On site</option>
                  <option value="absent">Not checked in</option>
                  <option value="checked_out">Checked out</option>
                </select>
              ) : (
                <select
                  id="attendance-status"
                  value={rollCallFilter}
                  onChange={(e) => setRollCallFilter(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                >
                  <option value="all">All statuses</option>
                  {rollCallFilters.map((status) => (
                    <option key={status} value={status}>{rollCallLabels[status]}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <ul aria-label="Attendance summary" className="flex flex-wrap items-center gap-2">
              {(isCareModel ? [
                ['Total active', studentStats.total, 'slate'],
                ['On site', studentStats.checkedIn, 'emerald'],
                ['Checked out', studentStats.checkedOut, 'slate'],
                ['Not checked in', studentStats.notArrived, 'amber'],
              ] : rollCallFilters.map((status) => [
                rollCallLabels[status], studentStats.rollCall[status], statSummaryTone[status],
              ])).filter(([, count]) => Number(count) > 0).map(([label, count, tone]) => {
                const style = statPillStyles[tone as keyof typeof statPillStyles]
                return (
                  <li
                    key={label}
                    className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold ${style.pill}`}
                  >
                    <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                    <span>{label}</span>
                    <span className="tabular-nums">{count}</span>
                  </li>
                )
              })}
            </ul>
            {isCareModel && notCheckedInVisibleStudents.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setShowBatchCheckInModal(true)}
                disabled={isPending}
              >
                <UserCheck aria-hidden="true" className="mr-1.5 h-4 w-4" />
                Check in all visible ({notCheckedInVisibleStudents.length})
              </Button>
            )}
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
                  const status = getRollCallStatus(att)
                  const checkInTime = att?.check_in_at
                    ? formatTimeInSchoolZone(att.check_in_at, timeZone)
                    : null
                  const checkOutTime = att?.check_out_at
                    ? formatTimeInSchoolZone(att.check_out_at, timeZone)
                    : null
                  const isCheckedIn = Boolean(att?.check_in_at && !att?.check_out_at)
                  const isCheckedOut = Boolean(att?.check_out_at)
                  const studentClasses = studentClassesMap.get(student.id) || []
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
                              {student.first_name} {student.last_name}
                            </h3>
                            {isAcademicModel ? (
                              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${rollCallBadges[status]}`}>
                                {rollCallLabels[status]}
                              </span>
                            ) : isCheckedOut ? (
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
                            {isCareModel && moduleVisibility?.daily_care && (
                              <Link
                                href={studentClasses[0] ? `/classes/${studentClasses[0].id}/daily-feed` : '/classes/room-log'}
                                className="rounded-full border border-[var(--line)] bg-[var(--bg-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--navy)] hover:underline"
                              >
                                Daily Care
                              </Link>
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            {student.grade_level && <span>{formatGradeLabel(student.grade_level)}</span>}
                            {studentClasses.length > 0 && (
                              <>
                                <span>·</span>
                                <span>{studentClasses.map((group) => group.name).join(', ')}</span>
                              </>
                            )}
                            {att?.notes && (
                              <>
                                <span>·</span>
                                <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-700">
                                  <MessageSquare aria-hidden="true" className="h-3 w-3 shrink-0 text-slate-500" />
                                  <span className="truncate">{att.notes}</span>
                                </span>
                              </>
                            )}
                            {isCareModel && isHealthSafetyActive && (
                              <>
                                {(student.grade_level || studentClasses.length > 0 || att?.notes) && (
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

                      {isAcademicModel ? (
                        <div className="flex shrink-0 items-center justify-end gap-2">
                          {!isFutureDate ? (
                            <>
                              <div
                                role="group"
                                aria-label={`Attendance for ${student.first_name} ${student.last_name}`}
                                className="inline-grid grid-cols-4 divide-x divide-[var(--line)] overflow-hidden rounded-[7px] border border-[var(--line)]"
                              >
                                {ROLL_CALL_STATUSES.map((option) => (
                                  <button
                                    key={option}
                                    type="button"
                                    aria-pressed={status === option}
                                    disabled={isPending}
                                    onClick={() => {
                                      if (status !== option) saveRollCall([{ student_id: student.id, status: option }])
                                    }}
                                    className={`min-h-10 min-w-[4.25rem] px-2.5 text-xs font-semibold transition focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--emerald)] disabled:opacity-50 ${status === option ? 'bg-[var(--navy)] text-white' : 'bg-white text-[var(--navy)] hover:bg-[var(--bg-soft)]'}`}
                                  >
                                    {rollCallLabels[option]}
                                  </button>
                                ))}
                              </div>
                              {/* Fixed-width slot so the segmented control aligns across rows */}
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center">
                                {status !== 'present' && status !== 'unrecorded' && (
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    aria-label={`${att?.notes ? 'Edit' : 'Add'} note for ${student.first_name} ${student.last_name}`}
                                    title={att?.notes ? 'Edit note' : 'Add note'}
                                    onClick={() => {
                                      setActionMessage(null)
                                      setRollCallNote({ student, status, notes: att?.notes ?? '' })
                                    }}
                                    className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border transition disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[var(--emerald)] ${att?.notes ? 'border-[var(--navy)] bg-[var(--bg-soft)] text-[var(--navy)]' : 'border-[var(--line)] bg-white text-[var(--slate)] hover:border-[var(--navy)] hover:text-[var(--navy)]'}`}
                                  >
                                    <MessageSquare aria-hidden="true" className="h-4 w-4" />
                                  </button>
                                )}
                              </div>
                            </>
                          ) : (
                            <Button
                              type="button"
                              variant={att?.notes ? 'secondary' : 'outline'}
                              size="sm"
                              disabled={isPending}
                              onClick={() => {
                                setActionMessage(null)
                                setFutureNote({ student, notes: att?.notes ?? '' })
                              }}
                            >
                              <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                              {att?.notes ? 'Edit note' : 'Add note'}
                            </Button>
                          )}
                        </div>
                      ) : (
                      <div className="flex shrink-0 items-center gap-2">
                        {!isFutureDate && !att?.check_in_at && (
                          <Button
                            type="button"
                            variant="emerald"
                            onClick={() => handleStudentCheck(student.id, 'in')}
                            disabled={isPending}
                            className="min-h-[44px] px-5"
                          >
                            <LogIn aria-hidden="true" className="mr-2 h-4 w-4" />
                            Check in
                          </Button>
                        )}
                        {!isFutureDate && isCheckedIn && (
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => handleStudentCheck(student.id, 'out')}
                            disabled={isPending}
                            className="min-h-[44px] px-5"
                          >
                            <LogOut aria-hidden="true" className="mr-2 h-4 w-4" />
                            Check out
                          </Button>
                        )}
                        {isFutureDate && (
                          <Button
                            type="button"
                            variant={att?.notes ? 'secondary' : 'outline'}
                            size="sm"
                            disabled={isPending}
                            onClick={() => {
                              setActionMessage(null)
                              setFutureNote({ student, notes: att?.notes ?? '' })
                            }}
                          >
                            <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                            {att?.notes ? 'Edit note' : 'Add note'}
                          </Button>
                        )}
                        {att?.check_in_at && (
                          <DropdownMenu.Root>
                            <DropdownMenu.Trigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={isPending}
                                aria-label={`Undo or fix time for ${student.first_name} ${student.last_name}`}
                              >
                                Undo / fix time
                                <ChevronDown aria-hidden="true" className="ml-1 h-3.5 w-3.5" />
                              </Button>
                            </DropdownMenu.Trigger>
                            <DropdownMenu.Portal>
                              <DropdownMenu.Content
                                align="end"
                                sideOffset={4}
                                className="z-50 min-w-48 rounded-[12px] border border-[var(--line)] bg-white p-1 shadow-[var(--shadow-hover)]"
                              >
                                <DropdownMenu.Item
                                  onSelect={() => handleStudentCheck(student.id, 'in')}
                                  className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm text-[var(--navy)] outline-none data-[highlighted]:bg-[var(--bg-soft)]"
                                >
                                  Record arrival time again
                                </DropdownMenu.Item>
                                {isCheckedOut && (
                                  <DropdownMenu.Item
                                    onSelect={() => handleStudentCheck(student.id, 'out')}
                                    className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm text-[var(--navy)] outline-none data-[highlighted]:bg-[var(--bg-soft)]"
                                  >
                                    Record departure time again
                                  </DropdownMenu.Item>
                                )}
                              </DropdownMenu.Content>
                            </DropdownMenu.Portal>
                          </DropdownMenu.Root>
                        )}
                      </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'staff' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 rounded-lg border border-[var(--line)] bg-white p-1" role="group" aria-label="Staff time clock view">
              <Button type="button" size="sm" variant={staffView === 'roster' ? 'default' : 'ghost'}
                aria-pressed={staffView === 'roster'} onClick={() => setStaffView('roster')}>
                Live roster
              </Button>
              <Button type="button" size="sm" variant={staffView === 'history' ? 'default' : 'ghost'}
                aria-pressed={staffView === 'history'} onClick={() => setStaffView('history')}>
                Shift history
              </Button>
            </div>
            <p className="text-sm text-[var(--slate)]">
              <strong className="text-[var(--navy)]">{openEntries.length}</strong> on the clock
              {staleShiftCount > 0 && (
                <span className="ml-3 font-semibold text-amber-800">
                  {staleShiftCount} open {staleShiftCount === 1 ? 'shift' : 'shifts'} over 10 hours
                </span>
              )}
            </p>
          </div>

          {staffView === 'roster' ? (
            <section aria-label="Staff on the clock and available" className="overflow-hidden rounded-xl border border-[var(--line)] bg-white">
              {staffRoster.length === 0 ? (
                <p className="px-5 py-6 text-sm text-[var(--slate)]">No staff members to display.</p>
              ) : (
                <ul className="divide-y divide-[var(--line)]">
                  {staffRoster.map(({ member, shift }) => {
                    const name = member.name || member.email
                    const stale = shift && isStaleShift(shift.clock_in_at, 10)
                    return (
                      <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="font-semibold text-[var(--navy)]">{name}</span>
                            <span className={`text-xs font-medium ${shift ? 'text-[var(--emerald-dark)]' : 'text-[var(--slate)]'}`}>
                              {shift ? 'On the clock' : 'Off the clock'}
                            </span>
                            {shift && (() => {
                              const cat = parseEntryCategory(shift)
                              return cat ? (
                                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${getCategoryBadgeColor(cat)}`}>
                                  {getCategoryLabel(cat)}
                                </span>
                              ) : null
                            })()}
                            {stale && <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Stale shift</span>}
                          </div>
                          {shift ? (
                            <p className="mt-1 text-xs text-[var(--slate)]">
                              Since {formatTimeInSchoolZone(shift.clock_in_at, timeZone)} · {formatShiftDuration(computeShiftDurationMinutes(shift.clock_in_at, new Date().toISOString()))}
                            </p>
                          ) : member.email && member.name && (
                            <p className="mt-1 text-xs text-[var(--slate)]">{member.email}</p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {stale && shift?.id && (
                            <Button type="button" size="sm" variant="secondary" onClick={() => openStaleShiftClose(shift, name)}>
                              Close stale shift
                            </Button>
                          )}
                          {!shift && (
                            <select
                              aria-label={`Clock-in category for ${name}`}
                              value={clockInCategory}
                              onChange={(e) => setClockInCategory(e.target.value)}
                              className="h-9 rounded-lg border border-[var(--line)] bg-white px-2 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                            >
                              {CLOCK_IN_CATEGORIES.map((cat) => (
                                <option key={cat.value} value={cat.value}>{cat.label}</option>
                              ))}
                            </select>
                          )}
                          <Button type="button" size="sm" variant={shift ? 'secondary' : 'default'}
                            onClick={() => handleStaffClock(member.id, shift ? 'out' : 'in')} disabled={isPending}>
                            {shift ? <LogOut aria-hidden="true" className="mr-2 h-4 w-4" /> : <LogIn aria-hidden="true" className="mr-2 h-4 w-4" />}
                            {shift ? 'Clock out' : 'Clock in'}
                          </Button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          ) : (
          <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-white shadow-sm">
            <div className="border-b border-[var(--line)] bg-slate-50 px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-[var(--navy)]">Shifts for {currentDate}</h3>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--line)] bg-slate-50/50 text-xs font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-5 py-3">Staff Member</th>
                    <th className="px-4 py-3">Category</th>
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
                      <td colSpan={7} className="p-8 text-center text-sm text-slate-500">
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
                      const entryCat = parseEntryCategory(entry)

                      const isStale = !entry.clock_out_at && isStaleShift(entry.clock_in_at, 10)

                      return (
                        <tr key={entry.id} className="hover:bg-slate-50">
                          <td className="px-5 py-3.5 font-medium text-slate-900">
                            {entry.staff_members?.name || entry.staff_members?.email || 'Staff'}
                          </td>
                          <td className="px-4 py-3.5">
                            <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${getCategoryBadgeColor(entryCat)}`}>
                              {getCategoryLabel(entryCat)}
                            </span>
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
                                    openStaleShiftClose(entry, entry.staff_members?.name || entry.staff_members?.email || 'Staff')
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
          )}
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

      <Dialog open={showExportModal} onOpenChange={setShowExportModal}>
        <DialogContent
          className="max-w-md"
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            actionsButtonRef.current?.focus()
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {activeTab === 'students' ? 'Download Attendance Report' : 'Export Staff Hours CSV'}
            </DialogTitle>
            <DialogDescription>
              {activeTab === 'students'
                ? `Export student attendance records as CSV. Times shown in ${formatTimeZoneLabel(timeZone)}.`
                : `Export staff time clock records as CSV. Times shown in ${formatTimeZoneLabel(timeZone)}.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--navy)]">Date Range</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setExportRange({ from: today, to: today })}
                    className="rounded-full border border-[var(--line)] bg-[var(--bg-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--navy)] hover:bg-[var(--line)] transition-colors"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const [y, m] = today.split('-')
                      setExportRange({ from: `${y}-${m}-01`, to: today })
                    }}
                    className="rounded-full border border-[var(--line)] bg-[var(--bg-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--navy)] hover:bg-[var(--line)] transition-colors"
                  >
                    This Month
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="attendance-export-from" className="mb-1 block text-[11px] font-medium text-slate-500">
                    From date
                  </label>
                  <input
                    id="attendance-export-from"
                    type="date"
                    value={exportRange.from}
                    onChange={(e) => setExportRange((prev) => ({ ...prev, from: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--line)] px-3 py-2 text-sm text-[var(--navy)] focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                  />
                </div>
                <div>
                  <label htmlFor="attendance-export-to" className="mb-1 block text-[11px] font-medium text-slate-500">
                    To date
                  </label>
                  <input
                    id="attendance-export-to"
                    type="date"
                    value={exportRange.to}
                    onChange={(e) => setExportRange((prev) => ({ ...prev, to: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--line)] px-3 py-2 text-sm text-[var(--navy)] focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                  />
                </div>
              </div>
            </div>

            {activeTab === 'students' && (
              <>
                <div>
                  <label htmlFor="attendance-export-format" className="mb-1 block text-xs font-semibold text-[var(--navy)]">
                    Export format
                  </label>
                  <select
                    id="attendance-export-format"
                    value={exportFormat}
                    onChange={(e) => setExportFormat(e.target.value as 'log' | 'matrix')}
                    className="w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                  >
                    <option value="log">Detailed Event Log (CSV)</option>
                    <option value="matrix">State Regulatory Attendance Grid (CSV)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="attendance-export-class" className="mb-1 block text-xs font-semibold text-[var(--navy)]">
                    Class
                  </label>
                  <select
                    id="attendance-export-class"
                    value={exportClassId}
                    onChange={(e) => {
                      const nextClassId = e.target.value
                      setExportClassId(nextClassId)
                      if (nextClassId !== 'all' && exportStudentId !== 'all') {
                        const targetClass = classes.find((c) => c.id === nextClassId)
                        if (targetClass && !targetClass.student_ids?.includes(exportStudentId)) {
                          setExportStudentId('all')
                        }
                      }
                    }}
                    className="w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                  >
                    <option value="all">All classes</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.student_ids?.length || 0} students)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="attendance-export-student" className="mb-1 block text-xs font-semibold text-[var(--navy)]">
                    Student / Child
                  </label>
                  <select
                    id="attendance-export-student"
                    value={exportStudentId}
                    onChange={(e) => setExportStudentId(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
                  >
                    <option value="all">All children</option>
                    {availableExportStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.last_name}, {s.first_name}
                        {s.grade_level ? ` (${formatGradeLabel(s.grade_level)})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>
          <div className="mt-6 flex justify-end gap-3 border-t border-[var(--line)] pt-4">
            <Button type="button" variant="secondary" onClick={() => setShowExportModal(false)}>
              Cancel
            </Button>
            <Button asChild>
              <a
                href={exportUrl}
                onClick={() => setShowExportModal(false)}
                download
              >
                <Download aria-hidden="true" className="mr-2 h-4 w-4" />
                Download CSV
              </a>
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {rollCallNote && (
        <Dialog open onOpenChange={(open) => {
          if (!open && !isPending) setRollCallNote(null)
        }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Attendance note</DialogTitle>
              <DialogDescription>
                {rollCallNote.student.first_name} {rollCallNote.student.last_name} · {rollCallLabels[rollCallNote.status]}
              </DialogDescription>
            </DialogHeader>
            <form className="space-y-3" onSubmit={(event) => {
              event.preventDefault()
              saveRollCall([{
                student_id: rollCallNote.student.id,
                status: rollCallNote.status,
                notes: rollCallNote.notes.trim() || undefined,
              }])
            }}>
              <label htmlFor="roll-call-note" className="block text-sm font-semibold text-[var(--navy)]">
                Note or reason (optional)
              </label>
              <textarea
                id="roll-call-note"
                rows={3}
                maxLength={5000}
                value={rollCallNote.notes}
                onChange={(event) => setRollCallNote({ ...rollCallNote, notes: event.target.value })}
                disabled={isPending}
                className="w-full rounded-lg border border-[var(--line)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
              />
              {actionMessage?.type === 'error' && <p role="alert" className="text-sm text-rose-700">{actionMessage.text}</p>}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" disabled={isPending} onClick={() => setRollCallNote(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isPending}>Save note</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {futureNote && (
        <Dialog open onOpenChange={(open) => {
          if (!open && !isPending) setFutureNote(null)
        }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Advance note</DialogTitle>
              <DialogDescription>
                {futureNote.student.first_name} {futureNote.student.last_name} · {currentDate}
              </DialogDescription>
            </DialogHeader>
            <form className="space-y-3" onSubmit={(event) => {
              event.preventDefault()
              saveNoteForDate(futureNote.student.id, futureNote.notes)
            }}>
              <label htmlFor="future-note" className="block text-sm font-semibold text-[var(--navy)]">
                Upcoming absence, appointment, or field trip note
              </label>
              <textarea
                id="future-note"
                rows={3}
                maxLength={5000}
                placeholder="e.g. Doctor appointment at 10am, planned leave..."
                value={futureNote.notes}
                onChange={(event) => setFutureNote({ ...futureNote, notes: event.target.value })}
                disabled={isPending}
                className="w-full rounded-lg border border-[var(--line)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
              />
              {actionMessage?.type === 'error' && <p role="alert" className="text-sm text-rose-700">{actionMessage.text}</p>}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" disabled={isPending} onClick={() => setFutureNote(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isPending}>Save note</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* 1. Emergency Headcount / Evacuation Roll Call Modal */}
      {showHeadcountModal && isEvacuationManifestActive && !teacherView && (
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
                      {isCareModel
                        ? `Official building occupancy manifest for ${schoolName}`
                        : `Attendance manifest for ${schoolName} · ${currentDate}`}
                      {' · Stamped '}{emergencyHeadcount.timestamp}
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
                    {emergencyHeadcount.totalCount} {isCareModel ? 'people in the building' : 'people on the manifest'}: {emergencyHeadcount.studentsOnSite.length} students, {emergencyHeadcount.staffOnSite.length} staff
                  </span>
                  <span className="rounded-md bg-red-200/80 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-red-900">
                    {isCareModel ? 'Live Occupancy' : 'Verify at the assembly point'}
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
                    {isCareModel ? 'Students Checked In On Site' : 'Students on the Attendance List'} ({emergencyHeadcount.studentsOnSite.length})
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
                        {isCareModel && <th className="px-3 py-2.5">Arrived At</th>}
                        <th className="px-3 py-2.5 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {emergencyHeadcount.studentsOnSite.length === 0 ? (
                        <tr>
                          <td colSpan={isCareModel ? 6 : 5} className="p-4 text-center text-slate-400">
                            {isCareModel ? 'No students currently checked in.' : 'No students on the attendance list.'}
                          </td>
                        </tr>
                      ) : (
                        emergencyHeadcount.studentsOnSite.map((s) => (
                          <tr key={s.id} className="hover:bg-slate-50">
                            <td className="px-3.5 py-2.5 font-bold text-slate-900">
                              {s.first_name} {s.last_name}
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
                            {isCareModel && (
                              <td className="px-3 py-2.5 text-slate-500 font-mono">
                                {s.check_in_at ? formatTimeInSchoolZone(s.check_in_at, timeZone) : 'Present'}
                              </td>
                            )}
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
      {isCareModel && showBatchCheckInModal && (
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
                    <span>{s.first_name} {s.last_name}</span>
                    <span className="text-slate-400">{studentClassesMap.get(s.id)?.[0]?.name || 'Unassigned'}</span>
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
      {isCareModel && emergencyStudent && isHealthSafetyActive && (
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
                  {emergencyStudent.first_name} {emergencyStudent.last_name}
                </p>
                <p className="text-xs text-slate-500">
                  {studentClassesMap.get(emergencyStudent.id)?.map((group) => group.name).join(', ') || 'General Roster'}
                  {emergencyStudent.grade_level ? ` · ${formatGradeLabel(emergencyStudent.grade_level)}` : ''}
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
      {isCareModel && <FastCheckInModal
        isOpen={showFastCheckInModal}
        onClose={() => setShowFastCheckInModal(false)}
        students={students}
        attendanceMap={attendanceMap}
        onCheckIn={async (studentId) => {
          await handleStudentCheck(studentId, 'in')
        }}
        onBatchCheckIn={handleBatchCheckInStudents}
        currentDate={currentDate}
      />}
    </div>
  )
}
