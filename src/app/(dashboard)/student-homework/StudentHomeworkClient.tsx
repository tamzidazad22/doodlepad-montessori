'use client'

import { useState } from 'react'
import { CalendarDays, ClipboardList, BookOpen, Send } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import type { Assignment, AssignmentSubmission } from '@/lib/assignments'
import type { StudentLesson, StudentProfile } from '@/lib/student-portal'

export default function StudentHomeworkClient({
  student,
  lessons,
  initialAssignments,
  initialSubmissions,
}: {
  student: StudentProfile | null
  lessons: StudentLesson[]
  initialAssignments: Assignment[]
  initialSubmissions: AssignmentSubmission[]
}) {
  const [assignments] = useState(initialAssignments)
  const [submissions, setSubmissions] = useState(initialSubmissions)
  const [responses, setResponses] = useState<Record<string, string>>({})
  const [savingId, setSavingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const homeworkLessons = lessons.filter((lesson) => lesson.homework?.trim())
  const hasHomework = assignments.length > 0 || homeworkLessons.length > 0

  const submissionFor = (assignmentId: string) => submissions.find((submission) => submission.assignment_id === assignmentId)

  const submitAssignment = async (assignmentId: string) => {
    const response = responses[assignmentId]?.trim()
    if (!response) {
      setError('Write a response before submitting.')
      return
    }

    setSavingId(assignmentId)
    setError('')
    const res = await fetch('/api/assignment-submissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assignmentId, response }),
    })
    const data = await res.json()

    if (!res.ok) {
      setError(data.error || 'Could not submit homework.')
      setSavingId(null)
      return
    }

    setSubmissions((current) => [data.submission, ...current.filter((item) => item.assignment_id !== assignmentId)])
    setResponses((current) => ({ ...current, [assignmentId]: '' }))
    setSavingId(null)
  }

  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-student)]">Student portal</p>
        <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Homework</h1>
        <p className="mt-2 max-w-2xl text-[var(--slate)]">
          {student ? 'Practice work and assignments from your posted lessons.' : 'Homework appears here once your student record is connected.'}
        </p>
      </div>

      {!student || !hasHomework ? (
        <Card>
          <CardContent className="p-8 text-center">
            <ClipboardList className="mx-auto h-10 w-10 text-[var(--slate-light)]" />
            <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">{student ? 'No homework posted yet' : 'Student record not connected yet'}</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--slate)]">
              {student ? 'Homework will appear here when your guide adds assignments to lesson plans.' : 'Ask the school operator to connect this login email to your student record.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {error && <div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>}
          {assignments.map((assignment) => {
            const submission = submissionFor(assignment.id)
            return (
              <Card key={assignment.id}>
                <CardContent className="p-5">
                  <div className="flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-soft)] text-[var(--role-student)]">
                      <ClipboardList className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">{assignment.subject}</Badge>
                        {submission && <Badge variant={submission.status === 'reviewed' ? 'success' : 'secondary'}>{submission.status}</Badge>}
                        {assignment.due_date && <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--slate-light)]"><CalendarDays className="h-3.5 w-3.5" />Due {new Date(assignment.due_date).toLocaleDateString()}</span>}
                      </div>
                      <h2 className="mt-2 text-lg font-bold text-[var(--navy)]">{assignment.title}</h2>
                      <p className="mt-3 rounded-[10px] border border-[var(--line)] bg-white p-4 text-sm leading-6 text-[var(--slate)]">{assignment.instructions}</p>

                      {submission ? (
                        <div className="mt-4 rounded-[10px] border border-[var(--line)] bg-[var(--bg-soft)] p-4">
                          <p className="text-xs font-semibold uppercase tracking-[1px] text-[var(--slate-light)]">Your submission</p>
                          <p className="mt-2 text-sm leading-6 text-[var(--slate)]">{submission.response}</p>
                          {submission.feedback && (
                            <div className="mt-4 rounded-[10px] bg-white p-3">
                              <p className="text-xs font-semibold uppercase tracking-[1px] text-[var(--emerald-dark)]">Guide feedback</p>
                              <p className="mt-1 text-sm leading-6 text-[var(--slate)]">{submission.feedback}</p>
                            </div>
                          )}
                          {submission.status === 'returned' && (
                            <div className="mt-4 space-y-3">
                              <Textarea value={responses[assignment.id] || ''} onChange={(e) => setResponses((current) => ({ ...current, [assignment.id]: e.target.value }))} placeholder="Revise your response..." className="h-24" />
                              <Button onClick={() => submitAssignment(assignment.id)} disabled={savingId === assignment.id}>
                                <Send className="mr-2 h-4 w-4" />{savingId === assignment.id ? 'Submitting...' : 'Resubmit work'}
                              </Button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="mt-4 space-y-3">
                          <Textarea value={responses[assignment.id] || ''} onChange={(e) => setResponses((current) => ({ ...current, [assignment.id]: e.target.value }))} placeholder="Write your answer or notes here..." className="h-28" />
                          <Button onClick={() => submitAssignment(assignment.id)} disabled={savingId === assignment.id}>
                            <Send className="mr-2 h-4 w-4" />{savingId === assignment.id ? 'Submitting...' : 'Submit work'}
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}

          {assignments.length === 0 && homeworkLessons.map((lesson) => (
            <Card key={lesson.id}>
              <CardContent className="p-5">
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-soft)] text-[var(--role-student)]">
                    <BookOpen className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">{lesson.subject}</Badge>
                      <span className="text-xs font-semibold text-[var(--slate-light)]">{new Date(lesson.created_at).toLocaleDateString()}</span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-[var(--navy)]">{lesson.title}</h2>
                    <p className="mt-3 rounded-[10px] border border-[var(--line)] bg-white p-4 text-sm leading-6 text-[var(--slate)]">{lesson.homework}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
