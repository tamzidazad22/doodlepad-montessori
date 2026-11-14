import { Suspense } from 'react'
import { WorkspaceNav } from '@/components/layout/WorkspaceNav'
import { redirect } from 'next/navigation'
import { Sidebar } from '@/components/layout/Sidebar'
import SchoolCopilot from '@/components/copilot/SchoolCopilot'
import { getUserRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { getRequestUser } from '@/lib/auth/request-user'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getRequestUser()

  if (!user) {
    redirect('/login')
  }

  const role = getUserRole(user)
  const { moduleVisibility } = await getPrimarySchoolContextForUser(user, role)

  return (
    <div className="flex h-full min-h-screen bg-[var(--bg)]">
      <Suspense><Sidebar role={role} moduleVisibility={moduleVisibility} /></Suspense>
      <main className="min-w-0 flex-1 pt-14 md:ml-60 md:pt-0 min-h-screen">
        <Suspense><WorkspaceNav role={role} moduleVisibility={moduleVisibility} /></Suspense>
        {children}
      </main>
      {(role === 'operator' || role === 'teacher_guide') && <SchoolCopilot role={role} />}
    </div>
  )
}
