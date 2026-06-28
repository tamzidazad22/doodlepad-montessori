import { createClient } from '@/lib/supabase/server'
import { Users, BookOpen, Calendar, Bell, TrendingUp, Clock } from 'lucide-react'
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
    { data: recentStudents },
    { data: recentLessons },
    { data: todayAttendance },
  ] = await Promise.all([
    supabase.from('students').select('*', { count: 'exact', head: true }).eq('school_id', schoolId).eq('status', 'active'),
    supabase.from('lesson_plans').select('*', { count: 'exact', head: true }).eq('school_id', schoolId),
    supabase.from('schedules').select('*', { count: 'exact', head: true }).eq('school_id', schoolId),
    supabase.from('announcements').select('*', { count: 'exact', head: true }).eq('school_id', schoolId),
    supabase.from('students').select('first_name, last_name, grade_level, enrollment_date').eq('school_id', schoolId).eq('status', 'active').order('created_at', { ascending: false }).limit(5),
    supabase.from('lesson_plans').select('title, subject, created_at').eq('school_id', schoolId).order('created_at', { ascending: false }).limit(4),
    supabase.from('attendance').select('status').eq('school_id', schoolId).eq('date', new Date().toISOString().split('T')[0]),
  ])

  const presentToday = todayAttendance?.filter((a) => a.status === 'present').length ?? 0

  const stats = [
    { label: 'Active Students', value: studentCount ?? 0, icon: Users, color: 'text-blue-600', bg: 'bg-blue-50', href: '/students' },
    { label: 'Lesson Plans', value: lessonCount ?? 0, icon: BookOpen, color: 'text-[#0f7b72]', bg: 'bg-[#0f7b72]/10', href: '/lesson-planning' },
    { label: 'Scheduled Classes', value: scheduleCount ?? 0, icon: Calendar, color: 'text-purple-600', bg: 'bg-purple-50', href: '/scheduling' },
    { label: 'Announcements', value: announcementCount ?? 0, icon: Bell, color: 'text-amber-600', bg: 'bg-amber-50', href: '/parents' },
  ]

  return (
    <div className="p-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">
          Good morning{school?.name ? `, ${school.name}` : ''}
        </h1>
        <p className="text-gray-500 mt-1">Here&apos;s what&apos;s happening at your school today.</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map((stat) => {
          const Icon = stat.icon
          return (
            <Link key={stat.label} href={stat.href}>
              <Card className="hover:shadow-md transition-shadow cursor-pointer">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm text-gray-500 mb-1">{stat.label}</p>
                      <p className="text-3xl font-bold text-gray-900">{stat.value}</p>
                    </div>
                    <div className={`${stat.bg} p-2.5 rounded-lg`}>
                      <Icon className={`h-5 w-5 ${stat.color}`} />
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
                    className="bg-green-500 h-2 rounded-full transition-all"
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
                <Link href="/students" className="text-[#0f7b72] text-sm font-medium hover:underline mt-1 inline-block">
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
              <Link href="/students" className="text-xs text-[#0f7b72] hover:underline font-medium">View all</Link>
            </div>
          </CardHeader>
          <CardContent>
            {recentStudents && recentStudents.length > 0 ? (
              <div className="space-y-3">
                {recentStudents.map((s, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-[#0f7b72]/10 flex items-center justify-center text-[#0f7b72] text-sm font-semibold flex-shrink-0">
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
                <Link href="/students" className="text-[#0f7b72] text-sm font-medium hover:underline mt-1 inline-block">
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
              <Link href="/lesson-planning" className="text-xs text-[#0f7b72] hover:underline font-medium">View all</Link>
            </div>
          </CardHeader>
          <CardContent>
            {recentLessons && recentLessons.length > 0 ? (
              <div className="space-y-3">
                {recentLessons.map((l, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#0f7b72]/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <BookOpen className="h-4 w-4 text-[#0f7b72]" />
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
                <Link href="/lesson-planning" className="text-[#0f7b72] text-sm font-medium hover:underline mt-1 inline-block">
                  Create your first lesson →
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quick actions */}
      <div className="mt-6">
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">Quick Actions</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Generate Lesson Plan', href: '/lesson-planning', icon: '🤖', desc: 'AI-powered' },
            { label: 'Mark Attendance', href: '/students', icon: '✅', desc: 'Track today' },
            { label: 'Add Schedule', href: '/scheduling', icon: '🗓️', desc: 'Plan classes' },
            { label: 'Send Announcement', href: '/parents', icon: '📢', desc: 'Notify parents' },
          ].map((action) => (
            <Link
              key={action.label}
              href={action.href}
              className="flex items-center gap-3 p-4 bg-white rounded-xl border border-gray-100 hover:border-[#0f7b72]/30 hover:shadow-sm transition-all group"
            >
              <span className="text-2xl">{action.icon}</span>
              <div>
                <p className="text-sm font-medium text-gray-900 group-hover:text-[#0f7b72] transition-colors">{action.label}</p>
                <p className="text-xs text-gray-400">{action.desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
