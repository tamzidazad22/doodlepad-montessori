import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BookOpen, CheckCircle2, ClipboardList, Library, Sparkles } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'

const TEACHING_AREAS = [
  {
    title: 'Lessons',
    description: 'Plan what happens in class. Use AI when you want a starting point.',
    href: '/lesson-planning',
    icon: Sparkles,
    statKey: 'lessonCount',
  },
  {
    title: 'Courses',
    description: 'Group lessons and activities by subject or learning path.',
    href: '/courses',
    icon: Library,
    statKey: 'courseCount',
  },
  {
    title: 'Homework',
    description: 'Create student tasks, collect submissions, and give feedback.',
    href: '/assignments',
    icon: ClipboardList,
    statKey: 'assignmentCount',
  },
  {
    title: 'Quizzes & exams',
    description: 'Publish assessments and review student attempts.',
    href: '/quizzes',
    icon: CheckCircle2,
    statKey: 'quizCount',
  },
] as const

export default async function TeachingPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'operator' && role !== 'teacher_guide') {
    redirect(getRoleHomePath(role))
  }

  const schoolId = await getSchoolIdForTeachingUser(user, role)
  const admin = createAdminClient()

  const [
    { count: lessonCount },
    { count: courseCount },
    { count: assignmentCount },
    { count: quizCount },
    { count: submissionCount },
    { count: quizAttemptCount },
  ] = schoolId
    ? await Promise.all([
        admin.from('lesson_plans').select('id', { count: 'estimated', head: true }).eq('school_id', schoolId),
        admin.from('courses').select('id', { count: 'estimated', head: true }).eq('school_id', schoolId).neq('status', 'archived'),
        admin.from('assignments').select('id', { count: 'estimated', head: true }).eq('school_id', schoolId).neq('status', 'archived'),
        admin.from('quizzes').select('id', { count: 'estimated', head: true }).eq('school_id', schoolId).neq('status', 'archived'),
        admin.from('assignment_submissions').select('id', { count: 'estimated', head: true }).eq('school_id', schoolId).eq('status', 'submitted'),
        admin.from('quiz_attempts').select('id', { count: 'estimated', head: true }).eq('school_id', schoolId).eq('status', 'submitted'),
      ])
    : [
        { count: 0 },
        { count: 0 },
        { count: 0 },
        { count: 0 },
        { count: 0 },
        { count: 0 },
      ]

  const stats = {
    lessonCount: lessonCount || 0,
    courseCount: courseCount || 0,
    assignmentCount: assignmentCount || 0,
    quizCount: quizCount || 0,
  }

  const reviewCount = (submissionCount || 0) + (quizAttemptCount || 0)

  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--emerald)]">Teacher workspace</p>
        <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Teaching</h1>
        <p className="mt-2 max-w-2xl text-[var(--slate)]">
          Lessons, courses, homework, quizzes, and exams live together here because they are all part of the same teaching flow.
        </p>
      </div>

      {!schoolId ? (
        <Card>
          <CardContent className="p-8 text-center">
            <BookOpen className="mx-auto h-10 w-10 text-[var(--slate-light)]" />
            <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">School not linked</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--slate)]">
              Connect this teacher account to a school before creating lessons, courses, homework, quizzes, or exams.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="mb-6 grid gap-4 md:grid-cols-3">
            <Card>
              <CardContent className="p-5">
                <p className="text-sm font-semibold text-[var(--slate)]">Ready to review</p>
                <p className="mt-2 text-3xl font-black text-[var(--navy)]">{reviewCount}</p>
                <p className="mt-1 text-sm text-[var(--slate-light)]">Submitted homework and quiz attempts.</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <p className="text-sm font-semibold text-[var(--slate)]">Active teaching content</p>
                <p className="mt-2 text-3xl font-black text-[var(--navy)]">{stats.lessonCount + stats.courseCount + stats.assignmentCount + stats.quizCount}</p>
                <p className="mt-1 text-sm text-[var(--slate-light)]">Lessons, courses, homework, and assessments.</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <p className="text-sm font-semibold text-[var(--slate)]">Suggested workflow</p>
                <p className="mt-2 text-lg font-black text-[var(--navy)]">Plan → Assign → Assess</p>
                <p className="mt-1 text-sm text-[var(--slate-light)]">A simpler mental model for teachers.</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {TEACHING_AREAS.map((area) => {
              const Icon = area.icon
              return (
                <Link key={area.href} href={area.href}>
                  <Card className="h-full transition-shadow hover:shadow-[var(--shadow-hover)]">
                    <CardContent className="p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-start gap-4">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-soft)] text-[var(--emerald-dark)]">
                            <Icon className="h-5 w-5" />
                          </div>
                          <div>
                            <h2 className="text-lg font-bold text-[var(--navy)]">{area.title}</h2>
                            <p className="mt-1 text-sm leading-6 text-[var(--slate)]">{area.description}</p>
                          </div>
                        </div>
                        <Badge variant="secondary">{stats[area.statKey]}</Badge>
                      </div>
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
