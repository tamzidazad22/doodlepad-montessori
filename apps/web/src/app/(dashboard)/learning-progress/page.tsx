import { redirect } from 'next/navigation'
import { getUserRole, getRoleHomePath, isOperatorRole } from '@/lib/auth/roles'
import { getRequestUser } from '@/lib/auth/request-user'

// Progress Reports is the Report Cards tab of the Gradebook, so it opens straight onto mastery data.
export default async function LearningProgressPage({
  searchParams,
}: {
  searchParams?: Promise<{ class?: string }>
}) {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (!isOperatorRole(role)) redirect(getRoleHomePath(role))
  const classId = (await searchParams)?.class
  redirect(`/gradebook?tab=reports${classId ? `&class=${encodeURIComponent(classId)}` : ''}`)
}
