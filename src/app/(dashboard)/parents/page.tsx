import { createClient } from '@/lib/supabase/server'
import ParentsClient from './ParentsClient'

export default async function ParentsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  let announcements = []
  let students = []

  if (user) {
    const { data: school } = await supabase.from('schools').select('id').eq('operator_id', user.id).single()
    if (school) {
      const [annRes, studRes] = await Promise.all([
        supabase.from('announcements').select('*').eq('school_id', school.id).order('is_pinned', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('students').select('*').eq('school_id', school.id).order('last_name'),
      ])
      announcements = annRes.data || []
      students = studRes.data || []
    }
  }

  return <ParentsClient initialAnnouncements={announcements} initialStudents={students} />
}
