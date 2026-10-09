'use client'

import { useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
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
import {
  Users,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  Trash2,
  Edit2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'

const GRADE_OPTIONS = ['Pre-K', 'K', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th']
const ATTENDANCE_STATUSES = [
  {
    value: 'present',
    label: 'Present',
    icon: CheckCircle2,
    color: 'text-green-600',
    bg: 'bg-green-50',
  },
  { value: 'absent', label: 'Absent', icon: XCircle, color: 'text-red-500', bg: 'bg-red-50' },
  { value: 'late', label: 'Late', icon: Clock, color: 'text-amber-600', bg: 'bg-amber-50' },
  {
    value: 'excused',
    label: 'Excused',
    icon: AlertCircle,
    color: 'text-blue-500',
    bg: 'bg-blue-50',
  },
]

interface Student {
  id: string
  first_name: string
  last_name: string
  grade_level: string
  student_email: string
  parent_name: string
  parent_email: string
  parent_phone: string
  date_of_birth: string
  enrollment_date: string
  status: 'active' | 'inactive'
  notes: string
}

type FormState = {
  first_name: string
  last_name: string
  grade_level: string
  parent_name: string
  student_email: string
  parent_email: string
  parent_phone: string
  date_of_birth: string
  notes: string
  status: 'active' | 'inactive'
}

const emptyStudent: FormState = {
  first_name: '',
  last_name: '',
  grade_level: '',
  parent_name: '',
  student_email: '',
  parent_email: '',
  parent_phone: '',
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
    student_email: student.student_email ?? '',
    parent_name: student.parent_name ?? '',
    parent_email: student.parent_email ?? '',
    parent_phone: student.parent_phone ?? '',
    date_of_birth: student.date_of_birth ?? '',
    enrollment_date: student.enrollment_date ?? '',
    notes: student.notes ?? '',
    status: student.status ?? 'active',
  }
}

const validEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())

function missingPortalEmails(student: Student) {
  return {
    student: !validEmail(student.student_email),
    parent: !validEmail(student.parent_email),
  }
}

interface Props {
  initialStudents: Student[]
  initialAttendance: Record<string, string>
  compact?: boolean
}

export default function StudentsClient({ initialStudents, initialAttendance, compact = false }: Props) {
  const [students, setStudents] = useState<Student[]>(() => initialStudents.map(normalizeStudent))
  const [attendance, setAttendance] = useState<Record<string, string>>(initialAttendance)
  const [search, setSearch] = useState('')
  const [showAddModal, setShowAddModal] = useState(false)
  const [editStudent, setEditStudent] = useState<Student | null>(null)
  const [form, setForm] = useState<FormState>(emptyStudent)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [savingAttendance, setSavingAttendance] = useState(false)
  const [attendanceSaved, setAttendanceSaved] = useState(false)
  const [expandedStudent, setExpandedStudent] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'roster' | 'attendance'>('roster')
  const today = new Date().toISOString().split('T')[0]

  const refreshStudents = useCallback(async () => {
    const res = await fetch('/api/students')
    const data = await res.json()
    setStudents((data.students || []).map(normalizeStudent))
  }, [])

  const filteredStudents = students.filter(
    (s) =>
      `${s.first_name} ${s.last_name}`.toLowerCase().includes(search.toLowerCase()) ||
      s.grade_level?.toLowerCase().includes(search.toLowerCase()),
  )

  const openAdd = () => {
    setSaveError('')
    setForm(emptyStudent)
    setEditStudent(null)
    setShowAddModal(true)
  }
  const openEdit = (s: Student) => {
    const student = normalizeStudent(s)
    setForm({
      first_name: student.first_name,
      last_name: student.last_name,
      grade_level: student.grade_level,
      student_email: student.student_email,
      parent_name: student.parent_name,
      parent_email: student.parent_email,
      parent_phone: student.parent_phone,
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
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'Your student could not be saved. Please try again.')
      await refreshStudents()
      if (compact) {
        window.location.assign('/getting-started?step=students&check=1')
        return
      }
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

  const handleDelete = async (id: string) => {
    const response = await fetch(`/api/students?id=${id}`, { method: 'DELETE' })
    const data = await response.json()
    if (!response.ok) {
      setDeleteError(data.error || 'Could not remove this student.')
      return
    }
    setDeleteError('')
    setStudents((prev) => prev.filter((s) => s.id !== id))
  }

  const handleAttendanceChange = (studentId: string, status: string) => {
    setAttendance((prev) => ({ ...prev, [studentId]: status }))
    setAttendanceSaved(false)
  }

  const saveAttendance = async () => {
    setSavingAttendance(true)
    const records = Object.entries(attendance).map(([student_id, status]) => ({
      student_id,
      date: today,
      status,
    }))
    await fetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records }),
    })
    setSavingAttendance(false)
    setAttendanceSaved(true)
    setTimeout(() => setAttendanceSaved(false), 3000)
  }

  const activeStudents = students.filter((s) => s.status === 'active')
  const studentsMissingPortalEmails = activeStudents.filter((student) => {
    const missing = missingPortalEmails(student)
    return missing.student || missing.parent
  })
  const presentCount = Object.values(attendance).filter((s) => s === 'present').length

  return (
    <div className={compact ? 'space-y-4' : 'p-8'}>
      {!compact && (
        <>
          <div className="mb-8 flex items-start justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Student Management</h1>
              <p className="text-gray-500 mt-1">
                Operator tools for roster, family details, and attendance. {activeStudents.length}{' '}
                active students enrolled.
              </p>
            </div>
            <Button onClick={openAdd}>
              <Plus className="h-4 w-4 mr-2" />
              Add Student
            </Button>
          </div>

          <div className="grid grid-cols-3 gap-4 mb-6">
            {[
              { label: 'Total Active', value: activeStudents.length, color: 'text-gray-900' },
              { label: 'Present Today', value: presentCount, color: 'text-green-600' },
              {
                label: 'Absent Today',
                value: Object.values(attendance).filter((s) => s === 'absent').length,
                color: 'text-red-500',
              },
            ].map((stat) => (
              <Card key={stat.label}>
                <CardContent className="p-4">
                  <p className="text-xs text-gray-500 mb-1">{stat.label}</p>
                  <p className={`text-2xl font-bold ${stat.color}`}>{stat.value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="flex border-b border-gray-200 mb-6">
            {(['roster', 'attendance'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`-mb-px border-b-2 px-5 py-2.5 text-sm font-medium capitalize transition-colors ${activeTab === tab ? 'border-[var(--emerald)] text-[var(--emerald-dark)]' : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'}`}
              >
                {tab === 'roster' ? 'Roster' : "Today's Attendance"}
              </button>
            ))}
          </div>
        </>
      )}

      {compact && (
        <div className="flex items-center justify-between pb-2">
          <div>
            <h3 className="font-semibold text-[var(--navy)]">Enrolled students</h3>
            <p
              className={`text-xs ${studentsMissingPortalEmails.length ? 'font-medium text-amber-700' : 'text-slate-500'}`}
            >
              {studentsMissingPortalEmails.length
                ? `${studentsMissingPortalEmails.length} student${studentsMissingPortalEmails.length === 1 ? '' : 's'} need portal emails`
                : `${activeStudents.length} student${activeStudents.length === 1 ? '' : 's'} ready`}
            </p>
          </div>
          <Button onClick={openAdd} size="sm" className="bg-[var(--navy)] text-white hover:bg-[var(--navy)]/90">
            <Plus className="h-4 w-4 mr-1.5" />
            Add student
          </Button>
        </div>
      )}

      {deleteError && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {deleteError}
        </p>
      )}

      {(compact || activeTab === 'roster') && (
        <>
          <div className="mb-4 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search students..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          {filteredStudents.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-xl border border-dashed border-gray-200">
              <Users className="h-10 w-10 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500 font-medium">
                {search ? 'No students found' : 'No students enrolled yet'}
              </p>
              {!search && (
                <Button className="mt-4" onClick={openAdd}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add First Student
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredStudents.map((student) => {
                const missing = missingPortalEmails(student)
                const missingLabel =
                  missing.student && missing.parent
                    ? 'Add login and parent emails'
                    : missing.student
                      ? 'Add login email'
                      : missing.parent
                        ? 'Add parent email'
                        : ''
                return (
                  <Card key={student.id} className="overflow-hidden">
                  <div className="p-4 flex items-center gap-4">
                    <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-[var(--bg-soft)] text-sm font-bold text-[var(--slate)]">
                      {student.first_name[0]}
                      {student.last_name[0]}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-gray-900">
                          {student.first_name} {student.last_name}
                        </p>
                        <Badge
                          variant={student.status === 'active' ? 'success' : 'secondary'}
                          className="text-xs"
                        >
                          {student.status}
                        </Badge>
                      </div>
                      <p className="text-sm text-gray-500">
                        {student.grade_level || 'No grade'}{' '}
                        {student.parent_name && `• Parent: ${student.parent_name}`}
                      </p>
                      {student.student_email && (
                        <p className="text-xs text-[var(--slate-light)]">
                          Login: {student.student_email}
                        </p>
                      )}
                      {compact && missingLabel && (
                        <p className="mt-1 text-xs font-medium text-amber-700">{missingLabel}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {compact && missingLabel ? (
                        <Button size="sm" variant="outline" onClick={() => openEdit(student)}>
                          {missingLabel}
                        </Button>
                      ) : (
                        <button
                          aria-label={`Edit ${student.first_name} ${student.last_name}`}
                          onClick={() => openEdit(student)}
                          className="p-1.5 text-gray-400 hover:text-gray-600 rounded transition-colors"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        onClick={() =>
                          setExpandedStudent(expandedStudent === student.id ? null : student.id)
                        }
                        className="p-1.5 text-gray-400 hover:text-gray-600 rounded transition-colors"
                      >
                        {expandedStudent === student.id ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        onClick={() => handleDelete(student.id)}
                        className="p-1.5 text-gray-400 hover:text-red-500 rounded transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  {expandedStudent === student.id && (
                    <div className="border-t border-gray-100 px-4 py-3 bg-gray-50/50">
                      <div className="grid grid-cols-3 gap-4 text-sm">
                        <div>
                          <p className="text-xs text-gray-400 mb-0.5">Student Login Email</p>
                          <p className="text-gray-700">{student.student_email || '—'}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-400 mb-0.5">Parent Email</p>
                          <p className="text-gray-700">{student.parent_email || '—'}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-400 mb-0.5">Parent Phone</p>
                          <p className="text-gray-700">{student.parent_phone || '—'}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-400 mb-0.5">Date of Birth</p>
                          <p className="text-gray-700">{student.date_of_birth || '—'}</p>
                        </div>
                        {student.notes && (
                          <div className="col-span-3">
                            <p className="text-xs text-gray-400 mb-0.5">Notes</p>
                            <p className="text-gray-700">{student.notes}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  </Card>
                )
              })}
            </div>
          )}
        </>
      )}

      {!compact && activeTab === 'attendance' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <p className="text-sm text-gray-500">
              Mark attendance for{' '}
              <span className="font-medium text-gray-700">
                {new Date(today).toLocaleDateString('en-US', {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                })}
              </span>
            </p>
            <div className="flex items-center gap-3">
              {attendanceSaved && (
                <span className="text-sm text-green-600 font-medium">✓ Saved</span>
              )}
              <Button onClick={saveAttendance} disabled={savingAttendance} size="sm">
                {savingAttendance ? 'Saving...' : 'Save Attendance'}
              </Button>
            </div>
          </div>
          {activeStudents.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-xl border border-dashed border-gray-200">
              <p className="text-gray-500">No active students to mark attendance for.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {activeStudents.map((student) => {
                const currentStatus = attendance[student.id] || ''
                return (
                  <div
                    key={student.id}
                    className="bg-white rounded-xl border border-gray-100 p-4 flex items-center gap-4"
                  >
                    <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-[var(--bg-soft)] text-sm font-bold text-[var(--slate)]">
                      {student.first_name[0]}
                      {student.last_name[0]}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-gray-900">
                        {student.first_name} {student.last_name}
                      </p>
                      <p className="text-xs text-gray-400">{student.grade_level || 'No grade'}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {ATTENDANCE_STATUSES.map(({ value, label, icon: Icon, color, bg }) => (
                        <button
                          key={value}
                          onClick={() => handleAttendanceChange(student.id, value)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all border ${currentStatus === value ? `${bg} ${color} border-current` : 'bg-white text-gray-400 border-gray-200 hover:border-gray-300'}`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editStudent ? 'Edit Student' : 'Add New Student'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            {saveError && (
              <p role="alert" className="text-sm text-red-700">
                {saveError}
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">First Name *</label>
                <Input
                  value={form.first_name}
                  onChange={(e) => setForm((f) => ({ ...f, first_name: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Last Name *</label>
                <Input
                  value={form.last_name}
                  onChange={(e) => setForm((f) => ({ ...f, last_name: e.target.value }))}
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Grade Level</label>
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
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Date of Birth
                </label>
                <Input
                  type="date"
                  value={form.date_of_birth}
                  onChange={(e) => setForm((f) => ({ ...f, date_of_birth: e.target.value }))}
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Student Login Email{compact ? ' *' : ''}
              </label>
              <Input
                type="email"
                value={form.student_email}
                onChange={(e) => setForm((f) => ({ ...f, student_email: e.target.value }))}
                placeholder="student@example.com"
                required={compact}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Parent / Guardian Name
              </label>
              <Input
                value={form.parent_name}
                onChange={(e) => setForm((f) => ({ ...f, parent_name: e.target.value }))}
                placeholder="Parent full name"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Parent Email{compact ? ' *' : ''}
                </label>
                <Input
                  type="email"
                  value={form.parent_email}
                  onChange={(e) => setForm((f) => ({ ...f, parent_email: e.target.value }))}
                  required={compact}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Parent Phone</label>
                <Input
                  type="tel"
                  value={form.parent_phone}
                  onChange={(e) => setForm((f) => ({ ...f, parent_phone: e.target.value }))}
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
              <Textarea
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Learning notes, allergies, special considerations..."
                className="h-20"
              />
            </div>
            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setShowAddModal(false)}
              >
                Cancel
              </Button>
              <Button type="submit" className="flex-1" disabled={saving}>
                {saving ? 'Saving...' : editStudent ? 'Save Changes' : 'Add Student'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
