'use client'

import { useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MessageSquare, Plus, Pin, Trash2, Users, Bell, CheckCircle2, CreditCard, TrendingUp, FileText, ClipboardList, CalendarDays } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import type { UserRole } from '@/lib/auth/roles'

interface Announcement {
  id: string; title: string; body: string; audience: 'all' | 'parents' | 'students'; is_pinned: boolean; created_at: string
}
interface Student {
  id: string; school_id?: string; first_name: string; last_name: string; grade_level: string | null; parent_name: string | null; parent_email: string | null
}
interface AttendanceRecord {
  id: string; student_id: string; status: 'present' | 'absent' | 'late' | 'excused'; date: string
}
interface GradeRecord {
  id: string; student_id: string; assignment_id: string | null; assignment_submission_id: string | null; subject: string; score: number | null; max_score: number | null; letter_grade: string | null; graded_at: string
}
interface AssignmentRecord {
  id: string; title: string; subject: string; instructions: string; grade_levels: string[] | null; due_date: string | null; status: 'draft' | 'published' | 'archived'
}
interface AssignmentSubmissionRecord {
  id: string
  assignment_id: string
  student_id: string
  response: string
  status: 'submitted' | 'reviewed' | 'returned'
  feedback: string | null
  submitted_at: string
}

const AUDIENCE_OPTIONS = [
  { value: 'all', label: 'Everyone' },
  { value: 'parents', label: 'Parents Only' },
  { value: 'students', label: 'Students Only' },
]
type AudienceType = 'all' | 'parents' | 'students'
type FormState = { title: string; body: string; audience: AudienceType; is_pinned: boolean }
const emptyForm: FormState = { title: '', body: '', audience: 'all', is_pinned: false }

interface Props {
  viewerRole: UserRole
  initialAnnouncements: Announcement[]
  initialStudents: Student[]
  initialAttendance: AttendanceRecord[]
  initialGrades: GradeRecord[]
  initialAssignments: AssignmentRecord[]
  initialSubmissions: AssignmentSubmissionRecord[]
}

