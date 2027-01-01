import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { DEFAULT_TIME_ZONE, isValidTimeZone } from '@/lib/school-settings'

/**
 * The time zone the school works in: its setting, or (for schools that never saved one) the zone
 * recorded on its latest legacy learning session, or the default.
 */
export async function getSchoolTimeZone(admin: SupabaseClient, schoolId: string) {
  const school = await admin.from('schools').select('time_zone').eq('id', schoolId).maybeSingle()
  const configured = school.data?.time_zone
  if (isValidTimeZone(configured)) return configured
  const latest = await admin
    .from('learning_sessions')
    .select('timezone')
    .eq('school_id', schoolId)
    .order('starts_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  return isValidTimeZone(latest.data?.timezone) ? (latest.data?.timezone as string) : DEFAULT_TIME_ZONE
}
