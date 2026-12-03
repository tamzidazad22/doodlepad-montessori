import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getRequestUser } from '@/lib/auth/request-user'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { getOrCreateForm } from '@/lib/enrolment-server'
import { listApplications } from '@/lib/enrolment-review-server'
import { getSchoolEnrolmentSettings } from '@/lib/enrolment-settings-server'
import { loadGrades } from '@/lib/grades-server'
import { DEFAULT_CURRENCY } from '@/lib/school-settings'
import EnrolmentClient from './EnrolmentClient'

export default async function EnrolmentPage() {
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
  if (!school)
    return <p className="p-6 text-sm text-[var(--slate)]">Set up your school first, then come back to open enrollment.</p>

  const loaded = await Promise.all([
    getOrCreateForm(admin, school.id as string),
    listApplications(admin, school.id as string),
    getSchoolEnrolmentSettings(admin, school.id as string),
  ]).catch(() => null)
  if (!loaded)
    return (
      <p role="alert" className="p-6 text-sm text-red-700">
        Enrollment could not be loaded. If this keeps happening, ask whoever manages your database to apply the latest update.
      </p>
    )
  // Grades are optional: without them (or before the admission update) every child is admitted.
  const gradeResult = await loadGrades(admin, school.id as string)
  const grades = 'grades' in gradeResult ? gradeResult.grades : []
  return (
    <EnrolmentClient
      initialForm={loaded[0]}
      initialApplications={loaded[1]}
      initialSettings={loaded[2]}
      grades={grades.map((g) => ({ id: g.id, name: g.name, admission_fee: g.admission_fee }))}
      currency={String(school.currency || DEFAULT_CURRENCY).toUpperCase()}
    />
  )
}