export default function ParentsClient({ viewerRole, initialAnnouncements, initialStudents, initialAttendance, initialGrades, initialAssignments, initialSubmissions }: Props) {
  const isOperator = viewerRole === 'operator'
  const [announcements, setAnnouncements] = useState<Announcement[]>(initialAnnouncements)
  const [students] = useState<Student[]>(initialStudents)
  const [attendance] = useState<AttendanceRecord[]>(initialAttendance)
  const [grades] = useState<GradeRecord[]>(initialGrades)
  const [assignments] = useState<AssignmentRecord[]>(initialAssignments)
  const [submissions] = useState<AssignmentSubmissionRecord[]>(initialSubmissions)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [activeTab, setActiveTab] = useState<'announcements' | 'directory' | 'progress' | 'homework' | 'bills'>('announcements')

  const fetchAnnouncements = useCallback(async () => {
    const res = await fetch('/api/announcements')
    const data = await res.json()
    setAnnouncements(data.announcements || [])
  }, [])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    await fetch('/api/announcements', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
    await fetchAnnouncements()
    setShowModal(false)
    setForm(emptyForm)
    setSaving(false)
  }

  const handleDelete = async (id: string) => {
    await fetch(`/api/announcements?id=${id}`, { method: 'DELETE' })
    setAnnouncements(prev => prev.filter(a => a.id !== id))
  }

  const parentsList = students.filter(s => s.parent_email)
  const audienceColors: Record<string, 'default' | 'secondary' | 'outline'> = { all: 'default', parents: 'secondary', students: 'outline' }
  const visibleTabs = isOperator
    ? (['announcements', 'directory'] as const)
    : (['announcements', 'progress', 'homework', 'bills'] as const)
  const presentCount = attendance.filter((record) => record.status === 'present').length
  const attendanceRate = attendance.length > 0 ? Math.round((presentCount / attendance.length) * 100) : null

  return (
    <div className="p-8">
      <div className="mb-8 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Parent Portal</h1>
          <p className="text-gray-500 mt-1">
            {isOperator
              ? 'Communicate updates and manage parent relationships.'
              : 'View school updates, student progress, and family billing.'}
          </p>
        </div>
        {isOperator && activeTab === 'announcements' && (
          <Button onClick={() => { setForm(emptyForm); setShowModal(true) }}><Plus className="h-4 w-4 mr-2" />New Announcement</Button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-4 mb-6">
        {(isOperator ? [
          { label: 'Announcements', value: String(announcements.length), icon: Bell },
          { label: 'Enrolled Families', value: String(parentsList.length), icon: Users },
          { label: 'Pinned Posts', value: String(announcements.filter(a => a.is_pinned).length), icon: Pin },
        ] : [
          { label: 'School Updates', value: String(announcements.length), icon: Bell },
          { label: 'Students', value: String(students.length), icon: Users },
          { label: 'Homework', value: String(assignments.length), icon: ClipboardList },
        ]).map(stat => {
          const Icon = stat.icon
          return (
            <Card key={stat.label}>
              <CardContent className="p-4 flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--bg-soft)]"><Icon className="h-4 w-4 text-[var(--slate)]" /></div>
                <div><p className="text-xs text-gray-500">{stat.label}</p><p className="text-xl font-bold text-gray-900">{stat.value}</p></div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <div className="flex border-b border-gray-200 mb-6">
        {visibleTabs.map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className={`-mb-px border-b-2 px-5 py-2.5 text-sm font-medium capitalize transition-colors ${activeTab === tab ? 'border-[var(--emerald)] text-[var(--emerald-dark)]' : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'}`}>
            {tab === 'announcements' ? 'Announcements' : tab === 'directory' ? 'Parent Directory' : tab}
          </button>
        ))}
      </div>

      {activeTab === 'announcements' && (
        announcements.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-xl border border-dashed border-gray-200">
            <MessageSquare className="h-10 w-10 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 font-medium">No announcements yet</p>
            <p className="text-gray-400 text-sm mt-1">
              {isOperator ? 'Send updates to parents and students.' : 'School announcements will appear here.'}
            </p>
            {isOperator && (
              <Button className="mt-4" onClick={() => setShowModal(true)}><Plus className="h-4 w-4 mr-2" />Create First Announcement</Button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {announcements.map(ann => (
              <Card key={ann.id} className={ann.is_pinned ? 'border-[var(--emerald)] bg-[var(--emerald-tint)]' : ''}>
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        {ann.is_pinned && <Pin className="h-3.5 w-3.5 flex-shrink-0 text-[var(--emerald-dark)]" />}
                        <h3 className="font-semibold text-gray-900">{ann.title}</h3>
                        <Badge variant={audienceColors[ann.audience]} className="text-xs">{AUDIENCE_OPTIONS.find(o => o.value === ann.audience)?.label}</Badge>
                      </div>
                      <p className="text-sm text-gray-600 leading-relaxed mb-2">{ann.body}</p>
                      <p className="text-xs text-gray-400">{formatDistanceToNow(new Date(ann.created_at), { addSuffix: true })}</p>
                    </div>
                    {isOperator && (
                      <button onClick={() => handleDelete(ann.id)} className="text-gray-400 hover:text-red-500 transition-colors p-1 flex-shrink-0"><Trash2 className="h-4 w-4" /></button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      )}

      {activeTab === 'directory' && (
        parentsList.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-xl border border-dashed border-gray-200">
            <Users className="h-10 w-10 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 font-medium">No parent contact info yet</p>
            <p className="text-gray-400 text-sm mt-1">Add parent emails when enrolling students.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {parentsList.map(s => (
              <div key={s.id} className="bg-white rounded-xl border border-gray-100 p-4 flex items-center gap-4">
                <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-[var(--bg-soft)] text-sm font-bold text-[var(--slate)]">
                  {s.parent_name?.[0] || s.first_name[0]}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900">{s.parent_name || 'Parent'}</p>
                  <p className="text-sm text-gray-500">Parent of {s.first_name} {s.last_name} · {s.grade_level || 'No grade'}</p>
                </div>
                <a href={`mailto:${s.parent_email}`} className="max-w-[200px] truncate text-sm font-medium text-[var(--emerald-dark)] hover:underline">{s.parent_email}</a>
              </div>
            ))}
          </div>
        )
      )}

      {activeTab === 'progress' && (
        students.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-xl border border-dashed border-gray-200">
            <TrendingUp className="h-10 w-10 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 font-medium">No student progress connected yet</p>
            <p className="text-gray-400 text-sm mt-1">Progress appears here once the school connects your student record.</p>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {students.map((student) => {
              const studentGrades = grades.filter((grade) => grade.student_id === student.id)
              const studentAttendance = attendance.filter((record) => record.student_id === student.id)
              const studentPresent = studentAttendance.filter((record) => record.status === 'present').length
              const studentAttendanceRate = studentAttendance.length > 0 ? Math.round((studentPresent / studentAttendance.length) * 100) : null

              return (
                <Card key={student.id}>
                  <CardContent className="p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="font-bold text-gray-900">{student.first_name} {student.last_name}</h3>
                        <p className="text-sm text-gray-500">{student.grade_level || 'Grade not set'}</p>
                      </div>
                      <Badge variant="secondary">{studentAttendanceRate === null ? 'No attendance yet' : `${studentAttendanceRate}% attendance`}</Badge>
                    </div>
                    <div className="mt-5 space-y-3">
                      {studentGrades.length === 0 ? (
                        <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-500">No grades or progress notes posted yet.</p>
                      ) : (
                        studentGrades.slice(0, 3).map((grade) => (
                          <div key={grade.id} className="flex items-center justify-between rounded-xl border border-gray-100 p-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-medium text-gray-900">{grade.subject}</p>
                                {grade.assignment_submission_id && <Badge variant="secondary">Assignment</Badge>}
                              </div>
                              <p className="text-xs text-gray-500">{new Date(grade.graded_at).toLocaleDateString()}</p>
                            </div>
                            <p className="font-bold text-gray-900">
                              {grade.letter_grade || (grade.score !== null ? `${grade.score}/${grade.max_score || 100}` : 'Posted')}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )
      )}

      {activeTab === 'homework' && (
        assignments.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-xl border border-dashed border-gray-200">
            <ClipboardList className="h-10 w-10 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 font-medium">No homework posted yet</p>
            <p className="text-gray-400 text-sm mt-1">Assignments from the school will appear here.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {assignments.map((assignment) => {
              const relatedSubmissions = submissions.filter((submission) => submission.assignment_id === assignment.id)
              return (
                <Card key={assignment.id}>
                    <CardContent className="p-5">
                      <div className="flex items-start gap-4">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-soft)] text-[var(--role-parent)]">
                          <ClipboardList className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="secondary">{assignment.subject}</Badge>
                            {assignment.due_date && <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--slate-light)]"><CalendarDays className="h-3.5 w-3.5" />Due {new Date(assignment.due_date).toLocaleDateString()}</span>}
                          </div>
                          <h3 className="mt-2 font-bold text-gray-900">{assignment.title}</h3>
                          <p className="mt-2 text-sm leading-6 text-gray-600">{assignment.instructions}</p>
                          <p className="mt-3 text-xs font-semibold text-[var(--slate-light)]">{assignment.grade_levels?.length ? assignment.grade_levels.join(', ') : 'All grades'}</p>

                          <div className="mt-4 rounded-[10px] border border-[var(--line)] bg-[var(--bg-soft)] p-3">
                            {relatedSubmissions.length === 0 ? (
                              <p className="text-sm text-[var(--slate)]">Not submitted yet.</p>
                            ) : (
                              <div className="space-y-3">
                                {relatedSubmissions.map((submission) => {
                                  const student = students.find((item) => item.id === submission.student_id)
                                  return (
                                    <div key={submission.id} className="rounded-[10px] bg-white p-3">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className="text-sm font-semibold text-[var(--navy)]">
                                          {student ? `${student.first_name} ${student.last_name}` : 'Student'}
                                        </p>
                                        <Badge variant={submission.status === 'reviewed' ? 'success' : submission.status === 'returned' ? 'destructive' : 'secondary'}>
                                          {submission.status}
                                        </Badge>
                                      </div>
                                      <p className="mt-2 text-sm leading-6 text-[var(--slate)]">{submission.response}</p>
                                      {submission.feedback && (
                                        <div className="mt-3 rounded-lg border border-[var(--line)] p-3">
                                          <p className="text-xs font-semibold uppercase tracking-[1px] text-[var(--emerald-dark)]">Guide feedback</p>
                                          <p className="mt-1 text-sm leading-6 text-[var(--slate)]">{submission.feedback}</p>
                                        </div>
                                      )}
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </CardContent>
                </Card>
              )
            })}
          </div>
        )
      )}

      {activeTab === 'bills' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardContent className="p-5">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                  <CreditCard className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-bold text-gray-900">Current balance</h3>
                    <span className="text-xl font-black text-gray-900">$0</span>
                  </div>
                  <p className="mt-1 text-sm text-gray-500">No bills are due right now.</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-600">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900">Payment history</h3>
                  <p className="mt-1 text-sm text-gray-500">Invoices and payment receipts will appear here once billing is enabled by the school.</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="mt-8 rounded-[13px] border border-[var(--role-parent)] bg-white p-5 shadow-[var(--shadow-rest)]">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-gray-900">{isOperator ? 'Parent portal scope' : 'Your parent view'}</h2>
          <p className="mt-1 text-xs leading-relaxed text-gray-500">
            {isOperator
              ? 'This area stays focused on family communication and parent contact management. Learning content stays with the teacher/guide workspace.'
              : 'Parents can read school updates, follow student progress, and review billing without seeing school administration tools.'}
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {[
            { icon: MessageSquare, title: 'School announcements', desc: isOperator ? 'Send updates to families and students from one place.' : 'Read updates published by the school.', color: 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' },
            { icon: CheckCircle2, title: 'Progress summaries', desc: isOperator ? 'Parents see progress summaries when student records are connected.' : `${attendanceRate === null ? 'Attendance and academic progress appear here when posted.' : `${attendanceRate}% attendance across connected records.`}`, color: 'bg-green-50 text-green-700' },
            { icon: CreditCard, title: 'Billing actions', desc: isOperator ? 'Tuition and payment actions will live here, not in school operations.' : 'Bills due and payment history live on the parent side.', color: 'bg-amber-50 text-amber-700' },
          ].map(item => {
          const Icon = item.icon
          return (
            <div key={item.title} className="rounded-xl border border-gray-100 bg-white p-4">
              <div className={`w-9 h-9 rounded-lg ${item.color} flex items-center justify-center mb-3`}><Icon className="h-4 w-4" /></div>
              <h4 className="font-semibold text-gray-900 text-sm mb-1">{item.title}</h4>
              <p className="text-xs text-gray-500 leading-relaxed">{item.desc}</p>
            </div>
          )
        })}
        </div>
      </div>

      {isOperator && (
        <Dialog open={showModal} onOpenChange={setShowModal}>
          <DialogContent>
            <DialogHeader><DialogTitle>New Announcement</DialogTitle></DialogHeader>
            <form onSubmit={handleSave} className="space-y-4">
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Title *</label><Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="e.g. No school Friday, Field trip reminder..." required /></div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Message *</label>
                <Textarea value={form.body} onChange={e => setForm(f => ({ ...f, body: e.target.value }))} placeholder="Write your announcement here..." className="h-28" required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Send To</label>
                  <Select value={form.audience} onValueChange={v => setForm(f => ({ ...f, audience: v as AudienceType }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{AUDIENCE_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="flex items-end pb-0.5">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={form.is_pinned} onChange={e => setForm(f => ({ ...f, is_pinned: e.target.checked }))} className="h-4 w-4 rounded accent-[var(--emerald)]" />
                    <span className="text-sm font-medium text-gray-700">Pin this announcement</span>
                  </label>
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setShowModal(false)}>Cancel</Button>
                <Button type="submit" className="flex-1" disabled={saving}>{saving ? 'Sending...' : 'Send Announcement'}</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
