import { redirect } from 'next/navigation'
import { BookOpen, CheckCircle2, ClipboardList, PackageOpen } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentPortalData } from '@/lib/student-portal'

export default async function StudentStudyPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'student') {
    redirect(getRoleHomePath(role))
  }

  const { student, lessons } = await getStudentPortalData(user?.email)

  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-student)]">Student portal</p>
        <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Study</h1>
        <p className="mt-2 max-w-2xl text-[var(--slate)]">
          {student ? 'Review objectives, materials, and lesson notes posted by your guide.' : 'Study materials appear here once your student record is connected.'}
        </p>
      </div>

      {!student || lessons.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center">
            <BookOpen className="mx-auto h-10 w-10 text-[var(--slate-light)]" />
            <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">{student ? 'No study materials yet' : 'Student record not connected yet'}</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--slate)]">
              {student ? 'Study materials will appear here when your guide creates lesson plans for your grade.' : 'Ask the school operator to connect this login email to your student record.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {lessons.map((lesson) => (
            <Card key={lesson.id}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <Badge variant="secondary">{lesson.subject}</Badge>
                    <h2 className="mt-3 text-lg font-bold text-[var(--navy)]">{lesson.title}</h2>
                  </div>
                  <span className="text-xs font-semibold text-[var(--slate-light)]">{lesson.duration_minutes || 45} min</span>
                </div>

                {lesson.objectives && lesson.objectives.length > 0 && (
                  <div className="mt-5">
                    <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-[var(--navy)]"><CheckCircle2 className="h-4 w-4 text-[var(--role-student)]" />Goals</h3>
                    <ul className="space-y-2">
                      {lesson.objectives.map((objective, index) => (
                        <li key={index} className="rounded-[10px] bg-[var(--bg-soft)] px-3 py-2 text-sm leading-6 text-[var(--slate)]">{objective}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {lesson.materials && lesson.materials.length > 0 && (
                  <div className="mt-5">
                    <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-[var(--navy)]"><PackageOpen className="h-4 w-4 text-[var(--role-student)]" />Materials</h3>
                    <p className="text-sm leading-6 text-[var(--slate)]">{lesson.materials.join(', ')}</p>
                  </div>
                )}

                {lesson.main_activity && (
                  <div className="mt-5">
                    <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-[var(--navy)]"><ClipboardList className="h-4 w-4 text-[var(--role-student)]" />Study notes</h3>
                    <p className="text-sm leading-6 text-[var(--slate)]">{lesson.main_activity}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
