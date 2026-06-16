import { createClient } from '@/lib/supabase/server'
import SchedulingClient from './SchedulingClient'

export default async function SchedulingPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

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
