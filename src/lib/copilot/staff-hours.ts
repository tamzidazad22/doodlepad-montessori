import type { createAdminClient } from '@/lib/supabase/admin'
import type { StaffWeeklyHours } from '@/lib/copilot/tools'

/**
 * Security: `admin` bypasses RLS, so every query here must be scoped by `schoolId`.
 */
export async function getStaffWeeklyHours(
  admin: ReturnType<typeof createAdminClient>,
  schoolId: string,
): Promise<{ weekLabel: string; staff: StaffWeeklyHours[] }> {
  const now = new Date()
  const dayOfWeek = (now.getUTCDay() + 6) % 7 // days since Monday
  const weekStart = new Date(now)
  weekStart.setUTCDate(now.getUTCDate() - dayOfWeek)
  weekStart.setUTCHours(0, 0, 0, 0)
  const weekEnd = new Date(weekStart)
  weekEnd.setUTCDate(weekStart.getUTCDate() + 7)

  const [sessionsRes, staffRes] = await Promise.all([
    admin
      .from('learning_sessions')
      .select('starts_at, ends_at, guide_ids, status')
      .eq('school_id', schoolId)
      .gte('starts_at', weekStart.toISOString())
      .lt('starts_at', weekEnd.toISOString()),
    admin.from('staff_members').select('user_id, name, email').eq('school_id', schoolId),
  ])

  const staffByUserId = new Map(
    (staffRes.data || []).map((m: any) => [m.user_id, m.name || m.email || 'Staff member']),
  )
  const hoursByGuide = new Map<string, number>()
  for (const session of sessionsRes.data || []) {
    if (session.status === 'cancelled') continue
    const start = Date.parse(session.starts_at)
    const end = Date.parse(session.ends_at)
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue
    const hours = (end - start) / 3600000
    for (const guideId of (session.guide_ids || []) as string[]) {
      hoursByGuide.set(guideId, (hoursByGuide.get(guideId) || 0) + hours)
    }
  }

  const staffWeeklyHours: StaffWeeklyHours[] = [...hoursByGuide.entries()]
    .map(([guideId, hours]) => ({
      staffId: guideId,
      name: staffByUserId.get(guideId) || 'Staff member',
      role: 'Teacher-Guide',
      hours: Math.round(hours * 100) / 100,
    }))
    .sort((a, b) => b.hours - a.hours)

  const weekLabel = `the week of ${weekStart.toISOString().slice(0, 10)}`
  return { weekLabel, staff: staffWeeklyHours }
}
