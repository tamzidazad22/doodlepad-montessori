import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { loadFamilyViews, loadUnassignedStudents } from '@/lib/families-server'
import { loadGradeOptions } from '@/lib/grades-server'
import { DEFAULT_CURRENCY } from '@/lib/school-settings'
import FamiliesClient from '@/components/FamiliesClient'
import { getRequestUser } from '@/lib/auth/request-user'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'

export default async function FamiliesPage({
  compact = false,
  bulkOnboarding = false,
  searchParams,
}: {
  compact?: boolean
  bulkOnboarding?: boolean
  searchParams?: Promise<{ record?: string }> | { record?: string }
} = {}) {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (!isOperatorRole(role)) redirect(getRoleHomePath(role))

  const admin = createAdminClient()
  const { schoolId } = await getPrimarySchoolContextForUser(user, role)
  let school: { id: string; currency?: string | null } | null = null
  if (schoolId) {
    const { data } = await admin.from('schools').select('id,currency').eq('id', schoolId).maybeSingle()
    school = data
  }
  if (!school) {
    const { data } = await admin.from('schools').select('id,currency').eq('operator_id', user.id).maybeSingle()
    school = data
  }
  const grades = school ? await loadGradeOptions(admin, school.id as string) : []
  let families: Awaited<ReturnType<typeof loadFamilyViews>> = []
  let unassignedStudents: Awaited<ReturnType<typeof loadUnassignedStudents>> = []
  let failed = false
  if (school) {
    try {
      const [loadedFamilies, loadedUnassigned] = await Promise.all([
        loadFamilyViews(admin, { schoolId: school.id }),
        loadUnassignedStudents(admin, school.id),
      ])
      families = loadedFamilies
      unassignedStudents = loadedUnassigned
    } catch {
      failed = true
    }
  }
  const linkedRecordId = (await searchParams)?.record
  return (
    <>
      {failed && (
        <p role="alert" className="p-4 text-sm text-red-700">
          Families could not be loaded. Refresh to try again.
        </p>
      )}
      <FamiliesClient
        initialFamilies={families}
        unassignedStudents={unassignedStudents}
        compact={compact}
        bulkOnboarding={bulkOnboarding}
        grades={grades}
        currency={String(school?.currency || DEFAULT_CURRENCY).toUpperCase()}
        linkedRecordId={linkedRecordId}
      />
    </>
  )
}
