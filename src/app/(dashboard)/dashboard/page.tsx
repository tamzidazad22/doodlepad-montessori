import { createClient } from '@/lib/supabase/server'
import { Users, BookOpen, Calendar, Bell, TrendingUp, CreditCard, ClipboardCheck, Library } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import Link from 'next/link'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { redirect } from 'next/navigation'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'operator') {
    redirect(getRoleHomePath(role))
  }

  const { data: school } = await supabase
    .from('schools')
    .select('*')
    .eq('operator_id', user!.id)
    .single()

  const schoolId = school?.id

  const [
    { count: studentCount },
    { count: lessonCount },
    { count: scheduleCount },
    { count: announcementCount },
    { count: courseCount },
    { count: openInvoiceCount },
    { count: pendingSubmissionCount },
    { count: pendingQuizAttemptCount },
    { data: recentStudents },
    { data: recentLessons },
    { data: todayAttendance },
  ] = await Promise.all([
    supabase.from('students').select('*', { count: 'exact', head: true }).eq('school_id', schoolId).eq('status', 'active'),
    supabase.from('lesson_plans').select('*', { count: 'exact', head: true }).eq('school_id', schoolId),
    supabase.from('schedules').select('*', { count: 'exact', head: true }).eq('school_id', schoolId),
    supabase.from('announcements').select('*', { count: 'exact', head: true }).eq('school_id', schoolId),
    supabase.from('courses').select('*', { count: 'exact', head: true }).eq('school_id', schoolId).eq('status', 'active'),
    supabase.from('invoices').select('*', { count: 'exact', head: true }).eq('school_id', schoolId).eq('status', 'sent'),
    supabase.from('assignment_submissions').select('*', { count: 'exact', head: true }).eq('school_id', schoolId).eq('status', 'submitted'),
    supabase.from('quiz_attempts').select('*', { count: 'exact', head: true }).eq('school_id', schoolId).eq('status', 'submitted'),
    supabase.from('students').select('first_name, last_name, grade_level, enrollment_date').eq('school_id', schoolId).eq('status', 'active').order('created_at', { ascending: false }).limit(5),
    supabase.from('lesson_plans').select('title, subject, created_at').eq('school_id', schoolId).order('created_at', { ascending: false }).limit(4),
    supabase.from('attendance').select('status').eq('school_id', schoolId).eq('date', new Date().toISOString().split('T')[0]),
  ])

  const presentToday = todayAttendance?.filter((a) => a.status === 'present').length ?? 0

  const stats = [
    { label: 'Active students', value: studentCount ?? 0, icon: Users, href: '/students' },
    { label: 'Courses', value: courseCount ?? 0, icon: Library, href: '/courses' },
    { label: 'Scheduled classes', value: scheduleCount ?? 0, icon: Calendar, href: '/scheduling' },
    { label: 'Open invoices', value: openInvoiceCount ?? 0, icon: CreditCard, href: '/parents' },
  ]

  const actionItems = [
    { label: 'Assignment submissions', value: pendingSubmissionCount ?? 0, href: '/assignments', icon: ClipboardCheck },
    { label: 'Quiz attempts', value: pendingQuizAttemptCount ?? 0, href: '/quizzes', icon: TrendingUp },
    { label: 'Lesson plans', value: lessonCount ?? 0, href: '/lesson-planning', icon: BookOpen },
    { label: 'Announcements', value: announcementCount ?? 0, href: '/parents', icon: Bell },
  ]

  return (
    <div className="p-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">
          Good morning{school?.name ? `, ${school.name}` : ''}
        </h1>
        <p className="mt-1 text-[var(--slate)]">Here&apos;s what&apos;s happening at your school today.</p>
      </div>

      <div className="mb-8 grid gap-3 lg:grid-cols-4">
        {actionItems.map((item) => {
          const Icon = item.icon
          return (
            <Link key={item.label} href={item.href}>
              <Card className="h-full transition-shadow hover:shadow-[var(--shadow-hover)]">
                <CardContent className="flex items-center justify-between gap-4 p-4">
                  <div>
                    <p className="text-sm font-semibold text-[var(--navy)]">{item.label}</p>
                    <p className="mt-1 text-xs text-[var(--slate)]">{Number(item.value) === 0 ? 'Nothing pending' : 'Needs attention'}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`text-2xl font-black ${Number(item.value) > 0 ? 'text-[var(--role-operator)]' : 'text-[var(--slate-light)]'}`}>{item.value}</span>
                    <div className="rounded-lg bg-[var(--bg-soft)] p-2.5"><Icon className="h-4 w-4 text-[var(--slate)]" /></div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          )
        })}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map((stat) => {
          const Icon = stat.icon
          return (
            <Link key={stat.label} href={stat.href}>
              <Card className="cursor-pointer transition-shadow hover:shadow-[var(--shadow-hover)]">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="mb-1 text-sm text-[var(--slate)]">{stat.label}</p>
                      <p className="text-3xl font-bold text-[var(--navy)]">{stat.value}</p>
                    </div>
                    <div className="rounded-lg bg-[var(--bg-soft)] p-2.5">
                      <Icon className="h-5 w-5 text-[var(--slate)]" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          )
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Today's Attendance */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Today&apos;s Attendance</CardTitle>
              <TrendingUp className="h-4 w-4 text-gray-400" />
            </div>
          </CardHeader>
          <CardContent>
            {studentCount ? (
              <div className="space-y-3">
                <div className="flex items-end gap-2">
                  <span className="text-4xl font-bold text-gray-900">{presentToday}</span>
                  <span className="text-gray-400 pb-1">/ {studentCount}</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2">
                  <div
                    className="h-2 rounded-full bg-[var(--emerald)] transition-all"
                    style={{ width: `${studentCount ? (presentToday / (studentCount as number)) * 100 : 0}%` }}
                  />
                </div>
                <p className="text-xs text-gray-500">
                  {studentCount && presentToday > 0
                    ? `${Math.round((presentToday / (studentCount as number)) * 100)}% attendance rate`
                    : 'No attendance marked yet'}
                </p>
              </div>
            ) : (
              <div className="text-center py-4">
                <p className="text-gray-400 text-sm">No students enrolled yet</p>
                <Link href="/students" className="mt-1 inline-block text-sm font-medium text-[var(--emerald-dark)] hover:underline">
                  Add students →
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Students */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Recent Students</CardTitle>
              <Link href="/students" className="text-xs font-medium text-[var(--emerald-dark)] hover:underline">View all</Link>
            </div>
          </CardHeader>
          <CardContent>
            {recentStudents && recentStudents.length > 0 ? (
              <div className="space-y-3">
                {recentStudents.map((s, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[var(--bg-soft)] text-sm font-semibold text-[var(--slate)]">
                      {s.first_name[0]}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{s.first_name} {s.last_name}</p>
                      <p className="text-xs text-gray-400">{s.grade_level || 'No grade set'}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-4">
                <p className="text-gray-400 text-sm">No students yet</p>
                <Link href="/students" className="mt-1 inline-block text-sm font-medium text-[var(--emerald-dark)] hover:underline">
                  Add your first student →
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Lesson Plans */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Recent Lesson Plans</CardTitle>
              <Link href="/lesson-planning" className="text-xs font-medium text-[var(--emerald-dark)] hover:underline">View all</Link>
            </div>
          </CardHeader>
          <CardContent>
            {recentLessons && recentLessons.length > 0 ? (
              <div className="space-y-3">
                {recentLessons.map((l, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-[var(--bg-soft)]">
                      <BookOpen className="h-4 w-4 text-[var(--slate)]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{l.title}</p>
                      <p className="text-xs text-gray-400">{l.subject}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-4">
                <p className="text-gray-400 text-sm">No lesson plans yet</p>
                <Link href="/lesson-planning" className="mt-1 inline-block text-sm font-medium text-[var(--emerald-dark)] hover:underline">
                  Create your first lesson →
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quick actions */}
      <div className="mt-6">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-operator)]">Quick actions</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Create lesson plan', href: '/lesson-planning', icon: '✦', desc: 'Plan instruction' },
            { label: 'Create course', href: '/courses', icon: '+', desc: 'Organize learning' },
            { label: 'Post quiz', href: '/quizzes', icon: '✓', desc: 'Assess students' },
            { label: 'Mark attendance', href: '/students', icon: '✓', desc: 'Track today' },
            { label: 'Bill families', href: '/parents', icon: '•', desc: 'Manage invoices' },
          ].map((action) => (
            <Link
              key={action.label}
              href={action.href}
              className="group flex items-center gap-3 rounded-[13px] border border-[var(--line)] bg-white p-4 transition-all hover:border-[var(--emerald)] hover:shadow-[var(--shadow-hover)]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--bg-soft)] text-lg font-semibold text-[var(--slate)] group-hover:bg-[var(--emerald-tint)] group-hover:text-[var(--emerald-dark)]">{action.icon}</span>
              <div>
                <p className="text-sm font-medium text-[var(--navy)] transition-colors group-hover:text-[var(--emerald-dark)]">{action.label}</p>
                <p className="text-xs text-gray-400">{action.desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
