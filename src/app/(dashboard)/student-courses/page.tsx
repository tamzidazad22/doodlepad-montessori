import { redirect } from 'next/navigation'
import { BookOpen, Library } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentCoursesData, groupLessonsBySubject } from '@/lib/student-portal'

export default async function StudentCoursesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'student') {
    redirect(getRoleHomePath(role))
  }

  const { student, lessons, courses } = await getStudentCoursesData(user?.email)
  const groupedLessons = groupLessonsBySubject(lessons)
  const subjects = Object.keys(groupedLessons)
  const hasCourses = courses.length > 0

  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-student)]">Student portal</p>
        <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Courses</h1>
        <p className="mt-2 max-w-2xl text-[var(--slate)]">
          {student ? 'Your subjects, lessons, and course materials in one place.' : 'Courses appear here once your student record is connected.'}
        </p>
      </div>

      {!student || (!hasCourses && subjects.length === 0) ? (
        <Card>
          <CardContent className="p-8 text-center">
            <Library className="mx-auto h-10 w-10 text-[var(--slate-light)]" />
            <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">{student ? 'No courses posted yet' : 'Student record not connected yet'}</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--slate)]">
              {student ? 'Courses are created automatically from lesson plans posted for your grade.' : 'Ask the school operator to connect this login email to your student record.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {hasCourses ? courses.map((course) => (
            <Card key={course.id}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-soft)] text-[var(--role-student)]">
                      <BookOpen className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-[var(--navy)]">{course.title}</h2>
                      <p className="text-sm text-[var(--slate)]">{course.subject}</p>
                    </div>
                  </div>
                  <Badge variant="secondary">Course</Badge>
                </div>
                {course.description && <p className="mt-4 text-sm leading-6 text-[var(--slate)]">{course.description}</p>}
                <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold text-[var(--slate-light)]">
                  {course.instructor && <span className="rounded-full bg-[var(--bg-soft)] px-2.5 py-1">Guide: {course.instructor}</span>}
                  <span className="rounded-full bg-[var(--bg-soft)] px-2.5 py-1">{course.grade_levels?.length ? course.grade_levels.join(', ') : 'All grades'}</span>
                </div>
              </CardContent>
            </Card>
          )) : subjects.map((subject) => {
            const subjectLessons = groupedLessons[subject]

            return (
              <Card key={subject}>
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-soft)] text-[var(--role-student)]">
                        <BookOpen className="h-5 w-5" />
                      </div>
                      <div>
                        <h2 className="text-lg font-bold text-[var(--navy)]">{subject}</h2>
                        <p className="text-sm text-[var(--slate)]">{subjectLessons.length} lesson{subjectLessons.length === 1 ? '' : 's'}</p>
                      </div>
                    </div>
                    <Badge variant="secondary">Course</Badge>
                  </div>

                  <div className="mt-5 space-y-3">
                    {subjectLessons.map((lesson) => (
                      <div key={lesson.id} className="rounded-[10px] border border-[var(--line)] bg-white p-4">
                        <h3 className="font-bold text-[var(--navy)]">{lesson.title}</h3>
                        <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold text-[var(--slate-light)]">
                          <span>{lesson.duration_minutes || 45} min</span>
                          {lesson.homework && <span>Homework</span>}
                          {lesson.assessment && <span>Assessment</span>}
                        </div>
                        {lesson.introduction && <p className="mt-3 text-sm leading-6 text-[var(--slate)]">{lesson.introduction}</p>}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
