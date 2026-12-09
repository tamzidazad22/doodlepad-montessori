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

export async function getCoursesForSchool(schoolId: string | null, options?: { activeOnly?: boolean }) {
  if (!schoolId) return [] as Course[]
  const admin = createAdminClient()
  let query = admin.from('courses').select('*').eq('school_id', schoolId).order('created_at', { ascending: false })
  if (options?.activeOnly) query = query.eq('status', 'active')
  const { data, error } = await query
  if (error) return []
  return (data || []) as Course[]
}
