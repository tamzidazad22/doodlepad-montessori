import { PortalPage } from '@/components/portal/PortalPage'
import { getParentBase } from '@/lib/parent-portal-server'
import { pickChild } from '@/lib/parent-view'
import { type DailyFeedEntry } from '@/lib/daily-feed'
import ParentFeedClient from './ParentFeedClient'

export default async function ParentDailyFeedPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string; date?: string }>
}) {
  const { child: childParam, date: dateParam } = await searchParams
  const base = await getParentBase()
  const selectedChildId = pickChild(childParam, base.children)
  const now = new Date()
  const todayStr = dateParam || now.toISOString().slice(0, 10)

  const childIds = base.children.map((c) => c.id)

  // Load today's check-in attendance records for active arrival time
  const arrivalTimes: Record<string, { check_in_at: string | null; check_out_at: string | null }> = {}
  if (childIds.length > 0) {
    try {
      const { data: attRows } = await base.admin
        .from('attendance')
        .select('student_id, date, status, check_in_at, check_out_at')
        .in('student_id', childIds)
        .eq('date', todayStr)

      for (const row of attRows || []) {
        arrivalTimes[row.student_id] = {
          check_in_at: row.check_in_at || null,
          check_out_at: row.check_out_at || null,
        }
      }
    } catch {
      // Attendance is non-blocking
    }
  }

  // Load feed entries
  let initialEntries: DailyFeedEntry[] = []
  if (base.schoolIds.length > 0) {
    try {
      const { data: feedRows, error } = await base.admin
        .from('daily_feed_entries')
        .select('*')
        .in('school_id', base.schoolIds)
        .order('timestamp', { ascending: false })
        .limit(200)

      if (!error && feedRows) {
        initialEntries = feedRows as DailyFeedEntry[]
      }
    } catch {
      // Table fallback
    }
  }

  return (
    <PortalPage
      school={{ name: base.school.name, logoUrl: base.school.logoUrl }}
      title="Daily Moments & Feed"
      subtitle="Live classroom activities, meals, rest logs, and photos from your child's guide."
    >
      <ParentFeedClient
        childrenList={base.children}
        selectedChildId={selectedChildId}
        arrivalTimes={arrivalTimes}
        initialEntries={initialEntries}
        initialDate={todayStr}
      />
    </PortalPage>
  )
}
