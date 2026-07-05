import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getAssignmentsForSchool, getSchoolIdForAssignmentUser } from '@/lib/assignments'
import AssignmentsClient from './AssignmentsClient'

export default async function AssignmentsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'operator' && role !== 'teacher_guide') {
    redirect(getRoleHomePath(role))
  }

  const schoolId = await getSchoolIdForAssignmentUser(user, role)
  const assignments = await getAssignmentsForSchool(schoolId)

  return <AssignmentsClient initialAssignments={assignments} hasLinkedSchool={Boolean(schoolId)} />
}
