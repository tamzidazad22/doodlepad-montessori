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
import { addDays } from '@/lib/week-calendar'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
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
  ChevronLeft,
  ChevronRight,
  Calendar,
  Download,
  Printer,
  SlidersHorizontal,
  MoreVertical,
  ClipboardList,
  QrCode,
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
  school_id?: string | null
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

type ColumnCategory =
  | 'Demographics'
  | 'Family & Contacts'
  | 'Medical & Health'
  | 'Emergency & Consent'
  | 'Administrative'

interface ReportColumn {
  id: string
  label: string
  category: ColumnCategory
  getValue: (
    s: Student,
    sheet: EmergencySheetData | undefined,
    extra: { classes: string[]; familyName: string },
  ) => string
}

const REPORT_COLUMNS: ReportColumn[] = [
  // Demographics
  { id: 'id', label: 'ID', category: 'Demographics', getValue: (s) => s.id },
  {
    id: 'fullName',
    label: 'Full Name',
    category: 'Demographics',
    getValue: (s) => `${s.first_name} ${s.last_name}`.trim(),
  },
  { id: 'firstName', label: 'First Name', category: 'Demographics', getValue: (s) => s.first_name },
  { id: 'lastName', label: 'Last Name', category: 'Demographics', getValue: (s) => s.last_name },
  {
    id: 'preferredName',
    label: 'Preferred Name',
    category: 'Demographics',
    getValue: (_s, sheet) => sheet?.preferredName || '',
  },
  {
    id: 'dateOfBirth',
    label: 'Date of Birth',
    category: 'Demographics',
    getValue: (s, sheet) => s.date_of_birth || sheet?.birthDate || '',
  },
  {
    id: 'age',
    label: 'Age',
    category: 'Demographics',
    getValue: (_s, sheet) => (sheet?.age != null ? String(sheet.age) : ''),
  },
  {
    id: 'gradeLevel',
    label: 'Grade Level',
    category: 'Demographics',
    getValue: (s, sheet) => s.grade_level || sheet?.grade || '',
  },
  {
    id: 'classes',
    label: 'Classes',
    category: 'Demographics',
    getValue: (_s, _sheet, extra) => extra.classes.join(', '),
  },
  { id: 'status', label: 'Status', category: 'Demographics', getValue: (s) => s.status },
  {
    id: 'enrollmentDate',
    label: 'Enrollment Date',
    category: 'Demographics',
    getValue: (s) => s.enrollment_date || '',
  },

  // Family & Guardians
  {
    id: 'familyName',
    label: 'Family Name',
    category: 'Family & Contacts',
    getValue: (_s, _sheet, extra) => extra.familyName,
  },
  {
    id: 'primaryGuardianName',
    label: 'Primary Guardian Name',
    category: 'Family & Contacts',
    getValue: (_s, sheet) => sheet?.primaryGuardian?.name || '',
  },
  {
    id: 'primaryGuardianRelationship',
    label: 'Primary Guardian Relationship',
    category: 'Family & Contacts',
    getValue: (_s, sheet) => sheet?.primaryGuardian?.relationship || '',
  },
  {
    id: 'primaryGuardianPhone',
    label: 'Primary Guardian Phone',
    category: 'Family & Contacts',
    getValue: (_s, sheet) => sheet?.primaryGuardian?.phone || '',
  },
  {
    id: 'primaryGuardianEmail',
    label: 'Primary Guardian Email',
    category: 'Family & Contacts',
    getValue: (_s, sheet) => sheet?.primaryGuardian?.email || '',
  },
  {
    id: 'primaryGuardianAddress',
    label: 'Primary Guardian Address',
    category: 'Family & Contacts',
    getValue: (_s, sheet) => sheet?.primaryGuardian?.address || '',
  },
  {
    id: 'secondaryGuardianName',
    label: 'Secondary Guardian Name',
    category: 'Family & Contacts',
    getValue: (_s, sheet) => sheet?.secondaryGuardian?.name || '',
  },
  {
    id: 'secondaryGuardianPhone',
    label: 'Secondary Guardian Phone',
    category: 'Family & Contacts',
    getValue: (_s, sheet) => sheet?.secondaryGuardian?.phone || '',
  },
  {
    id: 'secondaryGuardianEmail',
    label: 'Secondary Guardian Email',
    category: 'Family & Contacts',
    getValue: (_s, sheet) => sheet?.secondaryGuardian?.email || '',
  },
  {
    id: 'emergencyContacts',
    label: 'Emergency Contacts',
    category: 'Family & Contacts',
    getValue: (_s, sheet) =>
      sheet?.emergencyContacts
        ?.map((c) => `${c.name} (${c.relationship}): ${c.phone}`)
        .join('; ') || '',
  },
  {
    id: 'authorizedPickups',
    label: 'Authorized Pickups',
    category: 'Family & Contacts',
    getValue: (_s, sheet) =>
      sheet?.pickupPeople
        ?.map((p) => `${p.name} (${p.relationship}): ${p.phone}`)
        .join('; ') || '',
  },

  // Medical & Health
  {
    id: 'allergies',
    label: 'Allergies',
    category: 'Medical & Health',
    getValue: (_s, sheet) => sheet?.medical?.allergies || 'None reported',
  },
  {
    id: 'carriesEpipen',
    label: 'Carries EpiPen',
    category: 'Medical & Health',
    getValue: (_s, sheet) => (sheet?.medical?.carriesEpipen ? 'Yes' : 'No'),
  },
  {
    id: 'epipenLocation',
    label: 'EpiPen Location',
    category: 'Medical & Health',
    getValue: (_s, sheet) => sheet?.medical?.epipenLocation || '',
  },
  {
    id: 'dietaryRestrictions',
    label: 'Dietary Restrictions',
    category: 'Medical & Health',
    getValue: (_s, sheet) => sheet?.medical?.dietaryRestrictions || 'None reported',
  },
  {
    id: 'medicalConditions',
    label: 'Medical Conditions',
    category: 'Medical & Health',
    getValue: (_s, sheet) => sheet?.medical?.medicalConditions || 'None reported',
  },
  {
    id: 'dailyMedications',
    label: 'Daily Medications',
    category: 'Medical & Health',
    getValue: (_s, sheet) => sheet?.medical?.dailyMedications || 'None reported',
  },
  {
    id: 'pediatrician',
    label: 'Pediatrician',
    category: 'Medical & Health',
    getValue: (_s, sheet) =>
      sheet?.medical?.pediatricianName
        ? `${sheet.medical.pediatricianName} (${sheet.medical.pediatricianPhone || ''})`
        : '',
  },
  {
    id: 'preferredHospital',
    label: 'Preferred Hospital',
    category: 'Medical & Health',
    getValue: (_s, sheet) => sheet?.medical?.hospitalPreference || '',
  },

  // Emergency & Consent
  {
    id: 'emergencyCareAuthorized',
    label: 'Emergency Medical Care Authorized',
    category: 'Emergency & Consent',
    getValue: (_s, sheet) => (sheet?.consent?.emergencyCareAuthorized ? 'Yes' : 'No'),
  },
  {
    id: 'consentSignedBy',
    label: 'Consent Signed By',
    category: 'Emergency & Consent',
    getValue: (_s, sheet) => sheet?.consent?.signedBy || '',
  },
  {
    id: 'consentSignedDate',
    label: 'Consent Signed Date',
    category: 'Emergency & Consent',
    getValue: (_s, sheet) =>
      sheet?.consent?.signedAt ? new Date(sheet.consent.signedAt).toLocaleDateString() : '',
  },

  // Administrative
  {
    id: 'admissionStatus',
    label: 'Admission Status',
    category: 'Administrative',
    getValue: (s) => s.admission_status || '',
  },
  { id: 'notes', label: 'Notes', category: 'Administrative', getValue: (s) => s.notes || '' },
]

