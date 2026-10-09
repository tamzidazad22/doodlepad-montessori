import LearningWorkspace from '@/components/LearningWorkspace'
import { createClient } from '@/lib/supabase/server'
import { getUserRole, getRoleHomePath } from '@/lib/auth/roles'
import { redirect } from 'next/navigation'
export default async function LearningProgressPage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (role !== 'operator') redirect(getRoleHomePath(role))
  return (
    <div className="mx-auto max-w-5xl p-6 md:p-8">
      <LearningWorkspace mode="progress" />
    </div>
  )
}
