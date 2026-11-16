import {
  BookOpen,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  MessageSquare,
  Settings,
  Users,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { redirect } from 'next/navigation'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getRequestUser } from '@/lib/auth/request-user'

const roleWorkspaces = [
  {
    title: 'Operator',
    subtitle: 'School owner / administrator',
    icon: LayoutDashboard,
    accent: 'bg-[var(--role-operator)]',
    actions: [
      { label: 'Dashboard', icon: LayoutDashboard },
      { label: 'Manage school settings', icon: Settings },
    ],
  },
  {
    title: 'Parents',
    subtitle: 'Access school information for their children',
    icon: Users,
    accent: 'bg-blue-600',
    actions: [
      { label: 'Read messages', icon: MessageSquare },
    ],
  },
  {
    title: 'Students',
    subtitle: 'Learning routine and coursework',
    icon: GraduationCap,
    accent: 'bg-purple-600',
    actions: [
      { label: 'View scheduled learning activities', icon: BookOpen },
      { label: 'View and submit assigned work', icon: ClipboardList },
    ],
  },
  {
    title: 'Teacher',
    subtitle: 'Instruction, materials, and assessment',
    icon: BookOpen,
    accent: 'bg-amber-600',
    actions: [
      { label: 'View assigned classes and rosters', icon: BookOpen },
      { label: 'Read and send messages', icon: MessageSquare },
    ],
  },
]

export default async function RolesPage() {
  const user = await getRequestUser()
  const role = getUserRole(user)

  if (role !== 'operator') {
    redirect(getRoleHomePath(role))
  }

  return (
    <div className="p-8">
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-[var(--navy)]">User roles</h1>
          <p className="mt-2 max-w-2xl text-gray-500">
            Each role has its own workspace. Available features depend on your school settings and the person’s access.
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
                    <h2 className="text-xl font-bold text-[var(--navy)]">{role.title}</h2>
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
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
