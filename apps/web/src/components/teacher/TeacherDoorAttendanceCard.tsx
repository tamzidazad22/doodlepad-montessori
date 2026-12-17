'use client'

import { useState, useEffect, useTransition } from 'react'
import {
  Clock,
  LogIn,
  LogOut,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  Search,
} from 'lucide-react'
import {
  formatTimeInSchoolZone,
  computeShiftDurationMinutes,
  formatShiftDuration,
  type StudentAttendanceRow,
  type StaffTimeEntryRow,
} from '@/lib/attendance-timeclock'
import {
  getStudentAdvanceNoticeForDate,
  type AdvanceAbsence,
} from '@/lib/advance-absences'
import { AdvanceNoticeBadge } from '@/components/attendance/AdvanceNoticeBadge'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { formatGradeLabel } from '@/lib/grades'
import { PickupsDialog } from '@/components/attendance/PickupsDialog'
import { AttendanceHealthAlerts } from '@/components/attendance/AttendanceHealthAlerts'

type TeacherStudent = {
  id: string
  first_name: string
  last_name: string
  grade_level?: string | null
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

export function TeacherDoorAttendanceCard({
  students,
  timeZone,
  today,
  showStudentAttendance = true,
}: {
  students: TeacherStudent[]
  timeZone: string
  today: string
  showStudentAttendance?: boolean
}) {
  const [attendance, setAttendance] = useState<StudentAttendanceRow[]>([])
  const [advanceNotices, setAdvanceNotices] = useState<AdvanceAbsence[]>([])
  const [pickupsFor, setPickupsFor] = useState<TeacherStudent | null>(null)
  const [openEntry, setOpenEntry] = useState<StaffTimeEntryRow | null>(null)
  const [loading, setLoading] = useState(true)
  const [isPending, startTransition] = useTransition()
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [search, setSearch] = useState('')

  // Load today's attendance and teacher's time clock status
  const loadData = async () => {
    try {
      const [attRes, timeRes] = await Promise.all([
        showStudentAttendance ? fetch(`/api/attendance?date=${today}`) : null,
        fetch(`/api/time-clock?from=${today}&to=${today}`),
      ])

      if (attRes?.ok) {
        const attJson = await attRes.json()
        setAttendance(attJson.attendance || [])
        setAdvanceNotices(attJson.advance_notices || [])
      }

      if (timeRes.ok) {
        const timeJson = await timeRes.json()
        setOpenEntry(timeJson.open_entry || null)
      }
    } catch {
      // Quiet fail on initial mount
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [today, showStudentAttendance])

  // Map student_id -> attendance row
  const attendanceMap = new Map<string, StudentAttendanceRow>()
  for (const r of attendance) {
    attendanceMap.set(r.student_id, r)
  }

  // Teacher 1-tap self clock in / out
  const handleTeacherClock = async (direction: 'in' | 'out') => {
    setActionMessage(null)
    startTransition(async () => {
      try {
        const res = await fetch('/api/time-clock', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ direction }),
        })

        const data = await res.json()
        if (!res.ok) {
          setActionMessage({ type: 'error', text: data.error || 'Failed to update time clock.' })
          return
        }

        if (direction === 'in') {
          setOpenEntry(data.entry || null)
          setActionMessage({ type: 'success', text: 'You are now clocked in!' })
        } else {
          setOpenEntry(null)
          setActionMessage({ type: 'success', text: 'You are now clocked out.' })
        }
      } catch {
        setActionMessage({ type: 'error', text: 'Network error updating time clock.' })
      }
    })
  }

  // Student 1-tap check-in / check-out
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
            date: today,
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

  const filteredStudents = students.filter((s) => {
    const name = `${s.first_name} ${s.last_name}`.toLowerCase()
    return name.includes(search.toLowerCase())
  })

  const shiftDuration = openEntry
    ? formatShiftDuration(
        computeShiftDurationMinutes(openEntry.clock_in_at, new Date().toISOString()),
      )
    : null

  return (
    <section className="rounded-xl border border-[var(--line)] bg-white p-5 shadow-sm space-y-5">
      {/* Teacher Time Clock Header Card */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[var(--navy)]" />
            <h2 className="text-sm font-bold text-[var(--navy)]">My Time Clock</h2>
            {openEntry ? (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-[var(--emerald-dark)]">
                On the Clock ({shiftDuration})
              </span>
            ) : (
              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600">
                Off Clock
              </span>
            )}
          </div>
          {openEntry && (
            <p className="mt-1 text-xs text-slate-500">
              Clocked in at {formatTimeInSchoolZone(openEntry.clock_in_at, timeZone)} ({timeZone})
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {openEntry ? (
            <button
              onClick={() => handleTeacherClock('out')}
              disabled={isPending}
              className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-700 active:scale-95 disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Clock Out
            </button>
          ) : (
            <button
              onClick={() => handleTeacherClock('in')}
              disabled={isPending}
              className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[var(--navy)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--navy-hover)] active:scale-95 disabled:opacity-50"
            >
              <LogIn className="h-3.5 w-3.5" />
              Clock In
            </button>
          )}
        </div>
      </div>

      {/* Action Notification */}
      {actionMessage && (
        <div
          className={`flex items-center gap-2 rounded-lg p-2.5 text-xs font-medium ${
            actionMessage.type === 'success'
              ? 'bg-emerald-50 text-[var(--emerald-dark)] border border-emerald-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          {actionMessage.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <AlertCircle className="h-4 w-4" />
          )}
          <span>{actionMessage.text}</span>
        </div>
      )}

      {/* Student Check-In Section */}
      {showStudentAttendance && <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-[var(--navy)]" />
            <h3 className="font-semibold text-sm text-[var(--navy)]">Class Arrival & Departure</h3>
            <span className="text-xs text-slate-500">({students.length} assigned learners)</span>
          </div>

          {students.length > 5 && (
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search learners..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="rounded-lg border border-[var(--line)] py-1 pl-8 pr-3 text-xs focus:outline-none focus:ring-1 focus:ring-[var(--emerald)]"
              />
            </div>
          )}
        </div>

        {loading ? (
          <p className="text-xs text-slate-400 py-3">Loading class attendance...</p>
        ) : students.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            No learners currently assigned to your classes.
          </p>
        ) : (
          <div className="divide-y divide-[var(--line)] border border-[var(--line)] rounded-lg overflow-hidden">
            {filteredStudents.map((student) => {
              const att = attendanceMap.get(student.id)
              const checkInTime = att?.check_in_at
                ? formatTimeInSchoolZone(att.check_in_at, timeZone)
                : null
              const checkOutTime = att?.check_out_at
                ? formatTimeInSchoolZone(att.check_out_at, timeZone)
                : null
              const isCheckedIn = Boolean(att?.check_in_at && !att?.check_out_at)
              const isCheckedOut = Boolean(att?.check_out_at)
              const notice = getStudentAdvanceNoticeForDate(advanceNotices, student.id, today)

              return (
                <div
                  key={student.id}
                  className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-sm text-slate-900">
                        {student.first_name} {student.last_name}
                      </span>
                      {isCheckedOut ? (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          Departed {checkOutTime}
                        </span>
                      ) : isCheckedIn ? (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-[var(--emerald-dark)]">
                          Arrived {checkInTime}
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                          Not Arrived
                        </span>
                      )}
                      {notice && <AdvanceNoticeBadge notice={notice} />}
                      <AttendanceHealthAlerts student={student} />
                    </div>
                    {student.grade_level && (
                      <p className="text-[11px] text-slate-400">{formatGradeLabel(student.grade_level)}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPickupsFor(student)}
                      className="flex w-full sm:w-auto min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      Pickups
                    </button>
                    {!att?.check_in_at && (
                      <button
                        type="button"
                        onClick={() => handleStudentCheck(student.id, 'in')}
                        disabled={isPending}
                        className="flex w-full sm:w-auto min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95 disabled:opacity-50"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        Check in
                      </button>
                    )}
                    {isCheckedIn && (
                      <button
                        type="button"
                        onClick={() => handleStudentCheck(student.id, 'out')}
                        disabled={isPending}
                        className="flex w-full sm:w-auto min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95 disabled:opacity-50"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Check out
                      </button>
                    )}
                    {att?.check_in_at && (
                      <DropdownMenu.Root>
                        <DropdownMenu.Trigger asChild>
                          <button
                            type="button"
                            disabled={isPending}
                            className="w-full sm:w-auto min-h-[44px] rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
                          >
                            Undo / fix time
                          </button>
                        </DropdownMenu.Trigger>
                        <DropdownMenu.Portal>
                          <DropdownMenu.Content
                            align="end"
                            sideOffset={4}
                            className="z-50 min-w-44 rounded-lg border border-[var(--line)] bg-white p-1 shadow-lg"
                          >
                            <DropdownMenu.Item
                              onSelect={() => handleStudentCheck(student.id, 'in')}
                              className="flex cursor-pointer items-center rounded-md px-3 py-2 text-xs text-slate-700 outline-none data-[highlighted]:bg-slate-100"
                            >
                              Record arrival time again
                            </DropdownMenu.Item>
                            {isCheckedOut && (
                              <DropdownMenu.Item
                                onSelect={() => handleStudentCheck(student.id, 'out')}
                                className="flex cursor-pointer items-center rounded-md px-3 py-2 text-xs text-slate-700 outline-none data-[highlighted]:bg-slate-100"
                              >
                                Record departure time again
                              </DropdownMenu.Item>
                            )}
                          </DropdownMenu.Content>
                        </DropdownMenu.Portal>
                      </DropdownMenu.Root>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>}

      {showStudentAttendance && pickupsFor && (
        <PickupsDialog
          studentId={pickupsFor.id}
          studentName={`${pickupsFor.first_name} ${pickupsFor.last_name}`}
          open={Boolean(pickupsFor)}
          onOpenChange={(open) => !open && setPickupsFor(null)}
        />
      )}
    </section>
  )
}
