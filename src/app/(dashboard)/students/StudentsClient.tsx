'use client'

import { getArchetypeVocabulary } from '@/lib/archetype-taxonomy'
import type { SchoolArchetype } from '@/lib/modules'
import { useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import Link from 'next/link'
import { GRADE_OPTIONS } from '@/lib/families'
import { gradeChoiceLabel, matchGrade, type GradeChoice } from '@/lib/grades'
import FieldTripEmergencySheet from '@/components/students/FieldTripEmergencySheet'
import EmergencySheet, { type EmergencySheetSchool } from '@/components/students/EmergencySheet'
import KioskBadgeSheet from '@/components/students/KioskBadgeSheet'
import StateLicensingPacket from '@/components/students/StateLicensingPacket'
import type { FieldTripStudent } from '@/lib/field-trip-server'
import type { EmergencySheetData } from '@/lib/emergency-sheet'
import { buildCentralRecord } from '@/lib/central-student-record'
import {
  Users,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'

const ATTENDANCE_STATUSES = [
  { value: 'present', label: 'Present', icon: CheckCircle2, color: 'text-green-700', bg: 'bg-green-50' },
  { value: 'absent', label: 'Absent', icon: XCircle, color: 'text-red-600', bg: 'bg-red-50' },
  { value: 'late', label: 'Late', icon: Clock, color: 'text-amber-700', bg: 'bg-amber-50' },
  { value: 'excused', label: 'Excused', icon: AlertCircle, color: 'text-blue-600', bg: 'bg-blue-50' },
]

interface Student {
  id: string
  first_name: string
  last_name: string
  grade_level: string
  family_id: string | null
  date_of_birth: string
  enrollment_date: string
  status: 'active' | 'inactive'
  notes: string
  /** 'pending_payment' until the admission fee is paid or the school admits the child. */
  admission_status?: string | null
}

type FormState = {
  first_name: string
  last_name: string
  grade_level: string
  grade_id: string
  family_id: string
  date_of_birth: string
  notes: string
  status: 'active' | 'inactive'
}

const emptyStudent: FormState = {
  first_name: '',
  last_name: '',
  grade_level: '',
  grade_id: '',
  family_id: '',
  date_of_birth: '',
  notes: '',
  status: 'active',
}

function normalizeStudent(student: Student): Student {
  return {
    ...student,
    first_name: student.first_name ?? '',
    last_name: student.last_name ?? '',
    grade_level: student.grade_level ?? '',
    family_id: student.family_id ?? null,
    date_of_birth: student.date_of_birth ?? '',
    enrollment_date: student.enrollment_date ?? '',
    notes: student.notes ?? '',
    status: student.status ?? 'active',
  }
}

const fullName = (s: Pick<Student, 'first_name' | 'last_name'>) => `${s.first_name} ${s.last_name}`.trim()
const label = 'mb-1 block text-sm font-medium text-[var(--navy)]'

interface Props {
  initialStudents: Student[]
  initialAttendance: Record<string, string>
  // The school's calendar day (YYYY-MM-DD), so attendance is saved against the right date.
  today: string
  classes?: { id: string; name: string; student_ids: string[] }[]
  // Every child belongs to a family, so adding a student means choosing one.
  families?: { id: string; name: string }[]
  // The school's grades with their admission fees; empty until the school sets them up.
  grades?: GradeChoice[]
  currency?: string
  // Print-ready emergency roster for off-site trips, built from enrolment details.
  emergencyRoster?: FieldTripStudent[]
  // Full per-learner compliance packets for the emergency sheet / field-trip binder.
  emergencySheets?: EmergencySheetData[]
  emergencySchool?: EmergencySheetSchool
  schoolName?: string
  schoolModel?: SchoolArchetype
  linkedRecordId?: string
}

export default function StudentsClient({
  initialStudents,
  initialAttendance,
  today,
  classes = [],
  families = [],
  grades = [],
  currency = 'USD',
  emergencyRoster = [],
  emergencySheets = [],
  emergencySchool = { name: '', logoUrl: null, phone: null, email: null, address: null, website: null },
  schoolName,
  schoolModel = 'custom',
  linkedRecordId,
}: Props) {
  const [students, setStudents] = useState<Student[]>(() => initialStudents.map(normalizeStudent))
  const [attendance, setAttendance] = useState<Record<string, string>>(initialAttendance)
  const [search, setSearch] = useState('')
  const [classFilter, setClassFilter] = useState('')
  const vocabulary = getArchetypeVocabulary(schoolModel)
  const people = vocabulary.learnerPlural.toLowerCase()
  const [statusFilter, setStatusFilter] = useState<'active' | 'inactive' | 'all'>(() =>
    linkedRecordId && initialStudents.some((student) => student.id === linkedRecordId && student.status === 'inactive')
      ? 'inactive'
      : 'active',
  )
  const [showAddModal, setShowAddModal] = useState(false)
  const [editStudent, setEditStudent] = useState<Student | null>(null)
  const [form, setForm] = useState<FormState>(emptyStudent)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [savingAttendance, setSavingAttendance] = useState(false)
  const [attendanceSaved, setAttendanceSaved] = useState(false)
  const [attendanceError, setAttendanceError] = useState('')
  const [expandedStudent, setExpandedStudent] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'roster' | 'attendance'>('roster')
  const isMicroschool = schoolModel === 'microschool'

  const refreshStudents = useCallback(async () => {
    const res = await fetch('/api/students')
    const data = await res.json()
    setStudents((data.students || []).map(normalizeStudent))
  }, [])

  const classNames = (studentId: string) =>
    classes.filter((c) => c.student_ids.includes(studentId)).map((c) => c.name)

  const activeStudents = students.filter((s) => s.status === 'active')
  const inactiveCount = students.length - activeStudents.length
  // Per-learner compliance packets, keyed by student id for the row-level print button.
  const sheetsById = new Map(emergencySheets.map((sheet) => [sheet.id, sheet]))
  // The binder prints a full sheet per active learner who has a compliance packet.
  const activeSheets = activeStudents
    .map((s) => sheetsById.get(s.id))
    .filter((sheet): sheet is EmergencySheetData => Boolean(sheet))
  const familyName = (id: string | null) => families.find((f) => f.id === id)?.name ?? ''
  const presentCount = activeStudents.filter((s) =>
    ['present', 'late'].includes(attendance[s.id] ?? ''),
  ).length

  const q = search.toLowerCase()
  const filteredStudents = students.filter(
    (s) =>
      (statusFilter === 'all' || (s.status === 'active') === (statusFilter === 'active')) &&
      (!classFilter || classes.find((c) => c.id === classFilter)?.student_ids.includes(s.id)) &&
      (fullName(s).toLowerCase().includes(q) || s.grade_level.toLowerCase().includes(q)),
  )

  const openAdd = () => {
    setSaveError('')
    setForm(emptyStudent)
    setEditStudent(null)
    setShowAddModal(true)
  }
  const openEdit = (s: Student) => {
    const student = normalizeStudent(s)
    setSaveError('')
    setForm({
      first_name: student.first_name,
      last_name: student.last_name,
      grade_level: student.grade_level,
      grade_id: matchGrade(grades, student.grade_level)?.id ?? '',
      family_id: student.family_id ?? '',
      date_of_birth: student.date_of_birth,
      notes: student.notes,
      status: student.status,
    })
    setEditStudent(student)
    setShowAddModal(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setSaveError('')
    try {
      const response = await fetch('/api/students', {
        method: editStudent ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editStudent ? { id: editStudent.id, ...form } : form),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok)
        throw new Error(result.error || 'Your student could not be saved. Please try again.')
      await refreshStudents()
      setShowAddModal(false)
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : 'Your student could not be saved. Please try again.',
      )
    } finally {
      setSaving(false)
    }
  }

  // Deactivating keeps the student's records and class history but removes them from active lists,
  // portals and attendance. It can be undone.
  const setStatus = async (student: Student, status: 'active' | 'inactive') => {
    setActionError('')
    setNotice(null)
    try {
      const response = await fetch('/api/students', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: student.id, status }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Could not update this student.')
      setStudents((prev) => prev.map((s) => (s.id === student.id ? { ...s, status } : s)))
      setNotice(
        status === 'inactive'
          ? { text: `${fullName(student)} is now inactive.`, undo: () => void setStatus(student, 'active') }
          : { text: `${fullName(student)} is active again.` },
      )
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not update this student.')
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setActionError('')
    try {
      const response = await fetch(`/api/students?id=${deleteTarget.id}`, { method: 'DELETE' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not delete this student.')
      setStudents((prev) => prev.filter((s) => s.id !== deleteTarget.id))
      setNotice({ text: `${fullName(deleteTarget)} was deleted.` })
      setDeleteTarget(null)
      setShowAddModal(false)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not delete this student.')
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  const handleAttendanceChange = (studentId: string, status: string) => {
    setAttendance((prev) => ({ ...prev, [studentId]: status }))
    setAttendanceSaved(false)
  }

  const markAllPresent = () => {
    setAttendance((prev) => ({
      ...prev,
      ...Object.fromEntries(activeStudents.filter((s) => !prev[s.id]).map((s) => [s.id, 'present'])),
    }))
    setAttendanceSaved(false)
  }

  const saveAttendance = async () => {
    setSavingAttendance(true)
    setAttendanceError('')
    try {
      const records = Object.entries(attendance).map(([student_id, status]) => ({
        student_id,
        date: today,
        status,
      }))
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ records }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || 'Attendance could not be saved. Please try again.')
      }
      setAttendanceSaved(true)
      setTimeout(() => setAttendanceSaved(false), 3000)
    } catch (error) {
      setAttendanceError(
        error instanceof Error ? error.message : 'Attendance could not be saved. Please try again.',
      )
    } finally {
      setSavingAttendance(false)
    }
  }

  const rosterShown = activeTab === 'roster'
  const todayLabel = new Date(`${today}T12:00:00`).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      {(
        <>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-[var(--navy)]">{vocabulary.learnerPlural}</h1>
              <p className="mt-1 text-sm text-[var(--slate)]">
                {activeStudents.length} active
                {Object.keys(attendance).length > 0 && ` · ${presentCount} present today`}
                {inactiveCount > 0 && ` · ${inactiveCount} inactive`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <FieldTripEmergencySheet roster={emergencyRoster} schoolName={schoolName} />
              <EmergencySheet sheets={activeSheets} school={emergencySchool} binder />
              <KioskBadgeSheet
                students={activeStudents.map((s) => ({
                  id: s.id,
                  first_name: s.first_name,
                  last_name: s.last_name,
                  grade_level: s.grade_level,
                }))}
                schoolName={schoolName}
              />
              <Button onClick={openAdd}>
                <Plus className="mr-2 h-4 w-4" />
                Add {vocabulary.learnerSingular.toLowerCase()}
              </Button>
            </div>
          </div>

          <div className="flex border-b border-[var(--line)]">
            {(['roster', 'attendance'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                aria-pressed={activeTab === tab}
                className={`-mb-px border-b-2 px-5 py-2.5 text-sm font-medium transition-colors ${activeTab === tab ? 'border-[var(--emerald)] text-[var(--emerald-dark)]' : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'}`}
              >
                {tab === 'roster' ? 'Roster' : 'Attendance'}
              </button>
            ))}
          </div>
        </>
      )}

      {actionError && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {actionError}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-lg bg-[var(--bg-soft)] px-4 py-2.5 text-sm text-[var(--navy)]"
        >
          {notice.text}
          {notice.undo && (
            <button className="font-semibold underline" onClick={notice.undo}>
              Undo
            </button>
          )}
        </p>
      )}

      {rosterShown && (
        <>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
            <label className="space-y-1">
              <span className="block text-xs font-semibold text-[var(--navy)]">Search</span>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--slate-light)]" aria-hidden />
                <Input
                  type="search"
                  placeholder={`Search ${people}`}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
            </label>
            {classes.length > 0 && (
              <label className="space-y-1">
                <span className="block text-xs font-semibold text-[var(--navy)]">{vocabulary.classGroupSingular}</span>
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
                >
                  <option value="">All {vocabulary.classGroupPlural.toLowerCase()}</option>
                  {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            )}
            <label className="space-y-1">
              <span className="block text-xs font-semibold text-[var(--navy)]">Status</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive ({inactiveCount})</option>
                <option value="all">All statuses</option>
              </select>
            </label>
          </div>

          {filteredStudents.length === 0 ? (
            <div className="rounded-[13px] border border-dashed border-[var(--line)] bg-white py-14 text-center">
              <Users className="mx-auto mb-3 h-10 w-10 text-[var(--slate-light)]" aria-hidden />
              <p className="font-medium text-[var(--navy)]">
                {students.length ? `No matching ${people}` : `No ${people} enrolled yet`}
              </p>
              {!search && !classFilter && (
                <Button className="mt-4" onClick={openAdd}>
                  <Plus className="mr-2 h-4 w-4" />
                  Add your first student
                </Button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-[var(--line)] overflow-hidden rounded-[13px] border border-[var(--line)] bg-white">
              {filteredStudents.map((student) => {
                const family = familyName(student.family_id)
                const inactive = student.status === 'inactive'
                const inClasses = classNames(student.id)
                const open = expandedStudent === student.id
                return (
                  <li
                    key={student.id}
                    id={`record-${student.id}`}
                    className={`${inactive ? 'bg-[var(--bg)]' : ''} scroll-mt-4 ${student.id === linkedRecordId ? 'relative z-10 ring-2 ring-inset ring-[var(--emerald)]' : ''}`}
                  >
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:flex-nowrap">
                      <div
                        aria-hidden
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-soft)] text-sm font-bold text-[var(--slate)]"
                      >
                        {student.first_name[0]}
                        {student.last_name[0]}
                      </div>
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setExpandedStudent(open ? null : student.id)}
                        className="min-w-0 flex-1 basis-56 text-left"
                      >
                        <span className="flex items-center gap-2">
                          <span className={`truncate font-semibold ${inactive ? 'text-[var(--slate)]' : 'text-[var(--navy)]'}`}>
                            {fullName(student)}
                          </span>
                          {inactive && (
                            <Badge variant="secondary" className="text-xs">
                              Inactive
                            </Badge>
                          )}
                          {open ? (
                            <ChevronUp className="h-4 w-4 shrink-0 text-[var(--slate-light)]" aria-hidden />
                          ) : (
                            <ChevronDown className="h-4 w-4 shrink-0 text-[var(--slate-light)]" aria-hidden />
                          )}
                        </span>
                        <span className="mt-0.5 block truncate text-sm text-[var(--slate)]">
                          {[
                            student.grade_level || 'No grade',
                            student.admission_status === 'pending_payment' ? 'Awaiting admission fee' : null,
                            inClasses.length ? inClasses.join(', ') : null,
                            family ? `Family: ${family}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                        {!inactive && !student.family_id && (
                          <span className="mt-1.5 flex flex-wrap gap-1.5">
                            <span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                              No family
                            </span>
                          </span>
                        )}
                      </button>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          aria-label={`Edit ${fullName(student)}`}
                          onClick={() => openEdit(student)}
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setStatus(student, inactive ? 'active' : 'inactive')}
                        >
                          {inactive ? 'Reactivate' : 'Deactivate'}
                        </Button>
                      </div>
                    </div>
                    {open && (
                      <dl className="grid gap-4 border-t border-[var(--line)] bg-[var(--bg)] px-4 py-3 text-sm sm:grid-cols-3">
                        {[
                          ['Family', family],
                          ['Date of birth', student.date_of_birth],
                        ].map(([term, value]) => (
                          <div key={term}>
                            <dt className="mb-0.5 text-xs text-[var(--slate)]">{term}</dt>
                            <dd className="break-words text-[var(--navy)]">{value || '—'}</dd>
                          </div>
                        ))}
                        {isMicroschool && sheetsById.has(student.id) && (() => {
                          const sheet = sheetsById.get(student.id)!
                          return (
                            <div className="sm:col-span-3 rounded-[10px] border border-[var(--line)] bg-white p-3">
                              <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-[var(--slate)]">
                                Central Record
                              </p>
                              <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                                {[
                                  ['Preferred name', sheet.preferredName],
                                  ['Grade', sheet.grade],
                                  ['Classroom', sheet.classroom],
                                  ['Allergies', sheet.medical.allergies],
                                  ['Dietary restrictions', sheet.medical.dietaryRestrictions],
                                  ['Daily medications', sheet.medical.dailyMedications],
                                  ['Medical conditions', sheet.medical.medicalConditions],
                                  ['Pediatrician', sheet.medical.pediatricianName],
                                  ['Hospital preference', sheet.medical.hospitalPreference],
                                  ['Primary guardian', sheet.primaryGuardian?.name ?? null],
                                  ['Guardian phone', sheet.primaryGuardian?.phone ?? null],
                                  ['Guardian email', sheet.primaryGuardian?.email ?? null],
                                  ['Emergency contact', sheet.emergencyContacts[0]?.name ?? null],
                                  ['Emergency phone', sheet.emergencyContacts[0]?.phone ?? null],
                                  ['Consent authorized', sheet.consent.emergencyCareAuthorized ? 'Yes' : 'No'],
                                  ['Consent signed by', sheet.consent.signedBy],
                                ].map(([label, value]) => (
                                  <div key={label as string} className="py-0.5">
                                    <span className="text-[11px] text-[var(--slate)]">{label}: </span>
                                    <span className="text-[12px] text-[var(--navy)]">{(value as string | null) || '—'}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )
                        })()}
                        {student.notes && (
                          <div className="sm:col-span-3">
                            <dt className="mb-0.5 text-xs text-[var(--slate)]">Notes</dt>
                            <dd className="whitespace-pre-wrap text-[var(--navy)]">{student.notes}</dd>
                          </div>
                        )}
                        {sheetsById.has(student.id) && (
                          <div className="sm:col-span-3">
                            <EmergencySheet
                              sheets={[sheetsById.get(student.id)!]}
                              school={emergencySchool}
                            />
                          </div>
                        )}
                        {isMicroschool && sheetsById.has(student.id) && (
                          <div className="sm:col-span-3">
                            <StateLicensingPacket
                              record={buildCentralRecord(
                                {
                                  id: student.id,
                                  firstName: student.first_name,
                                  lastName: student.last_name,
                                  birthDate: student.date_of_birth,
                                  grade: student.grade_level,
                                  ...(() => {
                                    const sheet = sheetsById.get(student.id)!
                                    return {
                                      preferredName: sheet.preferredName ?? undefined,
                                      classroom: sheet.classroom ?? undefined,
                                      photoUrl: sheet.photoUrl ?? undefined,
                                      guardians: sheet.guardians,
                                      emergencyContacts: sheet.emergencyContacts,
                                      pickupPeople: sheet.pickupPeople,
                                      allergies: sheet.medical.allergies ?? undefined,
                                      dietaryRestrictions: sheet.medical.dietaryRestrictions ?? undefined,
                                      dailyMedications: sheet.medical.dailyMedications ?? undefined,
                                      medicalConditions: sheet.medical.medicalConditions ?? undefined,
                                      carriesEpipen: sheet.medical.carriesEpipen,
                                      epipenLocation: sheet.medical.epipenLocation ?? undefined,
                                      pediatricianName: sheet.medical.pediatricianName ?? undefined,
                                      pediatricianPhone: sheet.medical.pediatricianPhone ?? undefined,
                                      hospitalPreference: sheet.medical.hospitalPreference ?? undefined,
                                      consentSignedBy: sheet.consent.signedBy ?? undefined,
                                      consentSignedAt: sheet.consent.signedAt ?? undefined,
                                      emergencyCareOk: sheet.consent.emergencyCareAuthorized,
                                    }
                                  })(),
                                },
                                today,
                              )}
                              schoolToday={today}
                              studentName={fullName(student)}
                            />
                          </div>
                        )}
                      </dl>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      {activeTab === 'attendance' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[var(--slate)]">
              Attendance for <span className="font-medium text-[var(--navy)]">{todayLabel}</span>
            </p>
            <div className="flex items-center gap-3">
              {attendanceSaved && (
                <span role="status" className="text-sm font-medium text-green-700">
                  Saved
                </span>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={markAllPresent}
                disabled={!activeStudents.some((s) => !attendance[s.id])}
              >
                Mark all present
              </Button>
              <Button onClick={saveAttendance} disabled={savingAttendance} size="sm">
                {savingAttendance ? 'Saving…' : 'Save attendance'}
              </Button>
            </div>
          </div>
          {attendanceError && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {attendanceError}
            </p>
          )}
          {activeStudents.length === 0 ? (
            <div className="rounded-[13px] border border-dashed border-[var(--line)] bg-white py-12 text-center">
              <p className="text-[var(--slate)]">No active students to mark attendance for.</p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--line)] overflow-hidden rounded-[13px] border border-[var(--line)] bg-white">
              {activeStudents.filter((s) => s.admission_status !== 'pending_payment').map((student) => {
                const currentStatus = attendance[student.id] || ''
                return (
                  <li key={student.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="truncate font-medium text-[var(--navy)]">{fullName(student)}</p>
                      <p className="text-xs text-[var(--slate)]">{student.grade_level || 'No grade'}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {ATTENDANCE_STATUSES.map(({ value, label: text, icon: Icon, color, bg }) => (
                        <button
                          key={value}
                          aria-pressed={currentStatus === value}
                          onClick={() => handleAttendanceChange(student.id, value)}
                          className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${currentStatus === value ? `${bg} ${color} border-current` : 'border-[var(--line)] bg-white text-[var(--slate)] hover:border-[var(--slate-light)]'}`}
                        >
                          <Icon className="h-3.5 w-3.5" aria-hidden />
                          {text}
                        </button>
                      ))}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}

      <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editStudent ? 'Edit student' : 'Add student'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            {saveError && (
              <p role="alert" className="text-sm text-red-700">
                {saveError}
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={label}>First name *</label>
                <Input
                  value={form.first_name}
                  onChange={(e) => setForm((f) => ({ ...f, first_name: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className={label}>Last name *</label>
                <Input
                  value={form.last_name}
                  onChange={(e) => setForm((f) => ({ ...f, last_name: e.target.value }))}
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={label}>Grade</label>
                {grades.length > 0 ? (
                  <Select
                    value={form.grade_id}
                    disabled={editStudent?.admission_status === 'pending_payment'}
                    onValueChange={(v) =>
                      setForm((f) => ({
                        ...f,
                        grade_id: v,
                        grade_level: grades.find((g) => g.id === v)?.name ?? '',
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select grade" />
                    </SelectTrigger>
                    <SelectContent>
                      {grades.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {gradeChoiceLabel(g, currency)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Select
                    value={form.grade_level}
                    onValueChange={(v) => setForm((f) => ({ ...f, grade_level: v }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select grade" />
                    </SelectTrigger>
                    <SelectContent>
                      {GRADE_OPTIONS.map((g) => (
                        <SelectItem key={g} value={g}>
                          {g}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                {editStudent?.admission_status === 'pending_payment' && (
                  <p className="mt-1 text-xs text-[var(--slate)]">
                    The grade can change once the admission fee is paid.
                  </p>
                )}
              </div>
              <div>
                <label className={label}>Date of birth</label>
                <Input
                  type="date"
                  value={form.date_of_birth}
                  onChange={(e) => setForm((f) => ({ ...f, date_of_birth: e.target.value }))}
                />
              </div>
            </div>
            <div>
              <label className={label}>Family *</label>
              {families.length === 0 ? (
                <p className="rounded-lg bg-[var(--bg)] px-3 py-2 text-sm text-[var(--slate)]">
                  Add a family first.{' '}
                  <Link className="font-medium text-[var(--navy)] underline" href="/families">
                    Go to Families
                  </Link>
                </p>
              ) : (
                <select
                  required
                  value={form.family_id}
                  onChange={(e) => setForm((f) => ({ ...f, family_id: e.target.value }))}
                  className="h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
                >
                  <option value="">Choose a family</option>
                  {families.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              )}
              <p className="mt-1 text-xs text-[var(--slate)]">
                To change a child&apos;s login or the parent&apos;s details, open the family under People, Families.
              </p>
            </div>
            <div>
              <label className={label}>Notes</label>
              <Textarea
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Learning notes, allergies, special considerations..."
                className="h-20"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {editStudent && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(editStudent)}
                  className="mr-auto text-sm font-medium text-red-600 hover:underline"
                >
                  Delete student…
                </button>
              )}
              <Button
                type="button"
                variant="outline"
                className={editStudent ? '' : 'flex-1'}
                onClick={() => setShowAddModal(false)}
              >
                Cancel
              </Button>
              <Button type="submit" className={editStudent ? '' : 'flex-1'} disabled={saving}>
                {saving ? 'Saving…' : editStudent ? 'Save changes' : 'Add student'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Delete {deleteTarget ? fullName(deleteTarget) : 'student'}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm leading-6 text-[var(--slate)]">
            This permanently deletes the student and their attendance records, and removes them from
            every class. It can’t be undone. To keep their history, deactivate them instead.
          </p>
          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            {deleteTarget?.status === 'active' && (
              <Button
                variant="outline"
                disabled={deleting}
                onClick={() => {
                  const target = deleteTarget
                  setDeleteTarget(null)
                  setShowAddModal(false)
                  void setStatus(target, 'inactive')
                }}
              >
                Deactivate instead
              </Button>
            )}
            <Button variant="destructive" onClick={confirmDelete} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Delete permanently'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
