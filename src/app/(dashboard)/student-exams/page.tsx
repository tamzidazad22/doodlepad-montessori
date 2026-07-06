import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentPortalData } from '@/lib/student-portal'
import StudentExamsClient from './StudentExamsClient'

export default async function StudentExamsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'student') {
    redirect(getRoleHomePath(role))
  }

  const { student, lessons, grades, quizzes, quizAttempts } = await getStudentPortalData(user?.email)

  return (
    <StudentExamsClient
      student={student}
      lessons={lessons}
      grades={grades}
      quizzes={quizzes}
      initialAttempts={quizAttempts}
    />
  )
}
