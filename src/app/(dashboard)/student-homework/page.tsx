import { redirect } from 'next/navigation'
import { CalendarDays, ClipboardList, BookOpen } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentPortalData } from '@/lib/student-portal'

export default async function StudentHomeworkPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'student') {
    redirect(getRoleHomePath(role))
  }

  const { student, lessons, assignments } = await getStudentPortalData(user?.email)
  const homeworkLessons = lessons.filter((lesson) => lesson.homework?.trim())
  const hasHomework = assignments.length > 0 || homeworkLessons.length > 0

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
          {assignments.map((assignment) => (
            <Card key={assignment.id}>
              <CardContent className="p-5">
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-soft)] text-[var(--role-student)]">
                    <ClipboardList className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">{assignment.subject}</Badge>
                      {assignment.due_date && <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--slate-light)]"><CalendarDays className="h-3.5 w-3.5" />Due {new Date(assignment.due_date).toLocaleDateString()}</span>}
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-[var(--navy)]">{assignment.title}</h2>
                    <p className="mt-3 rounded-[10px] border border-[var(--line)] bg-white p-4 text-sm leading-6 text-[var(--slate)]">{assignment.instructions}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}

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
