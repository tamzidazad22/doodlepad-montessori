import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { isExpired } from '@/lib/announcements'
import { isAdmitted, isMissingColumn } from '@/lib/admission-access'
import { getInMemoryStudentMode } from '@/lib/student-work-revisions'

export type StudentProfile = {
  id: string
  school_id: string
  first_name: string
  last_name: string
  grade_level: string | null
  parent_email: string | null
  date_of_birth?: string | null
  interface_mode?: 'young_learner' | 'standard' | null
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

  const query = (columns: string) =>
    admin.from('students').select(columns).eq('id', account.student_id).eq('status', 'active').maybeSingle()
  const base = 'id, school_id, first_name, last_name, grade_level, parent_email'
  let result = await query(`${base}, admission_status`)
  if (isMissingColumn(result.error)) result = await query(base)
  const data = result.data as unknown as (StudentProfile & { admission_status?: unknown }) | null
  if (result.error || !data?.school_id) return null
  // A child who has not completed admission cannot use the student portal.
  if (!isAdmitted(data)) return null
  const inMemMode = getInMemoryStudentMode(data.id)
  return {
    ...data,
    ...(inMemMode ? { interface_mode: inMemMode } : {}),
  } as StudentProfile
}

/** Announcements a student sees: school-wide ones for everyone or for students. Class notes go to families. */
export async function loadStudentAnnouncements(admin: SupabaseClient, schoolId: string, limit = 30) {
  const { data } = await admin
    .from('announcements')
    .select('*')
    .eq('school_id', schoolId)
    .in('audience', ['all', 'students'])
    .is('class_id', null)
    .order('is_pinned', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit)
  return (data || []).filter((a) => !isExpired(a))
}
