'use client'

import { useState } from 'react'
import { CalendarDays, CheckCircle2, FileCheck2, Send, TrendingUp } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import type { Quiz, QuizAttempt } from '@/lib/learning'
import type { StudentGrade, StudentLesson, StudentProfile } from '@/lib/student-portal'

export default function StudentExamsClient({
  student,
  lessons,
  grades,
  quizzes,
  initialAttempts,
}: {
  student: StudentProfile | null
  lessons: StudentLesson[]
  grades: StudentGrade[]
  quizzes: Quiz[]
  initialAttempts: QuizAttempt[]
}) {
  const [attempts, setAttempts] = useState(initialAttempts)
  const [answers, setAnswers] = useState<Record<string, Record<string, string>>>({})
  const [savingId, setSavingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const assessments = lessons.filter((lesson) => lesson.assessment?.trim())

  const attemptFor = (quizId: string) => attempts.find((attempt) => attempt.quiz_id === quizId)
  const questionsFor = (quiz: Quiz) => quiz.questions?.length ? quiz.questions : [quiz.instructions || quiz.description || 'Write your response.']

  const submitAttempt = async (quiz: Quiz) => {
    const quizAnswers = answers[quiz.id] || {}
    const hasAnswer = Object.values(quizAnswers).some((answer) => answer.trim())
    if (!hasAnswer) {
      setError('Write at least one answer before submitting.')
      return
    }

    setSavingId(quiz.id)
    setError('')
    const res = await fetch('/api/quiz-attempts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quizId: quiz.id, answers: quizAnswers }),
    })
    const data = await res.json()

    if (!res.ok) {
      setError(data.error || 'Could not submit quiz.')
      setSavingId(null)
      return
    }

    setAttempts((current) => [data.attempt, ...current.filter((attempt) => attempt.quiz_id !== quiz.id)])
    setAnswers((current) => ({ ...current, [quiz.id]: {} }))
    setSavingId(null)
  }

  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-student)]">Student portal</p>
        <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Exams</h1>
        <p className="mt-2 max-w-2xl text-[var(--slate)]">
          {student ? 'Take quizzes, review assessment notes, and see posted grades.' : 'Exam information appears here once your student record is connected.'}
        </p>
      </div>

      {!student ? (
        <Card>
          <CardContent className="p-8 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-[var(--slate-light)]" />
            <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">Student record not connected yet</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--slate)]">Ask the school operator to connect this login email to your student record.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {error && <div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>}
          <Card>
            <CardContent className="p-5">
              <div className="mb-4 flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-[var(--role-student)]" />
                <h2 className="font-bold text-[var(--navy)]">Upcoming exams & quizzes</h2>
              </div>
              {quizzes.length === 0 ? (
                <p className="rounded-[10px] bg-[var(--bg-soft)] p-4 text-sm text-[var(--slate)]">No exams or quizzes posted yet.</p>
              ) : (
                <div className="grid gap-3 lg:grid-cols-2">
                  {quizzes.map((quiz) => {
                    const attempt = attemptFor(quiz.id)
                    const canSubmit = !attempt || attempt.status === 'returned'
                    return (
                      <div key={quiz.id} className="rounded-[10px] border border-[var(--line)] bg-white p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="secondary">{quiz.kind}</Badge>
                          {attempt && <Badge variant={attempt.status === 'reviewed' ? 'success' : attempt.status === 'returned' ? 'destructive' : 'secondary'}>{attempt.status}</Badge>}
                          {quiz.courses && <Badge variant="outline">{quiz.courses.title}</Badge>}
                          {quiz.due_date && <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--slate-light)]"><CalendarDays className="h-3.5 w-3.5" />Due {new Date(quiz.due_date).toLocaleDateString()}</span>}
                        </div>
                        <h3 className="mt-2 font-bold text-[var(--navy)]">{quiz.title}</h3>
                        {quiz.description && <p className="mt-2 text-sm leading-6 text-[var(--slate)]">{quiz.description}</p>}
                        {attempt ? (
                          <div className="mt-4 rounded-[10px] bg-[var(--bg-soft)] p-3">
                            {attempt.score !== null && <p className="font-bold text-[var(--navy)]">Score: {attempt.score}/{attempt.max_score || quiz.max_score || 100}</p>}
                            {attempt.feedback && <p className="mt-2 text-sm leading-6 text-[var(--slate)]">{attempt.feedback}</p>}
                          </div>
                        ) : null}
                        {canSubmit && (
                          <div className="mt-4 space-y-3">
                            {questionsFor(quiz).map((question, index) => (
                              <div key={`${quiz.id}-${index}`}>
                                <label className="mb-1 block text-sm font-semibold text-[var(--navy)]">{index + 1}. {question}</label>
                                <Textarea
                                  value={answers[quiz.id]?.[String(index)] || ''}
                                  onChange={(e) => setAnswers((current) => ({
                                    ...current,
                                    [quiz.id]: { ...(current[quiz.id] || {}), [String(index)]: e.target.value },
                                  }))}
                                  className="h-24"
                                  placeholder="Write your answer..."
                                />
                              </div>
                            ))}
                            <Button onClick={() => submitAttempt(quiz)} disabled={savingId === quiz.id}>
                              <Send className="mr-2 h-4 w-4" />{savingId === quiz.id ? 'Submitting...' : attempt?.status === 'returned' ? 'Resubmit' : 'Submit quiz'}
                            </Button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
            <Card>
              <CardContent className="p-5">
                <div className="mb-4 flex items-center gap-2">
                  <FileCheck2 className="h-5 w-5 text-[var(--role-student)]" />
                  <h2 className="font-bold text-[var(--navy)]">Assessment notes</h2>
                </div>
                {assessments.length === 0 ? (
                  <p className="rounded-[10px] bg-[var(--bg-soft)] p-4 text-sm text-[var(--slate)]">No assessment notes posted yet.</p>
                ) : (
                  <div className="space-y-3">
                    {assessments.map((lesson) => (
                      <div key={lesson.id} className="rounded-[10px] border border-[var(--line)] bg-white p-4">
                        <Badge variant="secondary">{lesson.subject}</Badge>
                        <h3 className="mt-2 font-bold text-[var(--navy)]">{lesson.title}</h3>
                        <p className="mt-2 text-sm leading-6 text-[var(--slate)]">{lesson.assessment}</p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="mb-4 flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-[var(--role-student)]" />
                  <h2 className="font-bold text-[var(--navy)]">Posted grades</h2>
                </div>
                {grades.length === 0 ? (
                  <p className="rounded-[10px] bg-[var(--bg-soft)] p-4 text-sm text-[var(--slate)]">No grades posted yet.</p>
                ) : (
                  <div className="space-y-3">
                    {grades.map((grade) => (
                      <div key={grade.id} className="flex items-center justify-between gap-4 rounded-[10px] border border-[var(--line)] bg-white p-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-bold text-[var(--navy)]">{grade.subject}</h3>
                            {grade.assignment_submission_id && <Badge variant="secondary">Assignment</Badge>}
                            {grade.quiz_attempt_id && <Badge variant="secondary">Quiz</Badge>}
                          </div>
                          <p className="mt-1 text-xs font-medium text-[var(--slate-light)]">{grade.graded_at ? new Date(grade.graded_at).toLocaleDateString() : 'Posted'}</p>
                          {grade.notes && <p className="mt-2 text-sm text-[var(--slate)]">{grade.notes}</p>}
                        </div>
                        <p className="text-xl font-black text-[var(--navy)]">
                          {grade.letter_grade || (grade.score !== null ? `${grade.score}/${grade.max_score || 100}` : 'Posted')}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}
