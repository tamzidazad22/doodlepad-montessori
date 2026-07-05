import { createClient } from '@/lib/supabase/server'
import LessonPlanningClient from './LessonPlanningClient'
import { getUserRole } from '@/lib/auth/roles'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getSchoolIdForTeachingUser } from '@/lib/staff'

export default async function LessonPlanningPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'operator' && role !== 'teacher_guide') {
    redirect(role === 'student' ? '/student-home' : '/parent-home')
  }

  let lessonPlans = []
  if (user) {
    const schoolId = await getSchoolIdForTeachingUser(user, role)
    if (schoolId) {
      const admin = createAdminClient()
      const { data } = await admin.from('lesson_plans').select('*').eq('school_id', schoolId).order('created_at', { ascending: false })
      lessonPlans = data || []
    }
  }

  return <LessonPlanningClient initialLessonPlans={lessonPlans} />
}
