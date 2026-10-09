import { getTeachingLearnerIds } from '@/lib/portal-server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getAssignmentsForSchool, getSchoolIdForAssignmentUser } from '@/lib/assignments'
import { createAdminClient } from '@/lib/supabase/admin'
import type { AssignmentGrade, AssignmentSubmission } from '@/lib/assignments'
import AssignmentsClient from './AssignmentsClient'

type AssignmentSubmissionWithGrade = AssignmentSubmission & {
  grade?: AssignmentGrade | null
}

export default async function AssignmentsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'operator' && role !== 'teacher_guide') {
    redirect(getRoleHomePath(role))
  }

  const schoolId = await getSchoolIdForAssignmentUser(user, role)
  const assignments = await getAssignmentsForSchool(schoolId)
  let submissions: AssignmentSubmissionWithGrade[] = []

  if (schoolId) {
    const admin = createAdminClient()
    const learnerIds = await getTeachingLearnerIds(user)
    let reviewQuery = admin
      .from('assignment_submissions')
      .select('*, students(first_name,last_name,grade_level), assignments(title,subject,due_date)')
      .eq('school_id', schoolId)
      .order('submitted_at', { ascending: false })
    if (learnerIds !== null) reviewQuery = reviewQuery.in('student_id', learnerIds)
    const { data } = await reviewQuery
    submissions = (data || []) as AssignmentSubmissionWithGrade[]

    const submissionIds = submissions.map((submission) => submission.id)
    if (submissionIds.length > 0) {
      const { data: grades } = await admin
        .from('grades')
        .select('id, student_id, assignment_id, assignment_submission_id, subject, score, max_score, letter_grade, notes, graded_at')
        .in('assignment_submission_id', submissionIds)
      const gradesBySubmission = new Map(((grades || []) as AssignmentGrade[]).map((grade) => [grade.assignment_submission_id, grade]))
      submissions = submissions.map((submission) => ({ ...submission, grade: gradesBySubmission.get(submission.id) || null }))
    }
  }

  return <AssignmentsClient initialAssignments={assignments} initialSubmissions={submissions} hasLinkedSchool={Boolean(schoolId)} />
}
