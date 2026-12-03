import { createAdminClient } from '@/lib/supabase/admin'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import SchedulingClient from './SchedulingClient'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'

export default async function SchedulingPage() {
  const admin = createAdminClient()
  const user = await getRequestUser()
  const role = getUserRole(user)

  if (!isOperatorRole(role)) {
    redirect(getRoleHomePath(role))
  }

  let schedules = []
  if (user) {
    const { schoolId } = await getPrimarySchoolContextForUser(user, role)
    let school: { id: string } | null = null
    if (schoolId) {
      const { data } = await admin.from('schools').select('id').eq('id', schoolId).maybeSingle()
      school = data
    }
    if (!school) {
      const { data } = await admin.from('schools').select('id').eq('operator_id', user.id).maybeSingle()
      school = data
    }
    if (school) {
      const { data } = await admin.from('schedules').select('*').eq('school_id', school.id).order('day_of_week').order('start_time')
      schedules = data || []
    }
  }

  return <SchedulingClient initialSchedules={schedules} />
}
