import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  addDays,
  buildMonth,
  buildWeek,
  isDateString,
  mondayOf,
  todayIn,
  type CalendarSession,
} from '@/lib/week-calendar'
import { DEFAULT_TIME_ZONE, isValidTimeZone } from '@/lib/school-settings'

/**
 * The time zone the school works in: its setting, or (until the settings migration is applied)
 * the zone its latest session was scheduled in, or the default.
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

/**
 * Loads one school's sessions for the week containing `weekParam` (default: this week).
 * `admin` must be the service-role client: learning tables are not readable by users directly.
 */
export async function loadSchoolWeek(
  admin: SupabaseClient,
  schoolId: string,
  weekParam: string | undefined,
  /** Limit the week to these classes, for a teacher. Leave out for the whole school. */
  onlyClassIds?: string[],
  /** Show one class, or one teacher's sessions. Ids come from our own lists, never trusted as-is. */
  filter?: { classId?: string; teacherId?: string },
  options?: { view?: 'week' | 'month'; monthParam?: string },
) {
  const timeZone = await getSchoolTimeZone(admin, schoolId)
  const today = todayIn(timeZone)
  const weekStart = mondayOf(isDateString(weekParam) ? weekParam : today)

  const isMonth = options?.view === 'month'
  const activeMonthDate = isDateString(options?.monthParam)
    ? options.monthParam
    : isDateString(weekParam)
      ? weekParam
      : today
  const [mYear, mMonth] = activeMonthDate.slice(0, 7).split('-').map(Number)
  const monthStart = `${mYear}-${String(mMonth).padStart(2, '0')}-01`
  const lastDayOfMonth = new Date(Date.UTC(mYear, mMonth, 0)).getUTCDate()
  const monthEnd = `${mYear}-${String(mMonth).padStart(2, '0')}-${String(lastDayOfMonth).padStart(2, '0')}`

  let query = admin
    .from('learning_sessions')
    .select('id,class_id,activity_snapshot,guide_ids,starts_at,ends_at,status')
    .eq('school_id', schoolId)
    .in('status', ['planned', 'completed'])
  if (onlyClassIds) query = query.in('class_id', onlyClassIds)
  if (filter?.classId) query = query.eq('class_id', filter.classId)
  if (filter?.teacherId) query = query.contains('guide_ids', [filter.teacherId])

  const fetchStart = isMonth
    ? `${addDays(mondayOf(monthStart), -2)}T00:00:00Z`
    : `${addDays(weekStart, -1)}T00:00:00Z`
  const fetchEnd = isMonth
    ? `${addDays(monthEnd, 8)}T00:00:00Z`
    : `${addDays(weekStart, 8)}T00:00:00Z`

  const sessions = await query
    .gte('starts_at', fetchStart)
    .lt('starts_at', fetchEnd)
    .order('starts_at')
  const rows = sessions.data ?? []
  const classIds = [...new Set(rows.map((s) => s.class_id as string))]
  const teacherIds = [...new Set(rows.flatMap((s) => (s.guide_ids ?? []) as string[]))]
  const [classes, teachers] = await Promise.all([
    classIds.length
      ? admin.from('school_classes').select('id,name').eq('school_id', schoolId).in('id', classIds)
      : { data: [], error: null },
    teacherIds.length
      ? admin.from('staff_members').select('id,name,email').eq('school_id', schoolId).in('id', teacherIds)
      : { data: [], error: null },
  ])
  const className = new Map((classes.data ?? []).map((c) => [c.id as string, c.name as string]))
  const teacherName = new Map(
    (teachers.data ?? []).map((g) => [g.id as string, (g.name as string) || (g.email as string)]),
  )
  const calendarSessions: CalendarSession[] = rows.map((s) => ({
    id: s.id as string,
    className: className.get(s.class_id as string) ?? 'Class',
    title: (s.activity_snapshot?.title as string) || 'Session',
    teachers: ((s.guide_ids ?? []) as string[]).map((id) => teacherName.get(id)).filter(Boolean) as string[],
    startsAt: s.starts_at as string,
    endsAt: s.ends_at as string,
    status: s.status as 'planned' | 'completed',
  }))
  return {
    timeZone,
    today,
    week: buildWeek(weekStart, calendarSessions, timeZone),
    month: buildMonth(activeMonthDate, calendarSessions, timeZone, today),
    failed: Boolean(sessions.error || classes.error || teachers.error),
  }
}
