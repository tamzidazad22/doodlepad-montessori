'use client'

import { useState, useTransition, useMemo } from 'react'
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
} from 'lucide-react'
import {
  formatTimeInSchoolZone,
  computeShiftDurationMinutes,
  formatShiftDuration,
  type StudentAttendanceRow,
  type StaffTimeEntryRow,
} from '@/lib/attendance-timeclock'

type Student = {
  id: string
  first_name: string
  last_name: string
  grade_level?: string | null
  status?: string | null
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
}) {
  const [activeTab, setActiveTab] = useState<'students' | 'staff'>(initialTab)
  const [currentDate, setCurrentDate] = useState<string>(initialDate)
  const [attendance, setAttendance] = useState<StudentAttendanceRow[]>(initialAttendance)
  const [staffEntries, setStaffEntries] = useState<StaffTimeEntryRow[]>(initialStaffEntries)
  const [openEntries, setOpenEntries] = useState<StaffTimeEntryRow[]>(initialOpenEntries)

  const [searchQuery, setSearchQuery] = useState('')
  const [selectedClassId, setSelectedClassId] = useState<string>('all')
  const [isPending, startTransition] = useTransition()
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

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

  // Filter students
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
          setActionMessage({ type: 'error', text: data.error || 'Failed to record check.' })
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
        }
      } catch {
        setActionMessage({ type: 'error', text: 'Network error recording check.' })
      }
    })
  }

  // Staff 1-Tap Clock-In / Clock-Out
  const handleStaffClock = async (staffMemberId: string, direction: 'in' | 'out') => {
    setActionMessage(null)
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
          setActionMessage({ type: 'error', text: data.error || 'Failed to update time clock.' })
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
      } catch {
        setActionMessage({ type: 'error', text: 'Network error updating time clock.' })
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
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-[var(--emerald-dark)]">
              {schoolName || 'School'}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Timestamped arrivals, departures, and staff time clock in {timeZone}.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-1 rounded-lg bg-slate-200/80 p-1">
          <button
            onClick={() => {
              setActiveTab('students')
              setActionMessage(null)
            }}
            className={`flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition ${
              activeTab === 'students'
                ? 'bg-white text-[var(--navy)] shadow-sm'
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
            className={`flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition ${
              activeTab === 'staff'
                ? 'bg-white text-[var(--navy)] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="h-4 w-4" />
            Staff Time Clock
            {openEntries.length > 0 && (
              <span className="ml-1 rounded-full bg-[var(--emerald)] px-1.5 py-0.2 text-[10px] font-bold text-white">
                {openEntries.length}
              </span>
            )}
          </button>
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
          <button
            onClick={() => {
              setExportRange({ from: currentDate, to: currentDate })
              setShowExportModal(true)
            }}
            className="flex items-center gap-2 rounded-lg border border-[var(--line)] bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-slate-500" />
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
            <div className="flex items-center gap-2">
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
            </div>
          </div>

          {/* Roster Cards / Table (1-Tap Big Touch Targets for Classroom Door Tablet) */}
          <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-white shadow-sm">
            <div className="divide-y divide-[var(--line)]">
              {filteredStudents.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No students found matching your search or filter.
                </div>
              ) : (
                filteredStudents.map((student) => {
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

                  return (
                    <div
                      key={student.id}
                      className="flex flex-col gap-4 p-4 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                    >
                      {/* Learner Info */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-3">
                          <h3 className="font-semibold text-[var(--navy)] text-base">
                            {student.last_name}, {student.first_name}
                          </h3>
                          {isCheckedOut ? (
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                              Departed {checkOutTime}
                            </span>
                          ) : isCheckedIn ? (
                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-[var(--emerald-dark)]">
                              Arrived {checkInTime}
                            </span>
                          ) : (
                            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                              Not Arrived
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
                        </div>
                      </div>

                      {/* Big Touch-Friendly Door Tablet Action Buttons */}
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => handleStudentCheck(student.id, 'in')}
                          disabled={isPending}
                          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition active:scale-95 disabled:opacity-50 ${
                            isCheckedIn
                              ? 'bg-emerald-50 text-[var(--emerald-dark)] border border-emerald-300 hover:bg-emerald-100'
                              : 'bg-[var(--emerald)] text-white hover:bg-[var(--emerald-dark)]'
                          }`}
                        >
                          <LogIn className="h-4 w-4" />
                          {isCheckedIn ? 'Arrived (Re-stamp)' : 'Check In'}
                        </button>

                        <button
                          onClick={() => handleStudentCheck(student.id, 'out')}
                          disabled={isPending || (!att?.check_in_at && !isCheckedIn)}
                          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition active:scale-95 disabled:opacity-40 ${
                            isCheckedOut
                              ? 'bg-slate-100 text-slate-800 border border-slate-300'
                              : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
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
              <span className="rounded-full bg-[var(--emerald)] px-2.5 py-0.5 text-xs font-bold text-white">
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

                  return (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between rounded-lg border border-emerald-300 bg-white p-3 shadow-xs"
                    >
                      <div>
                        <p className="font-semibold text-[var(--navy)]">
                          {entry.staff_members?.name || entry.staff_members?.email || 'Staff Member'}
                        </p>
                        <p className="text-xs text-slate-500">
                          Since {inTime} ({duration})
                        </p>
                      </div>
                      <button
                        onClick={() => handleStaffClock(entry.staff_member_id, 'out')}
                        disabled={isPending}
                        className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700 active:scale-95"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Clock Out
                      </button>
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
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-[var(--emerald-dark)]">
                            On Clock
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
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
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-[var(--emerald-dark)]">
                                In Progress
                              </span>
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
                            <button
                              onClick={() => openEditModal(entry)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[var(--navy)]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>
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
    </div>
  )
}
