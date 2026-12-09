import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getUserRole } from '@/lib/auth/roles'
import { createAdminClient } from '@/lib/supabase/admin'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'
import { loadPublishedCoursesFull, loadParentProgress } from '@/lib/parent-courses-server'
import ParentEducationClient from './ParentEducationClient'

export default async function ParentEducationPage() {
  const user = await getRequestUser()
  const role = getUserRole(user)
  if (role !== 'parent') redirect('/parent-home')

  const admin = createAdminClient()
  const schoolId = await getPrimarySchoolIdForUser(user, role)

  const [courses, progress] = await Promise.all([
    schoolId ? loadPublishedCoursesFull(admin, schoolId) : [],
    user?.email && schoolId ? loadParentProgress(admin, user.email, schoolId) : [],
  ])

  return <ParentEducationClient initialCourses={courses} initialProgress={progress} />
}
