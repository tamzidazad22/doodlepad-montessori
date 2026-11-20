import { createClient } from '@/lib/supabase/server'
import SchedulingClient from './SchedulingClient'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'

export default async function SchedulingPage() {
  const supabase = await createClient()
  const user = await getRequestUser()
  const role = getUserRole(user)

  if (!isOperatorRole(role)) {
    redirect(getRoleHomePath(role))
  }

  let schedules = []
  if (user) {
    const { data: school } = await supabase.from('schools').select('id').eq('operator_id', user.id).single()
    if (school) {
      const { data } = await supabase.from('schedules').select('*').eq('school_id', school.id).order('day_of_week').order('start_time')
      schedules = data || []
    }
  }

  return <SchedulingClient initialSchedules={schedules} />
}
