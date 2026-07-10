import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BookOpen, CheckCircle2, ClipboardList, Library } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentHomeData } from '@/lib/student-portal'

export default async function StudentLearningPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'student') {
    redirect(getRoleHomePath(role))
  }

  const { student, lessons, assignments, submissions, courses, quizzes, quizAttempts } = await getStudentHomeData(user?.email)

  const pendingAssignments = assignments.filter((assignment) => !submissions.some((submission) => submission.assignment_id === assignment.id))
  const openQuizzes = quizzes.filter((quiz) => !quizAttempts.some((attempt) => attempt.quiz_id === quiz.id && attempt.status !== 'returned'))

  const learningAreas = [
    {
      title: 'Study',
      description: 'Lesson notes, materials, and goals from your teacher.',
      href: '/student-study',
      icon: BookOpen,
      count: lessons.length,
    },
    {
      title: 'Homework',
      description: 'Assignments to complete and feedback from your teacher.',
      href: '/student-homework',
      icon: ClipboardList,
      count: pendingAssignments.length,
    },
    {
      title: 'Quizzes & exams',
      description: 'Assessments to complete and scores to review.',
      href: '/student-exams',
      icon: CheckCircle2,
      count: openQuizzes.length,
    },
    {
      title: 'Courses',
      description: 'Your subjects and learning paths.',
      href: '/student-courses',
      icon: Library,
      count: courses.length,
    },
  ]

  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-student)]">Student portal</p>
        <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Learning</h1>
        <p className="mt-2 max-w-2xl text-[var(--slate)]">
          {student
            ? 'Everything you need for classwork, homework, courses, quizzes, and exams.'
            : 'Your learning workspace appears once your school connects this login to your student record.'}
        </p>
      </div>

      {!student ? (
        <Card>
          <CardContent className="p-8 text-center">
            <BookOpen className="mx-auto h-10 w-10 text-[var(--slate-light)]" />
            <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">Student record not connected yet</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--slate)]">
              Ask the school operator to connect this login email to your student profile.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {learningAreas.map((area) => {
            const Icon = area.icon
            return (
              <Link key={area.href} href={area.href}>
                <Card className="h-full transition-shadow hover:shadow-[var(--shadow-hover)]">
                  <CardContent className="p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-4">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-soft)] text-[var(--role-student)]">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <h2 className="text-lg font-bold text-[var(--navy)]">{area.title}</h2>
                          <p className="mt-1 text-sm leading-6 text-[var(--slate)]">{area.description}</p>
                        </div>
                      </div>
                      <Badge variant="secondary">{area.count}</Badge>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
