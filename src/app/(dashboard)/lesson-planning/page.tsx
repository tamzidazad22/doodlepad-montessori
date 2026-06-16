import { createClient } from '@/lib/supabase/server'
import LessonPlanningClient from './LessonPlanningClient'

export default async function LessonPlanningPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  let lessonPlans = []
  if (user) {
    const { data: school } = await supabase.from('schools').select('id').eq('operator_id', user.id).single()
    if (school) {
      const { data } = await supabase.from('lesson_plans').select('*').eq('school_id', school.id).order('created_at', { ascending: false })
      lessonPlans = data || []
    }
  }

  return <LessonPlanningClient initialLessonPlans={lessonPlans} />
}
