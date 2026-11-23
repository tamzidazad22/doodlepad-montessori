import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'

export type AssignmentRow = {
  id: string
  school_id: string
  class_id: string | null
  session_id: string | null
  title: string
  subject: string
  instructions: string
  objectives: string[]
  submission_types: string[]
  grading_type: 'mastery' | 'points' | 'complete'
  points: number
  due_date: string | null
  status: 'draft' | 'published' | 'archived'
  quiz_data: unknown[]
  created_by: string | null
  created_at: string
  updated_at: string
}

export type SubmissionRow = {
  id: string
  assignment_id: string
  student_id: string
  school_id: string
  submission_type: string
  response: string
  attachments: unknown[]
  quiz_answers: Record<string, unknown>
  status: 'submitted' | 'reviewed' | 'revision_requested'
  score: number | null
  mastery_rating: number | null
  feedback: string | null
  revision_note: string | null
  submitted_at: string
  reviewed_at: string | null
  reviewed_by: string | null
}

export type CreateAssignmentPayload = {
  school_id: string
  class_id?: string | null
  session_id?: string | null
  title: string
  subject?: string
  instructions?: string
  objectives?: string[]
  submission_types?: string[]
  grading_type?: 'mastery' | 'points' | 'complete'
  points?: number
  due_date?: string | null
  status?: 'draft' | 'published' | 'archived'
  quiz_data?: unknown[]
  created_by?: string | null
}

export type CreateSubmissionPayload = {
  assignment_id: string
  student_id: string
  school_id: string
  submission_type?: string
  response?: string
  attachments?: unknown[]
  quiz_answers?: Record<string, unknown>
}

export type GradeSubmissionPayload = {
  status: 'reviewed' | 'revision_requested'
  score?: number | null
  mastery_rating?: number | null
  feedback?: string | null
  revision_note?: string | null
  reviewed_by: string
}

export async function fetchAssignments(
  db: SupabaseClient,
  schoolId: string,
  opts?: { classId?: string | null; sessionId?: string | null; status?: string | null },
): Promise<AssignmentRow[]> {
  let q = db.from('assignments').select('*').eq('school_id', schoolId)
  if (opts?.classId) q = q.eq('class_id', opts.classId)
  if (opts?.sessionId) q = q.eq('session_id', opts.sessionId)
  if (opts?.status) q = q.eq('status', opts.status)
  const { data, error } = await q.order('created_at', { ascending: false })
  if (error) throw new Error('Assignments could not be loaded.')
  return (data ?? []) as AssignmentRow[]
}

export async function fetchAssignment(
  db: SupabaseClient,
  schoolId: string,
  id: string,
): Promise<AssignmentRow | null> {
  const { data, error } = await db
    .from('assignments')
    .select('*')
    .eq('school_id', schoolId)
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error('Assignment could not be loaded.')
  return data as AssignmentRow | null
}

export async function createAssignment(
  db: SupabaseClient,
  payload: CreateAssignmentPayload,
): Promise<AssignmentRow> {
  const { data, error } = await db
    .from('assignments')
    .insert(payload)
    .select()
    .single()
  if (error) throw new Error('Assignment could not be saved.')
  return data as AssignmentRow
}

export async function updateAssignment(
  db: SupabaseClient,
  schoolId: string,
  id: string,
  patch: Partial<CreateAssignmentPayload>,
): Promise<AssignmentRow> {
  const { data, error } = await db
    .from('assignments')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('school_id', schoolId)
    .eq('id', id)
    .select()
    .single()
  if (error) throw new Error('Assignment could not be updated.')
  return data as AssignmentRow
}

export async function fetchSubmissions(
  db: SupabaseClient,
  schoolId: string,
  assignmentId: string,
): Promise<SubmissionRow[]> {
  const { data, error } = await db
    .from('assignment_submissions')
    .select('*')
    .eq('school_id', schoolId)
    .eq('assignment_id', assignmentId)
    .order('submitted_at', { ascending: false })
  if (error) throw new Error('Submissions could not be loaded.')
  return (data ?? []) as SubmissionRow[]
}

export async function fetchStudentSubmission(
  db: SupabaseClient,
  schoolId: string,
  assignmentId: string,
  studentId: string,
): Promise<SubmissionRow | null> {
  const { data, error } = await db
    .from('assignment_submissions')
    .select('*')
    .eq('school_id', schoolId)
    .eq('assignment_id', assignmentId)
    .eq('student_id', studentId)
    .maybeSingle()
  if (error) throw new Error('Submission could not be loaded.')
  return data as SubmissionRow | null
}

export async function createSubmission(
  db: SupabaseClient,
  payload: CreateSubmissionPayload,
): Promise<SubmissionRow> {
  const { data, error } = await db
    .from('assignment_submissions')
    .upsert(payload, { onConflict: 'assignment_id,student_id' })
    .select()
    .single()
  if (error) throw new Error('Submission could not be saved.')
  return data as SubmissionRow
}

export async function gradeSubmission(
  db: SupabaseClient,
  schoolId: string,
  submissionId: string,
  grade: GradeSubmissionPayload,
): Promise<SubmissionRow> {
  const { data, error } = await db
    .from('assignment_submissions')
    .update({ ...grade, reviewed_at: new Date().toISOString() })
    .eq('school_id', schoolId)
    .eq('id', submissionId)
    .select()
    .single()
  if (error) throw new Error('Submission could not be graded.')
  return data as SubmissionRow
}
