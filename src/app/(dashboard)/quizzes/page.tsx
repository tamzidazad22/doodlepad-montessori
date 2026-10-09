import { getTeachingLearnerIds } from '@/lib/portal-server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'
import { getCoursesForSchool, getQuizzesForSchool } from '@/lib/learning'
import { createAdminClient } from '@/lib/supabase/admin'
import type { QuizAttempt } from '@/lib/learning'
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
  let attempts: QuizAttempt[] = []
  if (schoolId) {
    const admin = createAdminClient()
    const learnerIds = await getTeachingLearnerIds(user)
    let reviewQuery = admin
      .from('quiz_attempts')
      .select('*, students(first_name,last_name,grade_level), quizzes(title,kind,max_score)')
      .eq('school_id', schoolId)
      .order('submitted_at', { ascending: false })
    if (learnerIds !== null) reviewQuery = reviewQuery.in('student_id', learnerIds)
    const { data } = await reviewQuery
    attempts = (data || []) as QuizAttempt[]
  }

  return <QuizzesClient initialCourses={courses} initialQuizzes={quizzes} initialAttempts={attempts} hasLinkedSchool={Boolean(schoolId)} />
}
