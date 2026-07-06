import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'
import { getCoursesForSchool } from '@/lib/learning'
import CoursesClient from './CoursesClient'

export default async function CoursesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'operator' && role !== 'teacher_guide') {
    redirect(getRoleHomePath(role))
  }

  const schoolId = await getSchoolIdForTeachingUser(user, role)
  const courses = await getCoursesForSchool(schoolId)

  return <CoursesClient initialCourses={courses} hasLinkedSchool={Boolean(schoolId)} />
}
