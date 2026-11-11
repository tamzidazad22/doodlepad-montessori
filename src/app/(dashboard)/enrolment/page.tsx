import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getRequestUser } from '@/lib/auth/request-user'
import { getOrCreateForm } from '@/lib/enrolment-server'
import { listApplications } from '@/lib/enrolment-review-server'
import EnrolmentClient from './EnrolmentClient'

export default async function EnrolmentPage() {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (role !== 'operator') redirect(getRoleHomePath(role))

  const admin = createAdminClient()
  const { data: school } = await admin.from('schools').select('id').eq('operator_id', user.id).maybeSingle()
  if (!school)
    return <p className="p-6 text-sm text-[var(--slate)]">Set up your school first, then come back to open enrolment.</p>

  const loaded = await Promise.all([
    getOrCreateForm(admin, school.id as string),
    listApplications(admin, school.id as string),
  ]).catch(() => null)
  if (!loaded)
    return (
      <p role="alert" className="p-6 text-sm text-red-700">
        Enrolment could not be loaded. If this keeps happening, ask whoever manages your database to apply the latest update.
      </p>
    )
  return <EnrolmentClient initialForm={loaded[0]} initialApplications={loaded[1]} />
}