const REPORT_CATEGORIES: ColumnCategory[] = [
  'Demographics',
  'Family & Contacts',
  'Medical & Health',
  'Emergency & Consent',
  'Administrative',
]

const DEFAULT_REPORT_COLUMNS = [
  'fullName',
  'gradeLevel',
  'classes',
  'status',
  'primaryGuardianName',
  'primaryGuardianPhone',
  'allergies',
  'carriesEpipen',
  'emergencyContacts',
]

const PRESET_ALL = REPORT_COLUMNS.map((c) => c.id)

const PRESET_ESSENTIALS = [
  'fullName',
  'gradeLevel',
  'classes',
  'status',
  'primaryGuardianName',
  'primaryGuardianPhone',
]

const PRESET_MEDICAL = [
  'fullName',
  'gradeLevel',
  'classes',
  'allergies',
  'carriesEpipen',
  'epipenLocation',
  'dietaryRestrictions',
  'medicalConditions',
  'dailyMedications',
  'preferredHospital',
]

const PRESET_EMERGENCY = [
  'fullName',
  'familyName',
  'primaryGuardianName',
  'primaryGuardianPhone',
  'primaryGuardianEmail',
  'secondaryGuardianName',
  'secondaryGuardianPhone',
  'emergencyContacts',
  'authorizedPickups',
]

