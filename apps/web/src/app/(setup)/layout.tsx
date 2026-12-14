import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { ToastProvider } from '@/components/ui/ToastProvider'
import { ConfirmProvider } from '@/components/ui/ConfirmProvider'
import { SetupSignOut } from '@/components/SetupSignOut'
export default async function SetupLayout({ children }: { children: React.ReactNode }) {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (!isOperatorRole(role)) redirect(getRoleHomePath(role))
  return <ToastProvider><ConfirmProvider><div className="min-h-screen bg-[var(--bg)]">
    <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5"><span className="font-bold text-[var(--navy)]">Doodlepad · School setup</span><SetupSignOut /></header>
    <main>{children}</main>
  </div></ConfirmProvider></ToastProvider>
}
