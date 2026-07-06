import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BookOpen, CalendarDays, CheckCircle2, ClipboardList, GraduationCap, Library } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { formatStudentTime, getStudentPortalData } from '@/lib/student-portal'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export default async function StudentHomePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'student') {
    redirect(getRoleHomePath(role))
  }

  const { student, schedules, lessons, assignments, submissions, courses, quizzes, quizAttempts } = await getStudentPortalData(user?.email)
  const today = new Date().getDay()
  const todayClasses = schedules.filter((item) => item.day_of_week === today)
  const pendingAssignments = assignments.filter((assignment) => !submissions.some((submission) => submission.assignment_id === assignment.id))
  const openQuizzes = quizzes.filter((quiz) => !quizAttempts.some((attempt) => attempt.quiz_id === quiz.id && attempt.status !== 'returned'))

  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-sm font-bold uppercase tracking-[0.12em] text-[var(--role-student)]">Student portal</p>
        <h1 className="mt-2 text-3xl font-black text-[var(--navy)]">
          {student ? `Hi ${student.first_name}, here's today` : 'Your learning dashboard'}
        </h1>
        <p className="mt-2 max-w-2xl text-[var(--slate)]">
          {student
            ? 'Start with your routine, then move through study work, homework, exams, and courses.'
            : 'Your school work appears here after your login email is connected to a student record.'}
        </p>
      </div>

      {!student ? (
        <Card>
          <CardContent className="p-8 text-center">
            <GraduationCap className="mx-auto h-10 w-10 text-[var(--slate-light)]" />
            <h2 className="mt-4 text-lg font-black text-[var(--navy)]">Student record not connected yet</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--slate)]">
              Ask the school operator to add this email to your student profile. Once connected, your routine, study materials, homework, quizzes, and courses will appear here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-4">
            {[
              { label: 'Classes today', value: todayClasses.length, icon: CalendarDays, href: '/student-routine' },
              { label: 'Homework due', value: pendingAssignments.length, icon: ClipboardList, href: '/student-homework' },
              { label: 'Open exams', value: openQuizzes.length, icon: CheckCircle2, href: '/student-exams' },
              { label: 'Courses', value: courses.length, icon: Library, href: '/student-courses' },
            ].map((item) => {
              const Icon = item.icon
              return (
                <Link key={item.label} href={item.href}>
                  <Card className="h-full transition-shadow hover:shadow-[var(--shadow-hover)]">
                    <CardContent className="p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-sm font-semibold text-[var(--slate)]">{item.label}</p>
                          <p className="mt-2 text-3xl font-black text-[var(--navy)]">{item.value}</p>
                        </div>
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--emerald-tint)] text-[var(--emerald-dark)]">
                          <Icon className="h-5 w-5" />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              )
            })}
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_0.9fr]">
            <Card>
              <CardContent className="p-0">
                <div className="border-b border-[var(--line)] px-5 py-4">
                  <h2 className="text-lg font-black text-[var(--navy)]">Today&apos;s routine</h2>
                  <p className="mt-1 text-sm text-[var(--slate)]">{DAYS[today]}</p>
                </div>
                {todayClasses.length === 0 ? (
                  <div className="px-5 py-10 text-center">
                    <CalendarDays className="mx-auto h-10 w-10 text-gray-300" />
                    <p className="mt-3 font-semibold text-[var(--slate)]">No classes scheduled today</p>
                    <Link href="/student-routine" className="mt-2 inline-block text-sm font-semibold text-[var(--emerald-dark)] hover:underline">View weekly routine</Link>
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--line)]">
                    {todayClasses.map((block) => (
                      <div key={block.id} className="px-5 py-4">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <h3 className="font-bold text-[var(--navy)]">{block.title}</h3>
                            {block.subject && <p className="mt-1 text-sm text-[var(--slate)]">{block.subject}</p>}
                          </div>
                          <Badge variant="secondary">{formatStudentTime(block.start_time)} - {formatStudentTime(block.end_time)}</Badge>
                        </div>
                        {(block.location || block.instructor) && (
                          <p className="mt-2 text-sm text-[var(--slate-light)]">
                            {[block.location, block.instructor].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card>
                <CardContent className="p-0">
                  <div className="border-b border-[var(--line)] px-5 py-4">
                    <h2 className="text-lg font-black text-[var(--navy)]">Next homework</h2>
                    <p className="mt-1 text-sm text-[var(--slate)]">Assignments that still need attention.</p>
                  </div>
                  {pendingAssignments.length === 0 ? (
                    <div className="px-5 py-8 text-center">
                      <ClipboardList className="mx-auto h-9 w-9 text-gray-300" />
                      <p className="mt-3 font-semibold text-[var(--slate)]">No pending homework</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--line)]">
                      {pendingAssignments.slice(0, 4).map((assignment) => (
                        <Link key={assignment.id} href="/student-homework" className="block px-5 py-4 hover:bg-[var(--bg-soft)]">
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <Badge variant="secondary">{assignment.subject}</Badge>
                              <h3 className="mt-2 font-bold text-[var(--navy)]">{assignment.title}</h3>
                            </div>
                            {assignment.due_date && <span className="text-xs font-bold text-amber-700">Due {new Date(assignment.due_date).toLocaleDateString()}</span>}
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-0">
                  <div className="border-b border-[var(--line)] px-5 py-4">
                    <h2 className="text-lg font-black text-[var(--navy)]">Study paths</h2>
                    <p className="mt-1 text-sm text-[var(--slate)]">Courses and recent lessons posted for your grade.</p>
                  </div>
                  <div className="grid grid-cols-2 gap-3 p-5">
                    <Link href="/student-study" className="rounded-xl border border-[var(--line)] p-4 transition hover:shadow-[var(--shadow-hover)]">
                      <BookOpen className="h-5 w-5 text-[var(--role-student)]" />
                      <p className="mt-3 text-2xl font-black text-[var(--navy)]">{lessons.length}</p>
                      <p className="text-sm font-semibold text-[var(--slate)]">Study materials</p>
                    </Link>
                    <Link href="/student-courses" className="rounded-xl border border-[var(--line)] p-4 transition hover:shadow-[var(--shadow-hover)]">
                      <Library className="h-5 w-5 text-[var(--role-student)]" />
                      <p className="mt-3 text-2xl font-black text-[var(--navy)]">{courses.length}</p>
                      <p className="text-sm font-semibold text-[var(--slate)]">Courses</p>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
