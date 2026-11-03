'use client'

import FamilyLearningUpdates from '@/components/FamilyLearningUpdates'
import FamilyManager from '@/components/FamilyManager'
import type { FamilyView } from '@/lib/families'
import { useState, useCallback, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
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
import {
  MessageSquare,
  Plus,
  Pin,
  Trash2,
  Users,
  Bell,
  CreditCard,
  TrendingUp,
  FileText,
  ClipboardList,
  CalendarDays,
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import type { UserRole } from '@/lib/auth/roles'
import { BODY_MAX, TITLE_MAX, isExpired } from '@/lib/announcements'
import { DEFAULT_MODULE_VISIBILITY, type ModuleVisibility } from '@/lib/modules'

interface Announcement {
  id: string
  title: string
  body: string
  audience: 'all' | 'parents' | 'students'
  is_pinned: boolean
  expires_at?: string | null
  created_at: string
}
interface Student {
  id: string
  school_id?: string
  first_name: string
  last_name: string
  grade_level: string | null
  parent_name: string | null
  parent_email: string | null
}
interface AttendanceRecord {
  id: string
  student_id: string
  status: 'present' | 'absent' | 'late' | 'excused'
  date: string
}
interface GradeRecord {
  id: string
  student_id: string
  assignment_id: string | null
  assignment_submission_id: string | null
  quiz_id: string | null
  quiz_attempt_id: string | null
  subject: string
  score: number | null
  max_score: number | null
  letter_grade: string | null
  graded_at: string
}
interface AssignmentRecord {
  id: string
  title: string
  subject: string
  instructions: string
  grade_levels: string[] | null
  due_date: string | null
  status: 'draft' | 'published' | 'archived'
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
interface InvoiceRecord {
  id: string
  student_id: string | null
  parent_email: string
  title: string
  description: string | null
  amount: number
  currency: string | null
  due_date: string | null
  status: 'draft' | 'sent' | 'paid' | 'void'
  paid_at: string | null
  receipt_url?: string | null
  stripe_checkout_session_id?: string | null
  payment_reference?: string | null
  payment_note?: string | null
  payment_method?: string | null
  created_at: string
  students?: { first_name: string; last_name: string; grade_level: string | null } | null
}

const AUDIENCE_OPTIONS = [
  { value: 'all', label: 'Everyone' },
  { value: 'parents', label: 'Parents Only' },
  { value: 'students', label: 'Students Only' },
]
type AudienceType = 'all' | 'parents' | 'students'
type FormState = {
  title: string
  body: string
  audience: AudienceType
  is_pinned: boolean
  /** yyyy-mm-dd, empty for no end date */
  ends_on: string
  /** also email the families when this is first posted */
  notify: boolean
}
const emptyForm: FormState = {
  title: '',
  body: '',
  audience: 'all',
  is_pinned: false,
  ends_on: '',
  notify: false,
}
const localDate = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** An announcement ends at the close of the chosen day, in the operator's own time zone. */
const endOfDayIso = (day: string) => new Date(`${day}T23:59:59`).toISOString()
const NO_STUDENT = 'no-student'
type ActiveTab = 'announcements' | 'progress' | 'homework' | 'bills'
type InvoiceFormState = {
  student_id: string
  parent_email: string
  title: string
  description: string
  amount: string
  due_date: string
  status: 'sent' | 'draft'
}
const emptyInvoiceForm: InvoiceFormState = {
  student_id: NO_STUDENT,
  parent_email: '',
  title: '',
  description: '',
  amount: '',
  due_date: '',
  status: 'sent',
}

interface Props {
  onlinePaymentsConfigured?: boolean
  paymentNotice?: string | null
  initialActiveTab?: ActiveTab
  viewerRole: UserRole
  initialAnnouncements: Announcement[]
  initialStudents: Student[]
  initialFamilies: FamilyView[]
  initialAttendance: AttendanceRecord[]
  initialGrades: GradeRecord[]
  initialAssignments: AssignmentRecord[]
  initialSubmissions: AssignmentSubmissionRecord[]
  initialInvoices: InvoiceRecord[]
  moduleVisibility: ModuleVisibility
}

export default function ParentsClient({
  onlinePaymentsConfigured = false,
  paymentNotice = null,
  initialActiveTab = 'announcements',
  viewerRole,
  initialAnnouncements,
  initialStudents,
  initialFamilies,
  initialAttendance,
  initialGrades,
  initialAssignments,
  initialSubmissions,
  initialInvoices,
  moduleVisibility = DEFAULT_MODULE_VISIBILITY,
}: Props) {
  const isOperator = viewerRole === 'operator'
  const [announcements, setAnnouncements] = useState<Announcement[]>(initialAnnouncements)
  const [students] = useState<Student[]>(initialStudents)
  const [families, setFamilies] = useState<FamilyView[]>(initialFamilies)
  const [attendance] = useState<AttendanceRecord[]>(initialAttendance)
  const [grades] = useState<GradeRecord[]>(initialGrades)
  const [assignments] = useState<AssignmentRecord[]>(initialAssignments)
  const [submissions] = useState<AssignmentSubmissionRecord[]>(initialSubmissions)
  const [invoices, setInvoices] = useState<InvoiceRecord[]>(initialInvoices)
  const [showModal, setShowModal] = useState(false)
  const [showInvoiceModal, setShowInvoiceModal] = useState(false)
  const [offlineInvoice, setOfflineInvoice] = useState<InvoiceRecord | null>(null)
  const [offlineForm, setOfflineForm] = useState({
    method: 'bank_transfer',
    date: new Date().toISOString().slice(0, 10),
    reference: '',
    note: '',
  })
  const [offlineSaving, setOfflineSaving] = useState(false)
  const [offlineError, setOfflineError] = useState('')
  async function recordOfflinePayment(event: React.FormEvent) {
    event.preventDefault()
    if (!offlineInvoice) return
    setOfflineSaving(true)
    setOfflineError('')
    try {
      const response = await fetch(`/api/invoices/${offlineInvoice.id}/offline-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(offlineForm),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not record payment.')
      setInvoices((current) =>
        current.map((invoice) => (invoice.id === data.invoice.id ? data.invoice : invoice)),
      )
      setOfflineInvoice(null)
      setPaymentBanner('Offline payment recorded. The invoice is now paid.')
    } catch (error) {
      setOfflineError(error instanceof Error ? error.message : 'Could not record payment.')
    } finally {
      setOfflineSaving(false)
    }
  }
  const [form, setForm] = useState<FormState>(emptyForm)
  const [invoiceForm, setInvoiceForm] = useState<InvoiceFormState>(emptyInvoiceForm)
  const [saving, setSaving] = useState(false)
  const [invoiceSaving, setInvoiceSaving] = useState(false)
  const [invoiceError, setInvoiceError] = useState('')
  const [activeTab] = useState<ActiveTab>(initialActiveTab)

  const fetchAnnouncements = useCallback(async () => {
    const res = await fetch('/api/announcements')
    const data = await res.json()
    setAnnouncements(data.announcements || [])
  }, [])

  const [editingId, setEditingId] = useState<string | null>(null)
  const [announcementError, setAnnouncementError] = useState('')
  const [sentNote, setSentNote] = useState('')

  const openAnnouncement = (ann: Announcement | null) => {
    setAnnouncementError('')
    setEditingId(ann?.id ?? null)
    setForm(
      ann
        ? {
            title: ann.title,
            body: ann.body,
            audience: ann.audience,
            is_pinned: ann.is_pinned,
            ends_on: ann.expires_at ? localDate(ann.expires_at) : '',
            notify: false,
          }
        : emptyForm,
    )
    setShowModal(true)
  }

  const saveAnnouncement = async (id: string | null, body: Record<string, unknown>) => {
    const res = await fetch(id ? `/api/announcements?id=${id}` : '/api/announcements', {
      method: id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.announcement) return data.error || 'That did not save. Please try again.'
    await fetchAnnouncements()
    if (data.emailNote) setSentNote(data.emailNote)
    else if (data.emailed) setSentNote(`Announcement posted. Emailing ${data.emailed} ${data.emailed === 1 ? 'family' : 'families'}.`)
    else setSentNote('')
    return ''
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setAnnouncementError('')
    const { ends_on, notify, ...fields } = form
    // Only send an end date when one is set or is being cleared, so the field stays optional.
    const body: Record<string, unknown> = { ...fields }
    if (ends_on) body.expires_at = endOfDayIso(ends_on)
    else if (editingId) body.expires_at = null
    setSentNote('')
    // Emails go out only when an announcement is first posted, never when it is edited.
    if (!editingId && notify) body.notify = true
    const error = await saveAnnouncement(editingId, body).catch(
      () => 'That did not save. Check your connection and try again.',
    )
    setSaving(false)
    if (error) return setAnnouncementError(error)
    setShowModal(false)
    setForm(emptyForm)
  }

  const togglePin = async (ann: Announcement) => {
    const error = await saveAnnouncement(ann.id, { is_pinned: !ann.is_pinned }).catch(
      () => 'That did not save. Check your connection and try again.',
    )
    if (error) alert(error)
  }

  const handleDelete = async (id: string) => {
    await fetch(`/api/announcements?id=${id}`, { method: 'DELETE' })
    setAnnouncements((prev) => prev.filter((a) => a.id !== id))
  }

  const fetchInvoices = useCallback(async () => {
    const res = await fetch('/api/invoices')
    const data = await res.json()
    setInvoices(data.invoices || [])
  }, [])

  const handleInvoiceStudentChange = (studentId: string) => {
    const selectedStudent = students.find((student) => student.id === studentId)
    setInvoiceForm((current) => ({
      ...current,
      student_id: studentId,
      parent_email: selectedStudent?.parent_email || current.parent_email,
    }))
  }

  const handleInvoiceSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setInvoiceSaving(true)
    setInvoiceError('')
    const res = await fetch('/api/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...invoiceForm,
        student_id: invoiceForm.student_id === NO_STUDENT ? null : invoiceForm.student_id,
      }),
    })
    const data = await res.json()
    if (!res.ok) {
      setInvoiceError(data.error || 'Could not save invoice.')
      setInvoiceSaving(false)
      return
    }
    await fetchInvoices()
    setInvoiceForm(emptyInvoiceForm)
    setShowInvoiceModal(false)
    setInvoiceSaving(false)
  }

  const updateInvoiceStatus = async (id: string, status: InvoiceRecord['status']) => {
    const res = await fetch('/api/invoices', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    })
    const data = await res.json()
    if (res.ok) {
      setInvoices((current) =>
        current.map((invoice) => (invoice.id === id ? data.invoice : invoice)),
      )
    }
  }

  const [payingInvoiceId, setPayingInvoiceId] = useState<string | null>(null)
  const [paymentBanner, setPaymentBanner] = useState<string | null>(paymentNotice)

  useEffect(() => {
    if (viewerRole !== 'parent') return
    const query = new URLSearchParams(window.location.search)
    if (query.get('payment') === 'cancelled') return
    const invoiceId = query.get('invoice_id'),
      sessionId = query.get('session_id')
    if (query.get('payment') !== 'returned' || !invoiceId || !sessionId) return
    let cancelled = false
    void (async () => {
      try {
        const response = await fetch(`/api/invoices/${encodeURIComponent(invoiceId)}/confirm`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId }),
        })
        const data = await response.json()
        if (cancelled) return
        setPaymentBanner(
          response.ok && data.paid
            ? 'Payment confirmed. Your receipt appears in payment history.'
            : 'Payment confirmation is pending. Refresh this page shortly; please avoid paying again.',
        )
        if (response.ok && data.paid) {
          const refreshed = await fetch('/api/invoices', { cache: 'no-store' })
          const payload = await refreshed.json()
          if (!cancelled && refreshed.ok) setInvoices(payload.invoices)
        }
      } catch {
        if (!cancelled)
          setPaymentBanner(
            'Payment confirmation is pending. Refresh shortly to check your invoice.',
          )
      }
    })()
    return () => {
      cancelled = true
    }
  }, [viewerRole])

  const handlePayInvoice = async (invoiceId: string) => {
    setPayingInvoiceId(invoiceId)
    setPaymentBanner(null)
    try {
      const res = await fetch(`/api/invoices/${invoiceId}/checkout`, {
        method: 'POST',
      })
      const data = await res.json()
      if (!res.ok) {
        alert(data.error || 'Failed to start payment checkout.')
        setPayingInvoiceId(null)
        return
      }

      if (data.paid) {
        const refreshed = await fetch('/api/invoices', { cache: 'no-store' })
        const payload = await refreshed.json()
        if (refreshed.ok) setInvoices(payload.invoices)
        setPaymentBanner('Payment confirmed. Your receipt appears in payment history.')
      } else if (data.url) {
        window.location.assign(data.url)
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Payment could not be opened.')
    } finally {
      setPayingInvoiceId(null)
    }
  }

  const audienceColors: Record<string, 'default' | 'secondary' | 'outline'> = {
    all: 'default',
    parents: 'secondary',
    students: 'outline',
  }
  const activeInvoices = invoices.filter((invoice) => invoice.status === 'sent')
  const paidInvoices = invoices.filter((invoice) => invoice.status === 'paid')
  const outstandingBalance = activeInvoices.reduce(
    (total, invoice) => total + Number(invoice.amount || 0),
    0,
  )
  const money = (amount: number | string, currency = 'USD') =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(Number(amount || 0))
  const pendingAssignments = assignments.filter(
    (assignment) => !submissions.some((submission) => submission.assignment_id === assignment.id),
  )
  const latestGrades = [...grades]
    .sort((a, b) => new Date(b.graded_at).getTime() - new Date(a.graded_at).getTime())
    .slice(0, 5)
  const importantAnnouncements = announcements.filter((announcement) => announcement.is_pinned)

  if (!isOperator) {
    return (
      <div className="p-8">
        <div className="mb-8">
          <p className="text-sm font-bold uppercase tracking-[0.12em] text-[var(--emerald-dark)]">
            Family portal
          </p>
          <h1 className="mt-2 text-3xl font-black text-[var(--navy)]">What needs your attention</h1>
          <p className="mt-2 max-w-2xl text-[var(--slate)]">
            School updates, student progress, homework, and billing in one parent-friendly view.
          </p>
        </div>

        {paymentBanner && (
          <p
            role="status"
            className="mb-6 rounded-xl border border-[var(--line)] bg-white p-4 text-sm text-[var(--navy)]"
          >
            {paymentBanner}
          </p>
        )}

        <FamilyLearningUpdates />

        {families.length > 0 && (
          <section aria-label="Your family" className="mb-6 space-y-4">
            {families.map((family) => (
              <Card key={family.id}>
                <CardContent className="space-y-3 p-5">
                  <div>
                    <h2 className="text-lg font-black text-[var(--navy)]">
                      {families.length > 1 ? `${family.name}’s family` : 'Your family'}
                    </h2>
                    <p className="text-sm text-[var(--slate)]">
                      Add or update your children, and set up each child’s own login.
                    </p>
                  </div>
                  <FamilyManager
                    family={family}
                    actor="parent"
                    onChange={(next) =>
                      setFamilies((current) => current.map((f) => (f.id === next.id ? next : f)))
                    }
                  />
                </CardContent>
              </Card>
            ))}
          </section>
        )}

        {importantAnnouncements.length > 0 && (
          <Card className="mb-6 border-amber-200 bg-amber-50">
            <CardContent className="flex items-start gap-3 p-5">
              <Bell className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <h2 className="font-black text-[var(--navy)]">Important from school</h2>
                <p className="mt-1 text-sm leading-6 text-[var(--slate)]">
                  {importantAnnouncements[0].title}
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        <div
          className={`grid gap-4 ${moduleVisibility.billing || moduleVisibility.studentHomework ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}
        >
          {moduleVisibility.billing && (
            <Card>
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[var(--slate)]">Balance due</p>
                    <p className="mt-2 text-3xl font-black text-[var(--navy)]">
                      {money(outstandingBalance)}
                    </p>
                    <p className="mt-1 text-sm text-[var(--slate-light)]">
                      {activeInvoices.length === 0
                        ? 'No bills due right now.'
                        : `${activeInvoices.length} open invoice${activeInvoices.length === 1 ? '' : 's'}.`}
                    </p>
                  </div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                    <CreditCard className="h-5 w-5" />
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[var(--slate)]">Students connected</p>
                  <p className="mt-2 text-3xl font-black text-[var(--navy)]">{students.length}</p>
                  <p className="mt-1 text-sm text-[var(--slate-light)]">
                    {latestGrades.length === 0
                      ? 'Progress appears when posted.'
                      : `${latestGrades.length} recent progress update${latestGrades.length === 1 ? '' : 's'}.`}
                  </p>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--emerald-tint)] text-[var(--emerald-dark)]">
                  <TrendingUp className="h-5 w-5" />
                </div>
              </div>
            </CardContent>
          </Card>

          {moduleVisibility.studentHomework && (
            <Card>
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[var(--slate)]">Homework to watch</p>
                    <p className="mt-2 text-3xl font-black text-[var(--navy)]">
                      {pendingAssignments.length}
                    </p>
                    <p className="mt-1 text-sm text-[var(--slate-light)]">
                      {pendingAssignments.length === 0
                        ? 'No unsubmitted homework showing.'
                        : 'Assignments not yet submitted.'}
                    </p>
                  </div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                    <ClipboardList className="h-5 w-5" />
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="mt-6 grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-6">
            <Card>
              <CardContent className="p-0">
                <div className="border-b border-[var(--line)] px-5 py-4">
                  <h2 className="text-lg font-black text-[var(--navy)]">School announcements</h2>
                  <p className="mt-1 text-sm text-[var(--slate)]">
                    Updates published by your school.
                  </p>
                </div>
                {announcements.length === 0 ? (
                  <div className="px-5 py-10 text-center">
                    <MessageSquare className="mx-auto h-10 w-10 text-gray-300" />
                    <p className="mt-3 font-semibold text-[var(--slate)]">No announcements yet</p>
                    <p className="mt-1 text-sm text-[var(--slate-light)]">
                      School updates will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--line)]">
                    {announcements.map((ann) => (
                      <article
                        key={ann.id}
                        className={
                          ann.is_pinned ? 'bg-[var(--emerald-tint)] px-5 py-4' : 'px-5 py-4'
                        }
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          {ann.is_pinned && (
                            <Pin className="h-3.5 w-3.5 text-[var(--emerald-dark)]" />
                          )}
                          <h3 className="font-bold text-[var(--navy)]">{ann.title}</h3>
                          {ann.is_pinned && <Badge variant="warning">Important</Badge>}
                          <Badge variant={audienceColors[ann.audience]} className="text-xs">
                            {
                              AUDIENCE_OPTIONS.find((option) => option.value === ann.audience)
                                ?.label
                            }
                          </Badge>
                        </div>
                        <p className="mt-2 text-sm leading-6 text-[var(--slate)]">{ann.body}</p>
                        <p className="mt-2 text-xs text-[var(--slate-light)]">
                          {formatDistanceToNow(new Date(ann.created_at), { addSuffix: true })}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-0">
                <div className="border-b border-[var(--line)] px-5 py-4">
                  <h2 className="text-lg font-black text-[var(--navy)]">Student progress</h2>
                  <p className="mt-1 text-sm text-[var(--slate)]">
                    Attendance and recent grades posted by the school.
                  </p>
                </div>
                {students.length === 0 ? (
                  <div className="px-5 py-10 text-center">
                    <Users className="mx-auto h-10 w-10 text-gray-300" />
                    <p className="mt-3 font-semibold text-[var(--slate)]">
                      No student record connected yet
                    </p>
                    <p className="mt-1 text-sm text-[var(--slate-light)]">
                      Ask the school to connect your parent email to your student.
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-4 p-5 lg:grid-cols-2">
                    {students.map((student) => {
                      const studentGrades = grades.filter(
                        (grade) => grade.student_id === student.id,
                      )
                      const studentAttendance = attendance.filter(
                        (record) => record.student_id === student.id,
                      )
                      const studentPresent = studentAttendance.filter(
                        (record) => record.status === 'present',
                      ).length
                      const studentAttendanceRate =
                        studentAttendance.length > 0
                          ? Math.round((studentPresent / studentAttendance.length) * 100)
                          : null
                      const latestGrade = studentGrades[0]

                      return (
                        <div
                          key={student.id}
                          className="rounded-xl border border-[var(--line)] bg-white p-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h3 className="font-black text-[var(--navy)]">
                                {student.first_name} {student.last_name}
                              </h3>
                              <p className="text-sm text-[var(--slate-light)]">
                                {student.grade_level || 'Grade not set'}
                              </p>
                            </div>
                            <Badge variant="secondary">
                              {studentAttendanceRate === null
                                ? 'No attendance'
                                : `${studentAttendanceRate}% attendance`}
                            </Badge>
                          </div>
                          <div className="mt-4 rounded-lg bg-[var(--bg-soft)] p-3">
                            {latestGrade ? (
                              <>
                                <p className="text-xs font-bold uppercase tracking-[0.1em] text-[var(--slate-light)]">
                                  Latest grade
                                </p>
                                <div className="mt-2 flex items-center justify-between gap-3">
                                  <span className="font-semibold text-[var(--navy)]">
                                    {latestGrade.subject}
                                  </span>
                                  <span className="font-black text-[var(--navy)]">
                                    {latestGrade.letter_grade ||
                                      (latestGrade.score !== null
                                        ? `${latestGrade.score}/${latestGrade.max_score || 100}`
                                        : 'Posted')}
                                  </span>
                                </div>
                              </>
                            ) : (
                              <p className="text-sm text-[var(--slate)]">No grades posted yet.</p>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            {moduleVisibility.billing && (
              <Card>
                <CardContent className="p-0">
                  <div className="border-b border-[var(--line)] px-5 py-4">
                    <h2 className="text-lg font-black text-[var(--navy)]">Bills</h2>
                    <p className="mt-1 text-sm text-[var(--slate)]">
                      Open invoices and recent payments.
                    </p>
                  </div>
                  <div className="p-5">
                    {activeInvoices.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[var(--line)] p-6 text-center">
                        <CreditCard className="mx-auto h-9 w-9 text-gray-300" />
                        <p className="mt-3 font-semibold text-[var(--slate)]">No bills due</p>
                        <p className="mt-1 text-sm text-[var(--slate-light)]">
                          Invoices from the school will appear here.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {activeInvoices.map((invoice) => (
                          <div
                            key={invoice.id}
                            className="rounded-xl border border-[var(--line)] p-4"
                          >
                            <div className="flex items-start justify-between gap-4">
                              <div>
                                <h3 className="font-bold text-[var(--navy)]">{invoice.title}</h3>
                                {invoice.due_date && (
                                  <p className="mt-1 text-xs font-semibold text-amber-700">
                                    Due {new Date(invoice.due_date).toLocaleDateString()}
                                  </p>
                                )}
                                {invoice.description && (
                                  <p className="mt-2 text-sm text-[var(--slate)]">
                                    {invoice.description}
                                  </p>
                                )}
                              </div>
                              <p className="font-black text-[var(--navy)]">
                                {money(invoice.amount, invoice.currency || 'USD')}
                              </p>
                            </div>
                            <Button
                              className="mt-4"
                              disabled={!onlinePaymentsConfigured || payingInvoiceId !== null}
                              onClick={() => handlePayInvoice(invoice.id)}
                            >
                              {payingInvoiceId === invoice.id
                                ? 'Opening checkout…'
                                : 'Pay securely'}
                            </Button>
                            <p className="mt-2 text-xs text-[var(--slate)]">
                              Secure checkout with Stripe. Contact your school if online payment is
                              unavailable.
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="mt-5 border-t border-[var(--line)] pt-5">
                      <h3 className="font-bold text-[var(--navy)]">Payment history</h3>
                      {paidInvoices.length === 0 ? (
                        <p className="mt-1 text-sm text-[var(--slate-light)]">
                          Paid invoices and receipts will appear here.
                        </p>
                      ) : (
                        <div className="mt-3 space-y-2">
                          {paidInvoices.slice(0, 5).map((invoice) => (
                            <div
                              key={invoice.id}
                              className="flex items-center justify-between gap-3 rounded-lg bg-[var(--bg-soft)] p-3"
                            >
                              <div>
                                <span className="text-sm font-semibold text-[var(--navy)]">
                                  {invoice.title}
                                </span>
                                {invoice.paid_at && (
                                  <p className="mt-1 text-xs text-[var(--slate)]">
                                    Paid {new Date(invoice.paid_at).toLocaleDateString()}
                                    {invoice.payment_method?.startsWith('offline_')
                                      ? ` · ${invoice.payment_method.slice(8).replaceAll('_', ' ')}`
                                      : invoice.payment_method === 'stripe'
                                        ? ' · Stripe'
                                        : ''}
                                  </p>
                                )}
                                {invoice.receipt_url && (
                                  <a
                                    className="mt-1 block text-xs font-semibold text-[var(--navy)] underline"
                                    href={invoice.receipt_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    View receipt
                                  </a>
                                )}
                              </div>
                              <span className="font-bold text-[var(--navy)]">
                                {money(invoice.amount, invoice.currency || 'USD')}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {moduleVisibility.studentHomework && (
              <Card>
                <CardContent className="p-0">
                  <div className="border-b border-[var(--line)] px-5 py-4">
                    <h2 className="text-lg font-black text-[var(--navy)]">Homework</h2>
                    <p className="mt-1 text-sm text-[var(--slate)]">
                      Assignments and feedback visible to your family.
                    </p>
                  </div>
                  {assignments.length === 0 ? (
                    <div className="px-5 py-10 text-center">
                      <ClipboardList className="mx-auto h-10 w-10 text-gray-300" />
                      <p className="mt-3 font-semibold text-[var(--slate)]">No homework posted</p>
                      <p className="mt-1 text-sm text-[var(--slate-light)]">
                        Assignments will appear here when published.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--line)]">
                      {assignments.slice(0, 6).map((assignment) => {
                        const relatedSubmissions = submissions.filter(
                          (submission) => submission.assignment_id === assignment.id,
                        )
                        return (
                          <div key={assignment.id} className="px-5 py-4">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="secondary">{assignment.subject}</Badge>
                              {assignment.due_date && (
                                <span className="text-xs font-semibold text-[var(--slate-light)]">
                                  Due {new Date(assignment.due_date).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                            <h3 className="mt-2 font-bold text-[var(--navy)]">
                              {assignment.title}
                            </h3>
                            <p className="mt-1 line-clamp-2 text-sm leading-6 text-[var(--slate)]">
                              {assignment.instructions}
                            </p>
                            <div className="mt-3">
                              {relatedSubmissions.length === 0 ? (
                                <Badge variant="warning">Not submitted</Badge>
                              ) : (
                                relatedSubmissions.map((submission) => (
                                  <Badge
                                    key={submission.id}
                                    variant={
                                      submission.status === 'reviewed'
                                        ? 'success'
                                        : submission.status === 'returned'
                                          ? 'destructive'
                                          : 'secondary'
                                    }
                                  >
                                    {submission.status}
                                  </Badge>
                                ))
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {activeTab === 'bills' ? 'Billing' : 'Announcements'}
          </h1>
          <p className="text-gray-500 mt-1">
            {isOperator
              ? activeTab === 'bills'
                ? 'Manage family invoices and balances.'
                : 'Share updates with your school community.'
              : 'View school updates, student progress, and family billing.'}
          </p>
        </div>
        {isOperator && activeTab === 'announcements' && (
          <Button onClick={() => openAnnouncement(null)}>
            <Plus className="h-4 w-4 mr-2" />
            New Announcement
          </Button>
        )}
        {isOperator && activeTab === 'bills' && moduleVisibility.billing && (
          <Button
            onClick={() => {
              setInvoiceForm(emptyInvoiceForm)
              setShowInvoiceModal(true)
            }}
          >
            <Plus className="h-4 w-4 mr-2" />
            New invoice
          </Button>
        )}
      </div>

      {isOperator && sentNote && activeTab === 'announcements' && (
        <p role="status" className="mb-4 rounded-lg bg-[var(--emerald-tint)] px-4 py-3 text-sm text-[var(--emerald-dark)]">
          {sentNote}
        </p>
      )}

      {activeTab === 'announcements' &&
        (announcements.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-xl border border-dashed border-gray-200">
            <MessageSquare className="h-10 w-10 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 font-medium">No announcements yet</p>
            <p className="text-gray-400 text-sm mt-1">
              {isOperator
                ? 'Send updates to parents and students.'
                : 'School announcements will appear here.'}
            </p>
            {isOperator && (
              <Button className="mt-4" onClick={() => openAnnouncement(null)}>
                <Plus className="h-4 w-4 mr-2" />
                Create First Announcement
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {announcements.map((ann) => (
              <Card
                key={ann.id}
                className={ann.is_pinned ? 'border-[var(--emerald)] bg-[var(--emerald-tint)]' : ''}
              >
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        {ann.is_pinned && (
                          <Pin className="h-3.5 w-3.5 flex-shrink-0 text-[var(--emerald-dark)]" />
                        )}
                        <h3 className="font-semibold text-gray-900">{ann.title}</h3>
                        {ann.is_pinned && <Badge variant="warning">Important</Badge>}
                        <Badge variant={audienceColors[ann.audience]} className="text-xs">
                          {AUDIENCE_OPTIONS.find((o) => o.value === ann.audience)?.label}
                        </Badge>
                        {isExpired(ann) && <Badge variant="secondary">Ended</Badge>}
                      </div>
                      <p className="text-sm text-gray-600 leading-relaxed mb-2 whitespace-pre-line">
                        {ann.body}
                      </p>
                      <p className="text-xs text-gray-400">
                        {formatDistanceToNow(new Date(ann.created_at), { addSuffix: true })}
                        {ann.expires_at && !isExpired(ann)
                          ? ` · ends ${new Date(ann.expires_at).toLocaleDateString()}`
                          : ''}
                      </p>
                    </div>
                    {isOperator && (
                      <div className="flex flex-shrink-0 items-center gap-1">
                        <Button variant="outline" size="sm" onClick={() => togglePin(ann)}>
                          {ann.is_pinned ? 'Unpin' : 'Pin'}
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => openAnnouncement(ann)}>
                          Edit
                        </Button>
                        <button
                          aria-label={`Delete ${ann.title}`}
                          onClick={() => handleDelete(ann.id)}
                          className="text-gray-400 hover:text-red-500 transition-colors p-1"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ))}

      {activeTab === 'progress' &&
        (students.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-xl border border-dashed border-gray-200">
            <TrendingUp className="h-10 w-10 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 font-medium">No student progress connected yet</p>
            <p className="text-gray-400 text-sm mt-1">
              Progress appears here once the school connects your student record.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {students.map((student) => {
              const studentGrades = grades.filter((grade) => grade.student_id === student.id)
              const studentAttendance = attendance.filter(
                (record) => record.student_id === student.id,
              )
              const studentPresent = studentAttendance.filter(
                (record) => record.status === 'present',
              ).length
              const studentAttendanceRate =
                studentAttendance.length > 0
                  ? Math.round((studentPresent / studentAttendance.length) * 100)
                  : null

              return (
                <Card key={student.id}>
                  <CardContent className="p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="font-bold text-gray-900">
                          {student.first_name} {student.last_name}
                        </h3>
                        <p className="text-sm text-gray-500">
                          {student.grade_level || 'Grade not set'}
                        </p>
                      </div>
                      <Badge variant="secondary">
                        {studentAttendanceRate === null
                          ? 'No attendance yet'
                          : `${studentAttendanceRate}% attendance`}
                      </Badge>
                    </div>
                    <div className="mt-5 space-y-3">
                      {studentGrades.length === 0 ? (
                        <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-500">
                          No grades or progress notes posted yet.
                        </p>
                      ) : (
                        studentGrades.slice(0, 3).map((grade) => (
                          <div
                            key={grade.id}
                            className="flex items-center justify-between rounded-xl border border-gray-100 p-3"
                          >
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-medium text-gray-900">{grade.subject}</p>
                                {grade.assignment_submission_id && (
                                  <Badge variant="secondary">Assignment</Badge>
                                )}
                                {grade.quiz_attempt_id && <Badge variant="secondary">Quiz</Badge>}
                              </div>
                              <p className="text-xs text-gray-500">
                                {new Date(grade.graded_at).toLocaleDateString()}
                              </p>
                            </div>
                            <p className="font-bold text-gray-900">
                              {grade.letter_grade ||
                                (grade.score !== null
                                  ? `${grade.score}/${grade.max_score || 100}`
                                  : 'Posted')}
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
        ))}

      {activeTab === 'homework' &&
        (assignments.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-xl border border-dashed border-gray-200">
            <ClipboardList className="h-10 w-10 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 font-medium">No homework posted yet</p>
            <p className="text-gray-400 text-sm mt-1">
              Assignments from the school will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {assignments.map((assignment) => {
              const relatedSubmissions = submissions.filter(
                (submission) => submission.assignment_id === assignment.id,
              )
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
                          {assignment.due_date && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--slate-light)]">
                              <CalendarDays className="h-3.5 w-3.5" />
                              Due {new Date(assignment.due_date).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-2 font-bold text-gray-900">{assignment.title}</h3>
                        <p className="mt-2 text-sm leading-6 text-gray-600">
                          {assignment.instructions}
                        </p>
                        <p className="mt-3 text-xs font-semibold text-[var(--slate-light)]">
                          {assignment.grade_levels?.length
                            ? assignment.grade_levels.join(', ')
                            : 'All grades'}
                        </p>

                        <div className="mt-4 rounded-[10px] border border-[var(--line)] bg-[var(--bg-soft)] p-3">
                          {relatedSubmissions.length === 0 ? (
                            <p className="text-sm text-[var(--slate)]">Not submitted yet.</p>
                          ) : (
                            <div className="space-y-3">
                              {relatedSubmissions.map((submission) => {
                                const student = students.find(
                                  (item) => item.id === submission.student_id,
                                )
                                return (
                                  <div key={submission.id} className="rounded-[10px] bg-white p-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <p className="text-sm font-semibold text-[var(--navy)]">
                                        {student
                                          ? `${student.first_name} ${student.last_name}`
                                          : 'Student'}
                                      </p>
                                      <Badge
                                        variant={
                                          submission.status === 'reviewed'
                                            ? 'success'
                                            : submission.status === 'returned'
                                              ? 'destructive'
                                              : 'secondary'
                                        }
                                      >
                                        {submission.status}
                                      </Badge>
                                    </div>
                                    <p className="mt-2 text-sm leading-6 text-[var(--slate)]">
                                      {submission.response}
                                    </p>
                                    {submission.feedback && (
                                      <div className="mt-3 rounded-lg border border-[var(--line)] p-3">
                                        <p className="text-xs font-semibold uppercase tracking-[1px] text-[var(--emerald-dark)]">
                                          Guide feedback
                                        </p>
                                        <p className="mt-1 text-sm leading-6 text-[var(--slate)]">
                                          {submission.feedback}
                                        </p>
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
        ))}

      {activeTab === 'bills' && (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-5">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                  <CreditCard className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-bold text-gray-900">
                      {isOperator ? 'Open invoice balance' : 'Current balance'}
                    </h3>
                    <span className="text-xl font-black text-gray-900">
                      {money(outstandingBalance)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-gray-500">
                    {activeInvoices.length === 0
                      ? 'No bills are due right now.'
                      : `${activeInvoices.length} invoice${activeInvoices.length === 1 ? '' : 's'} currently open.`}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {paymentBanner && (
            <div className="mb-4 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">
              <span>{paymentBanner}</span>
              <button
                onClick={() => setPaymentBanner(null)}
                className="ml-2 font-bold text-emerald-700 hover:text-emerald-900"
              >
                ✕
              </button>
            </div>
          )}

          {activeInvoices.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-xl border border-dashed border-gray-200">
              <CreditCard className="h-10 w-10 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500 font-medium">
                {isOperator ? 'No open invoices' : 'No bills due'}
              </p>
              <p className="text-gray-400 text-sm mt-1">
                {isOperator
                  ? 'Create an invoice for a family when tuition or fees are due.'
                  : 'Bills from the school will appear here.'}
              </p>
              {isOperator && (
                <Button className="mt-4" onClick={() => setShowInvoiceModal(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  Create invoice
                </Button>
              )}
            </div>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {activeInvoices.map((invoice) => (
                <Card key={invoice.id}>
                  <CardContent className="p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="warning">{invoice.status}</Badge>
                          {invoice.due_date && (
                            <span className="text-xs font-semibold text-[var(--slate-light)]">
                              Due {new Date(invoice.due_date).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-2 font-bold text-[var(--navy)]">{invoice.title}</h3>
                        <p className="mt-1 text-sm text-[var(--slate)]">
                          {invoice.students
                            ? `${invoice.students.first_name} ${invoice.students.last_name}`
                            : invoice.parent_email}
                        </p>
                        {invoice.description && (
                          <p className="mt-3 text-sm leading-6 text-[var(--slate)]">
                            {invoice.description}
                          </p>
                        )}
                      </div>
                      <p className="text-xl font-black text-[var(--navy)]">
                        {money(invoice.amount, invoice.currency || 'USD')}
                      </p>
                    </div>
                    {isOperator ? (
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          onClick={() => {
                            setOfflineError('')
                            setOfflineForm({
                              method: 'bank_transfer',
                              date: new Date().toISOString().slice(0, 10),
                              reference: '',
                              note: '',
                            })
                            setOfflineInvoice(invoice)
                          }}
                        >
                          Record offline payment
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={Boolean(invoice.stripe_checkout_session_id)}
                          onClick={() => updateInvoiceStatus(invoice.id, 'void')}
                        >
                          Void
                        </Button>
                        {invoice.stripe_checkout_session_id && (
                          <p className="w-full text-xs text-[var(--slate)]">
                            Stripe checkout started. Recording an offline payment will first close
                            any unpaid checkout.
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          className="bg-[var(--emerald-dark)] hover:bg-[#059669] text-white"
                          onClick={() => handlePayInvoice(invoice.id)}
                          disabled={payingInvoiceId === invoice.id}
                        >
                          <CreditCard className="h-4 w-4 mr-1.5" />
                          {payingInvoiceId === invoice.id ? 'Processing...' : 'Pay Invoice'}
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          <Card>
            <CardContent className="p-5">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-600">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900">Payment history</h3>
                  {paidInvoices.length === 0 ? (
                    <p className="mt-1 text-sm text-gray-500">
                      Paid invoices and receipts will appear here.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {paidInvoices.slice(0, 5).map((invoice) => (
                        <div
                          key={invoice.id}
                          className="flex items-center justify-between gap-3 rounded-lg bg-[var(--bg-soft)] p-3"
                        >
                          <div>
                            <p className="text-sm font-semibold text-[var(--navy)]">
                              {invoice.title}
                            </p>
                            <p className="text-xs text-[var(--slate-light)]">
                              {invoice.payment_method?.startsWith('offline_')
                                ? `Offline · ${invoice.payment_method.slice(8).replaceAll('_', ' ')} · `
                                : invoice.payment_method === 'stripe'
                                  ? 'Stripe · '
                                  : ''}
                              {invoice.paid_at
                                ? new Date(invoice.paid_at).toLocaleDateString()
                                : 'Paid'}
                              {invoice.payment_reference ? ` · ${invoice.payment_reference}` : ''}
                            </p>
                            {invoice.payment_note && (
                              <p className="mt-1 text-xs text-[var(--slate)]">
                                {invoice.payment_note}
                              </p>
                            )}
                            {invoice.receipt_url && (
                              <a
                                href={invoice.receipt_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs font-semibold underline"
                              >
                                View receipt
                              </a>
                            )}
                          </div>
                          <span className="font-bold text-[var(--navy)]">
                            {money(invoice.amount, invoice.currency || 'USD')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {isOperator && (
        <Dialog
          open={Boolean(offlineInvoice)}
          onOpenChange={(open) => {
            if (!open && !offlineSaving) setOfflineInvoice(null)
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Record offline payment</DialogTitle>
            </DialogHeader>
            <form onSubmit={recordOfflinePayment} className="space-y-4 mt-4">
              <p className="text-sm text-[var(--slate)]">
                Record the full payment of{' '}
                {offlineInvoice
                  ? money(offlineInvoice.amount, offlineInvoice.currency || 'USD')
                  : ''}{' '}
                for {offlineInvoice?.title}. Use this only after the school has received the money.
              </p>
              <label className="block text-sm font-medium">
                Payment method
                <select
                  className="mt-1 block w-full rounded-lg border border-[var(--line)] bg-white p-2"
                  value={offlineForm.method}
                  onChange={(e) => setOfflineForm({ ...offlineForm, method: e.target.value })}
                >
                  <option value="bank_transfer">Bank transfer</option>
                  <option value="cash">Cash</option>
                  <option value="cheque">Cheque</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="block text-sm font-medium">
                Payment date
                <Input
                  className="mt-1"
                  type="date"
                  required
                  max={new Date().toISOString().slice(0, 10)}
                  value={offlineForm.date}
                  onChange={(e) => setOfflineForm({ ...offlineForm, date: e.target.value })}
                />
              </label>
              <label className="block text-sm font-medium">
                Reference (optional)
                <Input
                  className="mt-1"
                  maxLength={200}
                  placeholder="Transfer reference or cheque number"
                  value={offlineForm.reference}
                  onChange={(e) => setOfflineForm({ ...offlineForm, reference: e.target.value })}
                />
              </label>
              <label className="block text-sm font-medium">
                Internal note (optional)
                <Textarea
                  className="mt-1"
                  maxLength={1000}
                  value={offlineForm.note}
                  onChange={(e) => setOfflineForm({ ...offlineForm, note: e.target.value })}
                />
              </label>
              {offlineError && (
                <p role="alert" className="text-sm text-red-700">
                  {offlineError}
                </p>
              )}
              <Button type="submit" disabled={offlineSaving}>
                {offlineSaving ? 'Recording…' : 'Record payment'}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {isOperator && (
        <Dialog open={showModal} onOpenChange={setShowModal}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit announcement' : 'New Announcement'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
                <Input
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. No school Friday, Field trip reminder..."
                  maxLength={TITLE_MAX}
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Message *</label>
                <Textarea
                  value={form.body}
                  onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
                  placeholder="Write your announcement here..."
                  className="h-28"
                  maxLength={BODY_MAX}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Send To</label>
                  <Select
                    value={form.audience}
                    onValueChange={(v) => setForm((f) => ({ ...f, audience: v as AudienceType }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {AUDIENCE_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end pb-0.5">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_pinned}
                      onChange={(e) => setForm((f) => ({ ...f, is_pinned: e.target.checked }))}
                      className="h-4 w-4 rounded accent-[var(--emerald)]"
                    />
                    <span className="text-sm font-medium text-gray-700">Mark as important</span>
                  </label>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Stop showing after (optional)
                </label>
                <Input
                  type="date"
                  value={form.ends_on}
                  min={localDate(new Date().toISOString())}
                  onChange={(e) => setForm((f) => ({ ...f, ends_on: e.target.value }))}
                />
              </div>
              {!editingId && form.audience !== 'students' && (
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.notify}
                    onChange={(e) => setForm((f) => ({ ...f, notify: e.target.checked }))}
                    className="h-4 w-4 rounded accent-[var(--emerald)]"
                  />
                  <span className="text-sm font-medium text-gray-700">Also email families</span>
                </label>
              )}
              {announcementError && (
                <p role="alert" className="text-sm text-red-700">
                  {announcementError}
                </p>
              )}
              <div className="flex gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setShowModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" className="flex-1" disabled={saving}>
                  {saving ? 'Saving...' : editingId ? 'Save changes' : 'Send Announcement'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {isOperator && (
        <Dialog open={showInvoiceModal} onOpenChange={setShowInvoiceModal}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New Invoice</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleInvoiceSave} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Student / family
                </label>
                <Select value={invoiceForm.student_id} onValueChange={handleInvoiceStudentChange}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_STUDENT}>No student selected</SelectItem>
                    {students
                      .filter((student) => student.parent_email)
                      .map((student) => (
                        <SelectItem key={student.id} value={student.id}>
                          {student.first_name} {student.last_name} · {student.parent_email}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Parent email *
                </label>
                <Input
                  value={invoiceForm.parent_email}
                  onChange={(e) =>
                    setInvoiceForm((current) => ({ ...current, parent_email: e.target.value }))
                  }
                  placeholder="parent@email.com"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
                  <Input
                    value={invoiceForm.title}
                    onChange={(e) =>
                      setInvoiceForm((current) => ({ ...current, title: e.target.value }))
                    }
                    placeholder="Monthly tuition"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Amount *</label>
                  <Input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={invoiceForm.amount}
                    onChange={(e) =>
                      setInvoiceForm((current) => ({ ...current, amount: e.target.value }))
                    }
                    placeholder="500.00"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Due date</label>
                  <Input
                    type="date"
                    value={invoiceForm.due_date}
                    onChange={(e) =>
                      setInvoiceForm((current) => ({ ...current, due_date: e.target.value }))
                    }
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                  <Select
                    value={invoiceForm.status}
                    onValueChange={(value) =>
                      setInvoiceForm((current) => ({
                        ...current,
                        status: value as InvoiceFormState['status'],
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sent">Send to parent</SelectItem>
                      <SelectItem value="draft">Save draft</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <Textarea
                  value={invoiceForm.description}
                  onChange={(e) =>
                    setInvoiceForm((current) => ({ ...current, description: e.target.value }))
                  }
                  placeholder="Optional invoice details..."
                  className="h-24"
                />
              </div>
              {invoiceError && (
                <div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
                  {invoiceError}
                </div>
              )}
              <div className="flex gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setShowInvoiceModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" className="flex-1" disabled={invoiceSaving}>
                  {invoiceSaving ? 'Saving...' : 'Save invoice'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
