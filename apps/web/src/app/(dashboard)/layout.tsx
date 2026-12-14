import { canOpenSchoolPortal } from '@/lib/operator-onboarding'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { Sidebar } from '@/components/layout/Sidebar'
import { PoweredByDoodlepad, SchoolBrand } from '@/components/brand/SchoolBrand'
import SchoolCopilot from '@/components/copilot/SchoolCopilot'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { getRequestUser } from '@/lib/auth/request-user'
import { ToastProvider } from '@/components/ui/ToastProvider'
import { ConfirmProvider } from '@/components/ui/ConfirmProvider'
import { GlobalCommandPalette } from '@/components/layout/GlobalCommandPalette'
import { KeyboardShortcutsModal } from '@/components/layout/KeyboardShortcutsModal'
import { getSupportImpersonation } from '@/lib/support-impersonation'
import { SupportImpersonationBanner } from '@/components/admin/SupportImpersonationBanner'
import { SidebarProvider } from '@/components/layout/SidebarContext'
import { DashboardMain } from '@/components/layout/DashboardMain'
import { ClientErrorTelemetry } from '@/components/telemetry/ClientErrorTelemetry'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getRequestUser()

  if (!user) {
    redirect('/login')
  }

  const role = getUserRole(user)
  const impersonation = await getSupportImpersonation()
  if (!(await canOpenSchoolPortal(user, impersonation))) redirect('/getting-started')
  const { moduleVisibility, schoolName, schoolLogoUrl } = await getPrimarySchoolContextForUser(user, role)

  return (
    <ToastProvider>
      <ConfirmProvider>
      <ClientErrorTelemetry />
      <SidebarProvider>
        <div className="flex h-full min-h-screen bg-[var(--bg)]">
          <Suspense>
            <Sidebar role={role} moduleVisibility={moduleVisibility} schoolName={schoolName} schoolLogoUrl={schoolLogoUrl} />
          </Suspense>
          <DashboardMain>
            {impersonation && <SupportImpersonationBanner impersonation={impersonation} />}
            {role === 'parent' && (
              <header className="min-w-0 border-b border-[var(--line)] bg-white px-4 py-3 sm:px-6 sm:py-4">
                <SchoolBrand name={schoolName} logoUrl={schoolLogoUrl} fallbackName="Family portal" />
              </header>
            )}
            <div className="flex-1">{children}</div>
            {role === 'parent' && (
              <footer className="px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
                <PoweredByDoodlepad />
              </footer>
            )}
          </DashboardMain>
          {(isOperatorRole(role) || role === 'teacher_guide') && moduleVisibility?.['copilot.assistant'] !== false && <SchoolCopilot role={role} moduleVisibility={moduleVisibility} />}
          <GlobalCommandPalette moduleVisibility={moduleVisibility} />
          <KeyboardShortcutsModal />
        </div>
      </SidebarProvider>
      </ConfirmProvider>
    </ToastProvider>
  )
}
