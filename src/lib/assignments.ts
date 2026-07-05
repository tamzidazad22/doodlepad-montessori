import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import type { UserRole } from '@/lib/auth/roles'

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

function getMetadataSchoolId(user: User | null) {
  const appSchoolId = user?.app_metadata?.school_id
  const userSchoolId = user?.user_metadata?.school_id
  return typeof appSchoolId === 'string' ? appSchoolId : typeof userSchoolId === 'string' ? userSchoolId : null
}

export async function getSchoolIdForAssignmentUser(user: User | null, role: UserRole) {
  if (!user) return null

  const admin = createAdminClient()

  if (role === 'operator') {
    const { data: school } = await admin.from('schools').select('id').eq('operator_id', user.id).maybeSingle()
    return school?.id || null
  }

  if (role === 'teacher_guide') {
    return getMetadataSchoolId(user)
  }

  return null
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
