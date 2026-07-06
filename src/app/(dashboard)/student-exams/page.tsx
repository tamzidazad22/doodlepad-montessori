import { redirect } from 'next/navigation'
import { CalendarDays, CheckCircle2, FileCheck2, TrendingUp } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentPortalData } from '@/lib/student-portal'

export default async function StudentExamsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'student') {
    redirect(getRoleHomePath(role))
  }

  const { student, lessons, grades, quizzes } = await getStudentPortalData(user?.email)
  const assessments = lessons.filter((lesson) => lesson.assessment?.trim())

  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-student)]">Student portal</p>
        <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Exams</h1>
        <p className="mt-2 max-w-2xl text-[var(--slate)]">
          {student ? 'Assessment notes and posted grades for your courses.' : 'Exam information appears here once your student record is connected.'}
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
                  {quizzes.map((quiz) => (
                    <div key={quiz.id} className="rounded-[10px] border border-[var(--line)] bg-white p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">{quiz.kind}</Badge>
                        {quiz.courses && <Badge variant="outline">{quiz.courses.title}</Badge>}
                        {quiz.due_date && <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--slate-light)]"><CalendarDays className="h-3.5 w-3.5" />Due {new Date(quiz.due_date).toLocaleDateString()}</span>}
                      </div>
                      <h3 className="mt-2 font-bold text-[var(--navy)]">{quiz.title}</h3>
                      {quiz.description && <p className="mt-2 text-sm leading-6 text-[var(--slate)]">{quiz.description}</p>}
                      {quiz.instructions && <p className="mt-3 rounded-[10px] bg-[var(--bg-soft)] p-3 text-sm leading-6 text-[var(--slate)]">{quiz.instructions}</p>}
                      <p className="mt-3 text-xs font-semibold text-[var(--slate-light)]">{quiz.max_score || 100} points</p>
                    </div>
                  ))}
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
