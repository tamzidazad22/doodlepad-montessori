import { createAdminClient } from '@/lib/supabase/admin'

export type Course = {
  id: string
  school_id: string
  title: string
  subject: string
  description: string | null
  grade_levels: string[] | null
  instructor: string | null
  status: 'active' | 'draft' | 'archived'
  created_by: string | null
  created_at: string
  updated_at: string | null
}

export type Quiz = {
  id: string
  school_id: string
  course_id: string | null
  title: string
  kind: 'quiz' | 'exam'
  description: string | null
  instructions: string | null
  grade_levels: string[] | null
  due_date: string | null
  max_score: number | null
  status: 'draft' | 'published' | 'archived'
  created_by: string | null
  created_at: string
  updated_at: string | null
  courses?: { title: string; subject: string } | null
}

export function recordMatchesGrade(record: { grade_levels?: string[] | null }, gradeLevel?: string | null) {
  if (!record.grade_levels || record.grade_levels.length === 0 || !gradeLevel) return true
  return record.grade_levels.includes(gradeLevel)
}

export async function getCoursesForSchool(schoolId: string | null, options?: { activeOnly?: boolean }) {
  if (!schoolId) return [] as Course[]
  const admin = createAdminClient()
  let query = admin.from('courses').select('*').eq('school_id', schoolId).order('created_at', { ascending: false })
  if (options?.activeOnly) query = query.eq('status', 'active')
  const { data, error } = await query
  if (error) return []
  return (data || []) as Course[]
}

export async function getQuizzesForSchool(schoolId: string | null, options?: { publishedOnly?: boolean }) {
  if (!schoolId) return [] as Quiz[]
  const admin = createAdminClient()
  let query = admin
    .from('quizzes')
    .select('*, courses(title, subject)')
    .eq('school_id', schoolId)
    .order('due_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false })
  if (options?.publishedOnly) query = query.eq('status', 'published')
  const { data, error } = await query
  if (error) return []
  return (data || []) as Quiz[]
}
