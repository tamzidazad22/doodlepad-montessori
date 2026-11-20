import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { createAdminClient } from '@/lib/supabase/admin'
import { getPrimarySchoolIdForUser, getPrimarySchoolContextForUser } from '@/lib/school-context'
import { loadParentCourses } from '@/lib/parent-courses-server'
import ParentCoursesClient from './ParentCoursesClient'

export default async function CoursesPage() {
  const user = await getRequestUser()
  const role = getUserRole(user)
  if (!isOperatorRole(role)) redirect('/curriculum')

  const { moduleVisibility } = await getPrimarySchoolContextForUser(user, role)
  if (moduleVisibility?.school_model !== 'microschool') redirect('/curriculum')

  const admin = createAdminClient()
  const schoolId = await getPrimarySchoolIdForUser(user, role)
  const courses = schoolId ? await loadParentCourses(admin, schoolId) : []

  return <ParentCoursesClient initialCourses={courses} />
}
