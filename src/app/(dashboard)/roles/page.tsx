import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  GraduationCap,
  LayoutDashboard,
  Library,
  MessageSquare,
  Settings,
  Users,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { redirect } from 'next/navigation'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { createClient } from '@/lib/supabase/server'

const roleWorkspaces = [
  {
    title: 'Operator',
    subtitle: 'School owner / administrator',
    icon: LayoutDashboard,
    accent: 'bg-[var(--role-operator)]',
    status: 'Live',
    actions: [
      { label: 'Dashboard', icon: LayoutDashboard, state: 'Live' },
      { label: 'Create & manage organization', icon: Settings, state: 'Next' },
    ],
  },
  {
    title: 'Parents',
    subtitle: 'Family communication and account actions',
    icon: Users,
    accent: 'bg-blue-600',
    status: 'In progress',
    actions: [
      { label: 'See progress', icon: CheckCircle2, state: 'Next' },
      { label: 'Pay bills', icon: CreditCard, state: 'Planned' },
      { label: 'Read messages', icon: MessageSquare, state: 'Live' },
    ],
  },
  {
    title: 'Students',
    subtitle: 'Learning routine and coursework',
    icon: GraduationCap,
    accent: 'bg-purple-600',
    status: 'Planned',
    actions: [
      { label: 'See class routine', icon: CalendarDays, state: 'Planned' },
      { label: 'Study', icon: BookOpen, state: 'Planned' },
      { label: 'Homework', icon: ClipboardList, state: 'Planned' },
      { label: 'Exams', icon: CheckCircle2, state: 'Planned' },
      { label: 'Courses', icon: Library, state: 'Planned' },
    ],
  },
  {
    title: 'Teacher / Guide',
    subtitle: 'Instruction, materials, and assessment',
    icon: BookOpen,
    accent: 'bg-amber-600',
    status: 'In progress',
    actions: [
      { label: 'Subjects / Lesson plans', icon: BookOpen, state: 'Live' },
      { label: 'Quiz / exams', icon: CheckCircle2, state: 'Planned' },
      { label: 'Reading materials', icon: Library, state: 'Planned' },
    ],
  },
]

const statusStyles: Record<string, string> = {
  Live: 'bg-green-50 text-green-700 border-green-100',
  'In progress': 'bg-blue-50 text-blue-700 border-blue-100',
  Next: 'bg-amber-50 text-amber-700 border-amber-100',
  Planned: 'bg-gray-50 text-gray-600 border-gray-100',
}

export default async function RolesPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'operator') {
    redirect(getRoleHomePath(role))
  }

  return (
    <div className="p-8">
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-operator)]">Microschool roadmap</p>
          <h1 className="mt-2 text-3xl font-black text-gray-900">User Roles</h1>
          <p className="mt-2 max-w-2xl text-gray-500">
            The platform is organized around four people: the operator, parents, students, and teacher/guide.
          </p>
        </div>
        <Button asChild>
          <a href="/dashboard">
          Back to dashboard
          </a>
        </Button>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        {roleWorkspaces.map((role) => {
          const RoleIcon = role.icon
          return (
            <Card key={role.title} className="overflow-hidden border-gray-200">
              <CardContent className="p-0">
                <div className="flex items-start gap-4 border-b border-gray-100 p-6">
                  <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white ${role.accent}`}>
                    <RoleIcon className="h-6 w-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-black text-gray-900">{role.title}</h2>
                      <Badge className={statusStyles[role.status]}>{role.status}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-gray-500">{role.subtitle}</p>
                  </div>
                </div>
                <div className="divide-y divide-gray-100">
                  {role.actions.map((action) => {
                    const ActionIcon = action.icon
                    return (
                      <div
                        key={action.label}
                        className="flex items-center gap-4 p-5"
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-600">
                          <ActionIcon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-gray-900">{action.label}</p>
                        </div>
                        <Badge className={statusStyles[action.state]}>{action.state}</Badge>
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <div className="mt-8 rounded-[13px] border border-[var(--role-operator)] bg-white p-6 shadow-[var(--shadow-rest)]" id="organization-settings">
        <h2 className="text-lg font-black text-gray-900">Next build priority</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-600">
          The next durable product step is role-based access: organization settings for operators, separate parent/student/guide accounts,
          and dedicated portals for billing, progress, study tasks, exams, courses, and materials.
        </p>
      </div>
    </div>
  )
}
