import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { loadFamilyViews } from '@/lib/families-server'
import FamiliesClient from '@/components/FamiliesClient'

export default async function FamiliesPage({ compact = false }: { compact?: boolean } = {}) {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (role !== 'operator') redirect(getRoleHomePath(role))

  const admin = createAdminClient()
  const { data: school } = await admin.from('schools').select('id').eq('operator_id', user.id).maybeSingle()
  let families: Awaited<ReturnType<typeof loadFamilyViews>> = []
  let failed = false
  if (school) {
    try {
      families = await loadFamilyViews(admin, { schoolId: school.id })
    } catch {
      failed = true
    }
  }
  return (
    <>
      {failed && (
        <p role="alert" className="p-4 text-sm text-red-700">
          Families could not be loaded. Refresh to try again.
        </p>
      )}
      <FamiliesClient initialFamilies={families} compact={compact} />
    </>
  )
}
