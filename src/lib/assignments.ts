import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import type { UserRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'

export type Assignment = {
  id: string
  school_id: string
  title: string
  subject: string
  instructions: string
  grade_levels: string[] | null
  due_date: string | null
  status: 'draft' | 'published' | 'archived'
  created_by: string | null
  created_at: string
  updated_at: string | null
}

export type AssignmentSubmission = {
  id: string
  assignment_id: string
  student_id: string
  school_id: string
  response: string
  status: 'submitted' | 'reviewed' | 'returned'
  feedback: string | null
  submitted_at: string
  reviewed_at: string | null
  reviewed_by: string | null
}

export type AssignmentGrade = {
  id: string
  student_id: string
  assignment_id: string | null
  assignment_submission_id: string | null
  subject: string
  score: number | null
  max_score: number | null
  letter_grade: string | null
  notes: string | null
  graded_at: string | null
}

export async function getSchoolIdForAssignmentUser(user: User | null, role: UserRole) {
  return getSchoolIdForTeachingUser(user, role)
}

export async function getAssignmentsForSchool(schoolId: string | null, options?: { publishedOnly?: boolean }) {
  if (!schoolId) return [] as Assignment[]

  const admin = createAdminClient()
  let query = admin
    .from('assignments')
    .select('*')
    .eq('school_id', schoolId)
    .order('due_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false })

  if (options?.publishedOnly) {
    query = query.eq('status', 'published')
  }

  const { data, error } = await query
  if (error) return []
  return (data || []) as Assignment[]
}

export function assignmentMatchesGrade(assignment: Assignment, gradeLevel?: string | null) {
  if (!assignment.grade_levels || assignment.grade_levels.length === 0 || !gradeLevel) return true
  return assignment.grade_levels.includes(gradeLevel)
}
