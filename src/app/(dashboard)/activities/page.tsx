import LearningWorkspace from '@/components/LearningWorkspace'
import { createClient } from '@/lib/supabase/server'
import { getUserRole, getRoleHomePath } from '@/lib/auth/roles'
import { redirect } from 'next/navigation'
export default async function ActivitiesPage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (!['operator', 'teacher_guide'].includes(role)) redirect(getRoleHomePath(role))
  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <LearningWorkspace mode="activities" />
    </div>
  )
}
