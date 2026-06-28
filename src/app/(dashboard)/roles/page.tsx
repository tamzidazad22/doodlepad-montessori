import Link from 'next/link'
import {
  ArrowRight,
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

const roleWorkspaces = [
  {
    title: 'Operator',
    subtitle: 'School owner / administrator',
    icon: LayoutDashboard,
    accent: 'bg-[#0f7b72]',
    status: 'Live',
    actions: [
      { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, state: 'Live' },
      { label: 'Create & manage organization', href: '/roles#organization-settings', icon: Settings, state: 'Next' },
    ],
  },
  {
    title: 'Parents',
    subtitle: 'Family communication and account actions',
    icon: Users,
    accent: 'bg-blue-600',
    status: 'In progress',
    actions: [
      { label: 'See progress', href: '/roles#parent-progress', icon: CheckCircle2, state: 'Next' },
      { label: 'Pay bills', href: '/roles#billing', icon: CreditCard, state: 'Planned' },
      { label: 'Read messages', href: '/parents', icon: MessageSquare, state: 'Live' },
    ],
  },
  {
    title: 'Students',
    subtitle: 'Learning routine and coursework',
    icon: GraduationCap,
    accent: 'bg-purple-600',
    status: 'Planned',
    actions: [
      { label: 'See class routine', href: '/scheduling', icon: CalendarDays, state: 'Live' },
      { label: 'Study', href: '/roles#study', icon: BookOpen, state: 'Planned' },
      { label: 'Homework', href: '/roles#homework', icon: ClipboardList, state: 'Planned' },
      { label: 'Exams', href: '/roles#exams', icon: CheckCircle2, state: 'Planned' },
      { label: 'Courses', href: '/roles#courses', icon: Library, state: 'Planned' },
    ],
  },
  {
    title: 'Teacher / Guide',
    subtitle: 'Instruction, materials, and assessment',
    icon: BookOpen,
    accent: 'bg-amber-600',
    status: 'In progress',
    actions: [
      { label: 'Subjects / Lesson plans', href: '/lesson-planning', icon: BookOpen, state: 'Live' },
      { label: 'Quiz / exams', href: '/roles#guide-exams', icon: CheckCircle2, state: 'Planned' },
      { label: 'Reading materials', href: '/roles#reading-materials', icon: Library, state: 'Planned' },
    ],
  },
]

const statusStyles: Record<string, string> = {
  Live: 'bg-green-50 text-green-700 border-green-100',
  'In progress': 'bg-blue-50 text-blue-700 border-blue-100',
  Next: 'bg-amber-50 text-amber-700 border-amber-100',
  Planned: 'bg-gray-50 text-gray-600 border-gray-100',
}

export default function RolesPage() {
  return (
    <div className="p-8">
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-[#0f7b72]">Microschool Roadmap</p>
          <h1 className="mt-2 text-3xl font-black text-gray-900">User Roles</h1>
          <p className="mt-2 max-w-2xl text-gray-500">
            The platform is organized around four people: the operator, parents, students, and teacher/guide.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#089e8f] px-4 text-sm font-bold text-white transition hover:bg-[#067f73]"
        >
          Back to dashboard
          <ArrowRight className="h-4 w-4" />
        </Link>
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
                      <Link
                        key={action.label}
                        href={action.href}
                        className="flex items-center gap-4 p-5 transition hover:bg-gray-50"
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-600">
                          <ActionIcon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-gray-900">{action.label}</p>
                        </div>
                        <Badge className={statusStyles[action.state]}>{action.state}</Badge>
                      </Link>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <div className="mt-8 rounded-2xl border border-[#0f7b72]/15 bg-[#0f7b72]/5 p-6" id="organization-settings">
        <h2 className="text-lg font-black text-gray-900">Next build priority</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-600">
          The next durable product step is role-based access: organization settings for operators, separate parent/student/guide accounts,
          and dedicated portals for billing, progress, study tasks, exams, courses, and materials.
        </p>
      </div>
    </div>
  )
}
