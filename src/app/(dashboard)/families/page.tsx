import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { loadFamilyViews } from '@/lib/families-server'
import { loadGradeOptions } from '@/lib/grades-server'
import { DEFAULT_CURRENCY } from '@/lib/school-settings'
import FamiliesClient from '@/components/FamiliesClient'
import { getRequestUser } from '@/lib/auth/request-user'

export default async function FamiliesPage({ compact = false, bulkOnboarding = false }: { compact?: boolean; bulkOnboarding?: boolean } = {}) {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (role !== 'operator') redirect(getRoleHomePath(role))

  const admin = createAdminClient()
  const { data: school } = await admin.from('schools').select('id,currency').eq('operator_id', user.id).maybeSingle()
  const grades = school ? await loadGradeOptions(admin, school.id as string) : []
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
      <FamiliesClient
        initialFamilies={families}
        compact={compact}
        bulkOnboarding={bulkOnboarding}
        grades={grades}
        currency={String(school?.currency || DEFAULT_CURRENCY).toUpperCase()}
      />
    </>
  )
}