const PRESET_DEMOGRAPHICS = [
  'fullName',
  'preferredName',
  'dateOfBirth',
  'age',
  'gradeLevel',
  'classes',
  'status',
  'enrollmentDate',
  'admissionStatus',
]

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
  // Print-ready emergency roster for off-site trips, built from enrollment details.
  emergencyRoster?: FieldTripStudent[]
  // Full per-learner compliance packets for the emergency sheet / field-trip binder.
  emergencySheets?: EmergencySheetData[]
  emergencySchool?: EmergencySheetSchool
  schoolName?: string
  schoolId?: string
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
  schoolId,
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
  const [binderOpen, setBinderOpen] = useState(false)
  const [rosterOpen, setRosterOpen] = useState(false)
  const [kioskOpen, setKioskOpen] = useState(false)
  const [expandedStudent, setExpandedStudent] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'roster' | 'attendance' | 'reports'>('roster')
  const [attendanceDate, setAttendanceDate] = useState<string>(today)
  const [fetchingAttendance, setFetchingAttendance] = useState(false)
  const [selectedColumns, setSelectedColumns] = useState<string[]>(DEFAULT_REPORT_COLUMNS)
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

  const handleDateChange = async (newDate: string) => {
    if (!newDate) return
    setAttendanceDate(newDate)
    setFetchingAttendance(true)
    setAttendanceError('')
    try {
      const res = await fetch(`/api/attendance?date=${encodeURIComponent(newDate)}`)
      if (!res.ok) {
        throw new Error('Failed to load attendance for the selected date.')
      }
      const resJson = await res.json()
      const attMap: Record<string, string> = {}
      if (Array.isArray(resJson.attendance)) {
        resJson.attendance.forEach((r: { student_id: string; status: string }) => {
          attMap[r.student_id] = r.status
        })
      }
      setAttendance(attMap)
      setAttendanceSaved(false)
    } catch (err) {
      setAttendanceError(err instanceof Error ? err.message : 'Failed to load attendance.')
    } finally {
      setFetchingAttendance(false)
    }
  }

  const handleAttendanceChange = (studentId: string, status: string) => {
    setAttendance((prev) => ({ ...prev, [studentId]: status }))
    setAttendanceSaved(false)
  }

  const eligibleAttendanceStudents = activeStudents.filter(
    (s) => s.admission_status !== 'pending_payment',
  )
  const markedCount = eligibleAttendanceStudents.filter((s) => Boolean(attendance[s.id])).length
  const attPresentCount = eligibleAttendanceStudents.filter(
    (s) => attendance[s.id] === 'present',
  ).length
  const attAbsentCount = eligibleAttendanceStudents.filter(
    (s) => attendance[s.id] === 'absent',
  ).length
  const attLateCount = eligibleAttendanceStudents.filter((s) => attendance[s.id] === 'late').length
  const attExcusedCount = eligibleAttendanceStudents.filter(
    (s) => attendance[s.id] === 'excused',
  ).length
  const attUnmarkedCount = eligibleAttendanceStudents.length - markedCount

  const markAllPresent = () => {
    setAttendance((prev) => ({
      ...prev,
      ...Object.fromEntries(
        eligibleAttendanceStudents.filter((s) => !prev[s.id]).map((s) => [s.id, 'present']),
      ),
    }))
    setAttendanceSaved(false)
  }

  const saveAttendance = async () => {
    setSavingAttendance(true)
    setAttendanceError('')
    try {
      const records = Object.entries(attendance).map(([student_id, status]) => ({
        student_id,
        date: attendanceDate,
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

  const toggleColumn = (id: string) => {
    setSelectedColumns((prev) =>
      prev.includes(id) ? prev.filter((colId) => colId !== id) : [...prev, id],
    )
  }

  const exportCsv = () => {
    const activeCols = REPORT_COLUMNS.filter((col) => selectedColumns.includes(col.id))
    if (activeCols.length === 0) return

    const escapeCsv = (val: string) => `"${String(val ?? '').replace(/"/g, '""')}"`
    const headers = activeCols.map((c) => escapeCsv(c.label)).join(',')
    const rows = filteredStudents.map((s) => {
      const sheet = sheetsById.get(s.id)
      const inClasses = classNames(s.id)
      const family = familyName(s.family_id)
      const extra = { classes: inClasses, familyName: family }
      return activeCols.map((c) => escapeCsv(c.getValue(s, sheet, extra))).join(',')
    })
    const csvContent = [headers, ...rows].join('\r\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute(
      'download',
      `students_database_report_${new Date().toISOString().slice(0, 10)}.csv`,
    )
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const rosterShown = activeTab === 'roster'
  const formattedAttendanceDate = new Date(`${attendanceDate}T12:00:00`).toLocaleDateString(
    'en-US',
    {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    },
  )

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
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-9 w-9 rounded-lg border border-[var(--line)] bg-white text-[var(--navy)] hover:bg-[var(--bg-soft)] shadow-2xs"
                    title="Print & Compliance Actions"
                    aria-label="Print & Compliance Actions"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </Button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={6}
                    className="z-50 min-w-56 rounded-xl border border-[var(--line)] bg-white p-1.5 shadow-lg animate-in fade-in-80"
                  >
                    <DropdownMenu.Item
                      onClick={() => setBinderOpen(true)}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--navy)] outline-none hover:bg-slate-100 focus:bg-slate-100"
                    >
                      <ClipboardList className="h-4 w-4 text-[var(--emerald-dark)]" />
                      Field trip emergency binder
                    </DropdownMenu.Item>
                    <DropdownMenu.Item
                      onClick={() => setRosterOpen(true)}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--navy)] outline-none hover:bg-slate-100 focus:bg-slate-100"
                    >
                      <Printer className="h-4 w-4 text-slate-500" />
                      Field trip emergency roster
                    </DropdownMenu.Item>
                    <DropdownMenu.Item
                      onClick={() => setKioskOpen(true)}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--navy)] outline-none hover:bg-slate-100 focus:bg-slate-100"
                    >
                      <QrCode className="h-4 w-4 text-slate-500" />
                      Kiosk PIN &amp; QR cards
                    </DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
              <FieldTripEmergencySheet
                roster={emergencyRoster}
                schoolName={schoolName}
                open={rosterOpen}
                onOpenChange={setRosterOpen}
                hideTrigger
              />
              <EmergencySheet
                sheets={activeSheets}
                school={emergencySchool}
                binder
                open={binderOpen}
                onOpenChange={setBinderOpen}
                hideTrigger
              />
              <KioskBadgeSheet
                students={activeStudents.map((s) => ({
                  id: s.id,
                  first_name: s.first_name,
                  last_name: s.last_name,
                  grade_level: s.grade_level,
                  school_id: s.school_id,
                  username: (s as any).username ?? null,
                  pin: (s as any).pin ?? null,
                }))}
                schoolName={schoolName}
                schoolId={schoolId || activeStudents[0]?.school_id || undefined}
                open={kioskOpen}
                onOpenChange={setKioskOpen}
                hideTrigger
              />
              <Button onClick={openAdd}>
                <Plus className="mr-2 h-4 w-4" />
                Add {vocabulary.learnerSingular.toLowerCase()}
              </Button>
            </div>
          </div>

          <div className="flex border-b border-[var(--line)] print:hidden">
            {(['roster', 'attendance', 'reports'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                aria-pressed={activeTab === tab}
                className={`-mb-px border-b-2 px-5 py-2.5 text-sm font-medium transition-colors ${activeTab === tab ? 'border-[var(--emerald)] text-[var(--emerald-dark)]' : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'}`}
              >
                {tab === 'roster'
                  ? 'Roster'
                  : tab === 'attendance'
                  ? 'Attendance'
                  : 'Database & Reports'}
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
          {/* Date Navigation Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleDateChange(addDays(attendanceDate, -1))}
                disabled={fetchingAttendance}
                className="h-8 px-2.5 text-xs"
              >
                <ChevronLeft className="mr-1 h-3.5 w-3.5" />
                {'< Prev Day'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleDateChange(today)}
                disabled={fetchingAttendance || attendanceDate === today}
                className="h-8 px-2.5 text-xs font-semibold"
              >
                Today
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleDateChange(addDays(attendanceDate, 1))}
                disabled={fetchingAttendance}
                className="h-8 px-2.5 text-xs"
              >
                {'Next Day >'}
                <ChevronRight className="ml-1 h-3.5 w-3.5" />
              </Button>
              <div className="ml-1 flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-[var(--slate)]" aria-hidden />
                <input
                  type="date"
                  value={attendanceDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="h-8 rounded-md border border-[var(--line)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--navy)] focus:outline-none focus:ring-1 focus:ring-[var(--emerald)]"
                />
              </div>
            </div>
            <div className="text-sm font-semibold text-[var(--navy)]">
              Attendance for <span className="text-[var(--emerald-dark)]">{formattedAttendanceDate}</span>
              {fetchingAttendance && (
                <span className="ml-2 text-xs font-normal text-[var(--slate)]">(Updating…)</span>
              )}
            </div>
          </div>

          {/* Attendance Summary */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6">
            <div className="rounded-lg border border-[var(--line)] bg-white p-3 text-center">
              <p className="text-xs font-medium text-[var(--slate)]">Active Students</p>
              <p className="text-lg font-bold text-[var(--navy)]">{eligibleAttendanceStudents.length}</p>
            </div>
            <div className="rounded-lg border border-[var(--line)] bg-white p-3 text-center">
              <p className="text-xs font-medium text-[var(--slate)]">Marked</p>
              <p className="text-lg font-bold text-[var(--navy)]">
                {markedCount}{' '}
                <span className="text-xs font-normal text-[var(--slate)]">
                  / {eligibleAttendanceStudents.length}
                </span>
              </p>
            </div>
            <div className="rounded-lg border border-green-200 bg-green-50/50 p-3 text-center">
              <div className="flex items-center justify-center gap-1 text-green-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span className="text-xs font-semibold">Present</span>
              </div>
              <p className="text-lg font-bold text-green-800">{attPresentCount}</p>
            </div>
            <div className="rounded-lg border border-red-200 bg-red-50/50 p-3 text-center">
              <div className="flex items-center justify-center gap-1 text-red-600">
                <XCircle className="h-3.5 w-3.5" />
                <span className="text-xs font-semibold">Absent</span>
              </div>
              <p className="text-lg font-bold text-red-800">{attAbsentCount}</p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 text-center">
              <div className="flex items-center justify-center gap-1 text-amber-700">
                <Clock className="h-3.5 w-3.5" />
                <span className="text-xs font-semibold">Late</span>
              </div>
              <p className="text-lg font-bold text-amber-800">{attLateCount}</p>
            </div>
            <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3 text-center">
              <div className="flex items-center justify-center gap-1 text-blue-600">
                <AlertCircle className="h-3.5 w-3.5" />
                <span className="text-xs font-semibold">Excused</span>
              </div>
              <p className="text-lg font-bold text-blue-800">{attExcusedCount}</p>
            </div>
          </div>

          {/* Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-xs text-[var(--slate)]">
              {attUnmarkedCount > 0 ? (
                <span className="font-medium text-amber-700">
                  {attUnmarkedCount} student{attUnmarkedCount > 1 ? 's' : ''} unmarked for this date
                </span>
              ) : (
                <span className="font-medium text-green-700">
                  All active students recorded for this date
                </span>
              )}
            </div>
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
                disabled={
                  fetchingAttendance || !eligibleAttendanceStudents.some((s) => !attendance[s.id])
                }
              >
                Mark all present
              </Button>
              <Button
                onClick={saveAttendance}
                disabled={savingAttendance || fetchingAttendance}
                size="sm"
              >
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
              {eligibleAttendanceStudents.map((student) => {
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

      {activeTab === 'reports' && (
        <div className="space-y-5">
          {/* Print only header */}
          <div className="hidden print:block mb-4">
            <h1 className="text-xl font-bold text-black">{schoolName || 'Microschool'} — Student Database & Reports</h1>
            <p className="text-xs text-gray-600">
              Generated: {new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })} · {filteredStudents.length} students displayed ({selectedColumns.length} columns selected)
            </p>
          </div>

          {/* Column Picker / Presets card */}
          <div className="rounded-[13px] border border-[var(--line)] bg-white p-4 space-y-4 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-[var(--emerald-dark)]" />
                <h3 className="text-sm font-bold text-[var(--navy)]">Customize Columns</h3>
                <span className="rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--navy)]">
                  {selectedColumns.length} of {REPORT_COLUMNS.length} active
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-[var(--slate)] mr-1">Quick Presets:</span>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setSelectedColumns(PRESET_ALL)}
                >
                  All Data Points
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setSelectedColumns(PRESET_ESSENTIALS)}
                >
                  Essentials
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setSelectedColumns(PRESET_MEDICAL)}
                >
                  {'Medical & Allergies'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setSelectedColumns(PRESET_EMERGENCY)}
                >
                  {'Emergency & Contacts'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setSelectedColumns(PRESET_DEMOGRAPHICS)}
                >
                  {'Demographics & Enrollment'}
                </Button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 text-xs">
              {REPORT_CATEGORIES.map((cat) => {
                const cols = REPORT_COLUMNS.filter((c) => c.category === cat)
                const allSelected = cols.every((c) => selectedColumns.includes(c.id))
                return (
                  <div key={cat} className="space-y-2 rounded-lg bg-[var(--bg)] p-3">
                    <div className="flex items-center justify-between border-b border-[var(--line)] pb-1.5">
                      <span className="font-bold text-[var(--navy)]">{cat}</span>
                      <button
                        type="button"
                        onClick={() => {
                          if (allSelected) {
                            setSelectedColumns((prev) =>
                              prev.filter((id) => !cols.some((c) => c.id === id)),
                            )
                          } else {
                            setSelectedColumns((prev) =>
                              Array.from(new Set([...prev, ...cols.map((c) => c.id)])),
                            )
                          }
                        }}
                        className="text-[11px] font-medium text-[var(--emerald-dark)] hover:underline"
                      >
                        {allSelected ? 'Clear' : 'Select all'}
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {cols.map((col) => {
                        const checked = selectedColumns.includes(col.id)
                        return (
                          <label
                            key={col.id}
                            className="flex items-center gap-2 cursor-pointer text-[var(--navy)] select-none hover:text-[var(--emerald-dark)]"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleColumn(col.id)}
                              className="h-3.5 w-3.5 rounded border-gray-300 text-[var(--emerald)] focus:ring-[var(--emerald)]"
                            />
                            <span className="truncate">{col.label}</span>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Filter & Export Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div className="grid flex-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
              <label className="space-y-1">
                <span className="block text-xs font-semibold text-[var(--navy)]">Search</span>
                <div className="relative">
                  <Search
                    className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--slate-light)]"
                    aria-hidden
                  />
                  <Input
                    type="search"
                    placeholder={`Search ${people}`}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
              </label>
              {classes.length > 0 && (
                <label className="space-y-1">
                  <span className="block text-xs font-semibold text-[var(--navy)]">
                    {vocabulary.classGroupSingular}
                  </span>
                  <select
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-xs"
                  >
                    <option value="">All {vocabulary.classGroupPlural.toLowerCase()}</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="space-y-1">
                <span className="block text-xs font-semibold text-[var(--navy)]">Status</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-xs"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive ({inactiveCount})</option>
                  <option value="all">All statuses</option>
                </select>
              </label>
            </div>

            <div className="flex items-center gap-2 self-end">
              <Button
                variant="outline"
                size="sm"
                onClick={exportCsv}
                disabled={selectedColumns.length === 0 || filteredStudents.length === 0}
                className="h-9 text-xs font-medium"
              >
                <Download className="mr-1.5 h-3.5 w-3.5" />
                Download CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
                disabled={selectedColumns.length === 0 || filteredStudents.length === 0}
                className="h-9 text-xs font-medium"
              >
                <Printer className="mr-1.5 h-3.5 w-3.5" />
                Print / Export Report
              </Button>
            </div>
          </div>

          {/* Row count summary */}
          <div className="flex items-center justify-between text-xs text-[var(--slate)] font-medium print:hidden">
            <span>
              {filteredStudents.length} students displayed ({selectedColumns.length} columns selected)
            </span>
          </div>

          {/* Responsive Table */}
          <div className="overflow-x-auto rounded-[13px] border border-[var(--line)] bg-white shadow-sm">
            {selectedColumns.length === 0 ? (
              <div className="py-12 text-center text-sm text-[var(--slate)]">
                Please select at least one column above to display student data.
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="py-12 text-center text-sm text-[var(--slate)]">
                No matching students found for the current search and filters.
              </div>
            ) : (
              <table className="min-w-full divide-y divide-[var(--line)] text-left text-xs">
                <thead className="sticky top-0 z-10 bg-[var(--bg-soft)]">
                  <tr>
                    {REPORT_COLUMNS.filter((col) => selectedColumns.includes(col.id)).map((col) => (
                      <th
                        key={col.id}
                        scope="col"
                        className="px-4 py-3 font-semibold text-[var(--navy)] whitespace-nowrap"
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)] bg-white">
                  {filteredStudents.map((student) => {
                    const sheet = sheetsById.get(student.id)
                    const inClasses = classNames(student.id)
                    const family = familyName(student.family_id)
                    const extra = { classes: inClasses, familyName: family }
                    const activeCols = REPORT_COLUMNS.filter((col) =>
                      selectedColumns.includes(col.id),
                    )
                    return (
                      <tr
                        key={student.id}
                        className="odd:bg-white even:bg-[var(--bg)]/50 hover:bg-slate-50 transition-colors"
                      >
                        {activeCols.map((col) => {
                          const val = col.getValue(student, sheet, extra)
                          return (
                            <td
                              key={col.id}
                              className="px-4 py-2.5 text-[var(--navy)] whitespace-nowrap max-w-xs truncate"
                              title={val}
                            >
                              {val || '—'}
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      <style jsx global>{`
        @media print {
          body {
            background: #fff !important;
            color: #000 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          header, nav, aside, [role="navigation"], .print\\:hidden {
            display: none !important;
          }
          .print\\:block {
            display: block !important;
          }
          table {
            width: 100% !important;
            border-collapse: collapse !important;
            font-size: 8pt !important;
          }
          th, td {
            border: 1px solid #d1d5db !important;
            padding: 4px 6px !important;
            white-space: normal !important;
            word-break: break-word !important;
          }
          th {
            background-color: #f3f4f6 !important;
            color: #111827 !important;
            font-weight: bold !important;
          }
        }
      `}</style>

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
