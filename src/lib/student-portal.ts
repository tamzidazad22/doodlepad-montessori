import { createAdminClient } from '@/lib/supabase/admin'

export type StudentProfile = {
  id: string
  school_id: string
  first_name: string
  last_name: string
  grade_level: string | null
  parent_email: string | null
}

/** The learner record for a signed-in student account, found through the school's link. */
export async function getStudentProfile(userId?: string | null) {
  if (!userId) return null
  const admin = createAdminClient()
  const { data: account, error: accountError } = await admin
    .from('student_accounts')
    .select('student_id')
    .eq('user_id', userId)
    .maybeSingle()
  if (accountError || !account) return null

  const { data, error } = await admin
    .from('students')
    .select('id, school_id, first_name, last_name, grade_level, parent_email')
    .eq('id', account.student_id)
    .eq('status', 'active')
    .maybeSingle()
  if (error || !data?.school_id) return null
  return data as StudentProfile
}
