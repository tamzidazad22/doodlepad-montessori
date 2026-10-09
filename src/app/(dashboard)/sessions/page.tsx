import LearningWorkspace from '@/components/LearningWorkspace'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getUserRole, getRoleHomePath } from '@/lib/auth/roles'
import { redirect } from 'next/navigation'
export default async function SessionsPage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (!['operator', 'teacher_guide'].includes(role)) redirect(getRoleHomePath(role))
  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 md:p-8">
      <LearningWorkspace />
      {role === 'operator' && (
        <p className="text-sm text-slate-500">
          <Link className="underline" href="/scheduling">
            Existing weekly routine
          </Link>{' '}
          · Original routine entries are retained separately. Schedule unit activities here for
          explicit student and guide participation.
        </p>
      )}
    </div>
  )
}
