import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'
import { getCoursesForSchool, getQuizzesForSchool } from '@/lib/learning'
import QuizzesClient from './QuizzesClient'

export default async function QuizzesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'operator' && role !== 'teacher_guide') {
    redirect(getRoleHomePath(role))
  }

  const schoolId = await getSchoolIdForTeachingUser(user, role)
  const [courses, quizzes] = await Promise.all([
    getCoursesForSchool(schoolId, { activeOnly: true }),
    getQuizzesForSchool(schoolId),
  ])

  return <QuizzesClient initialCourses={courses} initialQuizzes={quizzes} hasLinkedSchool={Boolean(schoolId)} />
}
