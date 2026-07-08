import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentHomeworkData } from '@/lib/student-portal'
import StudentHomeworkClient from './StudentHomeworkClient'

export default async function StudentHomeworkPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'student') {
    redirect(getRoleHomePath(role))
  }

  const { student, lessons, assignments, submissions } = await getStudentHomeworkData(user?.email)

  return (
    <StudentHomeworkClient
      student={student}
      lessons={lessons}
      initialAssignments={assignments}
      initialSubmissions={submissions}
    />
  )
}
