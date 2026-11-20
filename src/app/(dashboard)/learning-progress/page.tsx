import LearningWorkspace from '@/components/LearningWorkspace'
import { getUserRole, getRoleHomePath, isOperatorRole } from '@/lib/auth/roles'
import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
export default async function LearningProgressPage() {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (!isOperatorRole(role)) redirect(getRoleHomePath(role))
  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <LearningWorkspace mode="progress" />
    </div>
  )
}
