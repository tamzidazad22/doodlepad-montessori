import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BookOpen, CheckCircle2, ClipboardList, Library, Sparkles } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'

export default async function GuideHomePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'teacher_guide') {
    redirect(getRoleHomePath(role))
  }

  const schoolId = await getSchoolIdForTeachingUser(user, role)
  const admin = createAdminClient()

  const [
    { count: lessonCount },
    { count: courseCount },
    { count: assignmentCount },
    { count: quizCount },
    { count: pendingSubmissionCount },
    { count: pendingQuizAttemptCount },
  ] = schoolId
    ? await Promise.all([
        admin.from('lesson_plans').select('*', { count: 'exact', head: true }).eq('school_id', schoolId),
        admin.from('courses').select('*', { count: 'exact', head: true }).eq('school_id', schoolId).eq('status', 'active'),
        admin.from('assignments').select('*', { count: 'exact', head: true }).eq('school_id', schoolId).eq('status', 'published'),
        admin.from('quizzes').select('*', { count: 'exact', head: true }).eq('school_id', schoolId).eq('status', 'published'),
        admin.from('assignment_submissions').select('*', { count: 'exact', head: true }).eq('school_id', schoolId).eq('status', 'submitted'),
        admin.from('quiz_attempts').select('*', { count: 'exact', head: true }).eq('school_id', schoolId).eq('status', 'submitted'),
      ])
    : [
        { count: 0 },
        { count: 0 },
        { count: 0 },
        { count: 0 },
        { count: 0 },
        { count: 0 },
      ]

  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-sm font-bold uppercase tracking-[0.12em] text-[var(--role-guide)]">Teacher / guide portal</p>
        <h1 className="mt-2 text-3xl font-black text-[var(--navy)]">Teaching workspace</h1>
        <p className="mt-2 max-w-2xl text-[var(--slate)]">
          Plan instruction, publish student work, and review submitted assignments and quizzes.
        </p>
      </div>

      {!schoolId ? (
        <Card>
          <CardContent className="p-8 text-center">
            <Sparkles className="mx-auto h-10 w-10 text-[var(--slate-light)]" />
            <h2 className="mt-4 text-lg font-black text-[var(--navy)]">Guide account not connected yet</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--slate)]">
              Ask the operator to invite this email as a teacher/guide. Once connected, lesson plans, courses, assignments, and quizzes will appear here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="mb-6 grid gap-4 lg:grid-cols-2">
            <Link href="/assignments">
              <Card className="h-full transition-shadow hover:shadow-[var(--shadow-hover)]">
                <CardContent className="flex items-center justify-between gap-4 p-5">
                  <div>
                    <p className="text-sm font-semibold text-[var(--slate)]">Assignment submissions to review</p>
                    <p className="mt-2 text-3xl font-black text-[var(--navy)]">{pendingSubmissionCount ?? 0}</p>
                  </div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                    <ClipboardList className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>
            </Link>

            <Link href="/quizzes">
              <Card className="h-full transition-shadow hover:shadow-[var(--shadow-hover)]">
                <CardContent className="flex items-center justify-between gap-4 p-5">
                  <div>
                    <p className="text-sm font-semibold text-[var(--slate)]">Quiz attempts to review</p>
                    <p className="mt-2 text-3xl font-black text-[var(--navy)]">{pendingQuizAttemptCount ?? 0}</p>
                  </div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              { title: 'Lesson plans', description: 'Create subjects, objectives, and instructional plans.', icon: BookOpen, href: '/lesson-planning', value: lessonCount ?? 0 },
              { title: 'Courses', description: 'Organize grade-level learning paths.', icon: Library, href: '/courses', value: courseCount ?? 0 },
              { title: 'Homework', description: 'Publish assignments and review student work.', icon: ClipboardList, href: '/assignments', value: assignmentCount ?? 0 },
              { title: 'Exams & quizzes', description: 'Post assessments and grade attempts.', icon: CheckCircle2, href: '/quizzes', value: quizCount ?? 0 },
            ].map((item) => {
              const Icon = item.icon
              return (
                <Link key={item.title} href={item.href}>
                  <Card className="h-full transition-shadow hover:shadow-[var(--shadow-hover)]">
                    <CardContent className="p-5">
                      <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--emerald-tint)] text-[var(--emerald-dark)]">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <h2 className="font-bold text-[var(--navy)]">{item.title}</h2>
                        <span className="text-xl font-black text-[var(--navy)]">{item.value}</span>
                      </div>
                      <p className="mt-2 text-sm leading-6 text-[var(--slate)]">{item.description}</p>
                    </CardContent>
                  </Card>
                </Link>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
