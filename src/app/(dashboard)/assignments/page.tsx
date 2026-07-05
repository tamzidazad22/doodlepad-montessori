import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getAssignmentsForSchool, getSchoolIdForAssignmentUser } from '@/lib/assignments'
import { createAdminClient } from '@/lib/supabase/admin'
import type { AssignmentSubmission } from '@/lib/assignments'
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
  let submissions: AssignmentSubmission[] = []

  if (schoolId) {
    const admin = createAdminClient()
    const { data } = await admin
      .from('assignment_submissions')
      .select('*, students(first_name,last_name,grade_level), assignments(title,subject,due_date)')
      .eq('school_id', schoolId)
      .order('submitted_at', { ascending: false })
    submissions = (data || []) as AssignmentSubmission[]
  }

  return <AssignmentsClient initialAssignments={assignments} initialSubmissions={submissions} hasLinkedSchool={Boolean(schoolId)} />
}
