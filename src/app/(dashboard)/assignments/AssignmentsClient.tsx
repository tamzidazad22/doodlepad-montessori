'use client'

import { useState } from 'react'
import { BookOpen, CalendarDays, ClipboardList, MessageSquareText, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Assignment, AssignmentGrade, AssignmentSubmission } from '@/lib/assignments'

const SUBJECTS = ['Math', 'Language Arts', 'Science', 'History', 'Islamic Studies', 'Arabic', 'Quran', 'Art', 'Music', 'PE', 'Social Studies', 'Other']
const GRADES = ['Pre-K', 'K', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th']

type FormState = {
  title: string
  subject: string
  instructions: string
  grade_levels: string[]
  due_date: string
  status: 'draft' | 'published'
}

const emptyForm: FormState = {
  title: '',
  subject: '',
  instructions: '',
  grade_levels: [],
  due_date: '',
  status: 'published',
}

type AssignmentSubmissionWithRelations = AssignmentSubmission & {
  students?: { first_name: string; last_name: string; grade_level: string | null } | null
  assignments?: { title: string; subject: string; due_date: string | null } | null
  grade?: AssignmentGrade | null
}

type GradeDraft = {
  score: string
  maxScore: string
  letterGrade: string
}

export default function AssignmentsClient({
  initialAssignments,
  initialSubmissions,
  hasLinkedSchool,
}: {
  initialAssignments: Assignment[]
  initialSubmissions: AssignmentSubmissionWithRelations[]
  hasLinkedSchool: boolean
}) {
  const [assignments, setAssignments] = useState(initialAssignments)
  const [submissions, setSubmissions] = useState(initialSubmissions)
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({})
  const [gradeDrafts, setGradeDrafts] = useState<Record<string, GradeDraft>>(() => Object.fromEntries(
    initialSubmissions.map((submission) => [
      submission.id,
      {
        score: submission.grade?.score === null || submission.grade?.score === undefined ? '' : String(submission.grade.score),
        maxScore: submission.grade?.max_score === null || submission.grade?.max_score === undefined ? '100' : String(submission.grade.max_score),
        letterGrade: submission.grade?.letter_grade || '',
      },
    ])
  ))
  const [reviewingId, setReviewingId] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const refreshAssignments = async () => {
    const res = await fetch('/api/assignments')
    const data = await res.json()
    setAssignments(data.assignments || [])
  }

  const refreshSubmissions = async () => {
    const res = await fetch('/api/assignment-submissions')
    const data = await res.json()
    setSubmissions(data.submissions || [])
  }

  const toggleGrade = (grade: string) => {
    setForm((current) => ({
      ...current,
      grade_levels: current.grade_levels.includes(grade)
        ? current.grade_levels.filter((item) => item !== grade)
        : [...current.grade_levels, grade],
    }))
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')

    const res = await fetch('/api/assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    const data = await res.json()

    if (!res.ok) {
      setError(data.error || 'Could not save assignment.')
      setSaving(false)
      return
    }

    await refreshAssignments()
    setForm(emptyForm)
    setShowModal(false)
    setSaving(false)
  }

  const handleDelete = async (id: string) => {
    await fetch(`/api/assignments?id=${id}`, { method: 'DELETE' })
    setAssignments((current) => current.filter((assignment) => assignment.id !== id))
    setSubmissions((current) => current.filter((submission) => submission.assignment_id !== id))
  }

  const handleReview = async (submission: AssignmentSubmissionWithRelations, status: 'reviewed' | 'returned', publishGrade = false) => {
    setReviewingId(submission.id)
    setError('')
    const gradeDraft = gradeDrafts[submission.id] || { score: '', maxScore: '100', letterGrade: '' }
    const res = await fetch('/api/assignment-submissions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: submission.id,
        status,
        feedback: feedbackDrafts[submission.id] ?? submission.feedback ?? '',
        publishGrade,
        score: gradeDraft.score,
        maxScore: gradeDraft.maxScore,
        letterGrade: gradeDraft.letterGrade,
      }),
    })
    const data = await res.json()

    if (res.ok) {
      setSubmissions((current) => current.map((item) => (item.id === submission.id ? { ...item, ...data.submission } : item)))
      await refreshSubmissions()
    } else {
      setError(data.error || 'Could not update submission.')
    }

    setReviewingId(null)
  }

  return (
    <div className="p-8">
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-guide)]">Teacher / guide portal</p>
          <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Assignments</h1>
          <p className="mt-2 max-w-2xl text-[var(--slate)]">Publish practice work, homework, and due dates for students.</p>
        </div>
        <Button onClick={() => setShowModal(true)} disabled={!hasLinkedSchool}>
          <Plus className="mr-2 h-4 w-4" />New assignment
        </Button>
      </div>

      {!hasLinkedSchool && (
        <Card className="mb-6 border-amber-200 bg-amber-50">
          <CardContent className="p-5">
            <h2 className="font-bold text-[var(--navy)]">School not linked</h2>
            <p className="mt-1 text-sm leading-6 text-[var(--slate)]">
              Ask the school operator to open Staff, add this guide&apos;s exact login email, then send the invite link.
              If the guide account already exists, adding the same email links it to the school automatically.
            </p>
          </CardContent>
        </Card>
      )}

      {assignments.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center">
            <ClipboardList className="mx-auto h-10 w-10 text-[var(--slate-light)]" />
            <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">No assignments yet</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--slate)]">Create the first assignment so students can see their homework in the student portal.</p>
            <Button className="mt-5" onClick={() => setShowModal(true)} disabled={!hasLinkedSchool}>
              <Plus className="mr-2 h-4 w-4" />Create assignment
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {assignments.map((assignment) => (
            <Card key={assignment.id}>
              <CardContent className="p-5">
                {(() => {
                  const assignmentSubmissions = submissions.filter((submission) => submission.assignment_id === assignment.id)
                  return (
                    <>
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={assignment.status === 'published' ? 'success' : 'secondary'}>{assignment.status}</Badge>
                      <Badge variant="outline">{assignment.subject}</Badge>
                      <Badge variant="secondary">{assignmentSubmissions.length} submitted</Badge>
                    </div>
                    <h2 className="mt-3 text-lg font-bold text-[var(--navy)]">{assignment.title}</h2>
                  </div>
                  <button onClick={() => handleDelete(assignment.id)} className="rounded-md p-1.5 text-[var(--slate-light)] transition-colors hover:text-red-500">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <p className="mt-3 text-sm leading-6 text-[var(--slate)]">{assignment.instructions}</p>

                <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-[var(--slate-light)]">
                  {assignment.due_date && <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-soft)] px-2.5 py-1"><CalendarDays className="h-3.5 w-3.5" />Due {new Date(assignment.due_date).toLocaleDateString()}</span>}
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-soft)] px-2.5 py-1"><BookOpen className="h-3.5 w-3.5" />{assignment.grade_levels?.length ? assignment.grade_levels.join(', ') : 'All grades'}</span>
                </div>

                <div className="mt-5 border-t border-[var(--line)] pt-5">
                  <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--navy)]">
                    <MessageSquareText className="h-4 w-4" />
                    Student submissions
                  </div>
                  {assignmentSubmissions.length === 0 ? (
                    <p className="rounded-[10px] bg-[var(--bg-soft)] p-4 text-sm text-[var(--slate)]">No students have submitted this assignment yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {assignmentSubmissions.map((submission) => (
                        <div key={submission.id} className="rounded-[10px] border border-[var(--line)] bg-white p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="font-semibold text-[var(--navy)]">
                                {submission.students ? `${submission.students.first_name} ${submission.students.last_name}` : 'Student'}
                              </p>
                              <p className="text-xs font-medium text-[var(--slate-light)]">
                                {submission.students?.grade_level || 'Grade not set'} · Submitted {new Date(submission.submitted_at).toLocaleDateString()}
                              </p>
                            </div>
                            <Badge variant={submission.status === 'reviewed' ? 'success' : submission.status === 'returned' ? 'destructive' : 'secondary'}>
                              {submission.status}
                            </Badge>
                          </div>
                          <p className="mt-3 rounded-[10px] bg-[var(--bg-soft)] p-3 text-sm leading-6 text-[var(--slate)]">{submission.response}</p>
                          <div className="mt-3 space-y-3">
                            <Textarea
                              value={feedbackDrafts[submission.id] ?? submission.feedback ?? ''}
                              onChange={(e) => setFeedbackDrafts((current) => ({ ...current, [submission.id]: e.target.value }))}
                              placeholder="Add feedback for the student..."
                              className="h-20"
                            />
                            <div className="grid gap-3 rounded-[10px] border border-[var(--line)] bg-[var(--bg-soft)] p-3 md:grid-cols-[1fr_1fr_1fr]">
                              <div>
                                <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.8px] text-[var(--slate-light)]">Score</label>
                                <Input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={gradeDrafts[submission.id]?.score ?? ''}
                                  onChange={(e) => setGradeDrafts((current) => ({
                                    ...current,
                                    [submission.id]: { score: e.target.value, maxScore: current[submission.id]?.maxScore || '100', letterGrade: current[submission.id]?.letterGrade || '' },
                                  }))}
                                  placeholder="92"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.8px] text-[var(--slate-light)]">Max score</label>
                                <Input
                                  type="number"
                                  min="1"
                                  step="0.01"
                                  value={gradeDrafts[submission.id]?.maxScore ?? '100'}
                                  onChange={(e) => setGradeDrafts((current) => ({
                                    ...current,
                                    [submission.id]: { score: current[submission.id]?.score || '', maxScore: e.target.value, letterGrade: current[submission.id]?.letterGrade || '' },
                                  }))}
                                  placeholder="100"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.8px] text-[var(--slate-light)]">Letter</label>
                                <Input
                                  value={gradeDrafts[submission.id]?.letterGrade ?? ''}
                                  onChange={(e) => setGradeDrafts((current) => ({
                                    ...current,
                                    [submission.id]: { score: current[submission.id]?.score || '', maxScore: current[submission.id]?.maxScore || '100', letterGrade: e.target.value },
                                  }))}
                                  placeholder="A"
                                />
                              </div>
                            </div>
                            {submission.grade && (
                              <p className="text-xs font-semibold text-[var(--emerald-dark)]">
                                Posted to progress: {submission.grade.letter_grade || (submission.grade.score !== null ? `${submission.grade.score}/${submission.grade.max_score || 100}` : 'Posted')}
                              </p>
                            )}
                            <div className="flex flex-wrap gap-2">
                              <Button size="sm" onClick={() => handleReview(submission, 'reviewed', true)} disabled={reviewingId === submission.id}>
                                Post grade & review
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => handleReview(submission, 'returned')} disabled={reviewingId === submission.id}>
                                Return with feedback
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                    </>
                  )
                })()}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>New assignment</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Title *</label>
              <Input value={form.title} onChange={(e) => setForm((current) => ({ ...current, title: e.target.value }))} placeholder="e.g. Fraction practice worksheet" required />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Subject *</label>
                <Select value={form.subject} onValueChange={(value) => setForm((current) => ({ ...current, subject: value }))}>
                  <SelectTrigger><SelectValue placeholder="Select subject" /></SelectTrigger>
                  <SelectContent>{SUBJECTS.map((subject) => <SelectItem key={subject} value={subject}>{subject}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Due date</label>
                <Input type="date" value={form.due_date} onChange={(e) => setForm((current) => ({ ...current, due_date: e.target.value }))} />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Instructions *</label>
              <Textarea value={form.instructions} onChange={(e) => setForm((current) => ({ ...current, instructions: e.target.value }))} className="h-28" placeholder="What should students complete?" required />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Grades <span className="font-normal text-gray-400">(leave blank for all)</span></label>
              <div className="flex flex-wrap gap-2">
                {GRADES.map((grade) => (
                  <button key={grade} type="button" onClick={() => toggleGrade(grade)}
                    className={`rounded-full border px-3 py-1 text-sm font-medium transition-colors ${form.grade_levels.includes(grade) ? 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'border-[var(--line)] bg-white text-[var(--slate)] hover:border-[var(--emerald)]'}`}>
                    {grade}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
              <Select value={form.status} onValueChange={(value) => setForm((current) => ({ ...current, status: value as FormState['status'] }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="published">Publish to students</SelectItem>
                  <SelectItem value="draft">Save as draft</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {error && <div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>}

            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setShowModal(false)}>Cancel</Button>
              <Button type="submit" className="flex-1" disabled={saving}>{saving ? 'Saving...' : 'Save assignment'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
