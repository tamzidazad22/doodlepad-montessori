import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { PortalPage } from '@/components/portal/PortalPage'
import { getParentBase } from '@/lib/parent-portal-server'
import { pickChild } from '@/lib/parent-view'
import { loadParentFeedEntries } from '@/lib/parent-feed-server'
import ParentFeedClient from './ParentFeedClient'

export default async function ParentDailyFeedPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string; date?: string }>
}) {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()

  if (!user) redirect('/login')

  const role = getUserRole(user)

  if (role === 'teacher_guide') {
    const workspace = await getTeacherWorkspace(user).catch(() => null)
    if (workspace && workspace.classes.length > 0) {
      redirect(`/classes/${workspace.classes[0].id}/daily-feed`)
    }
    redirect('/classes')
  }

  if (isOperatorRole(role)) {
    redirect('/classes')
  }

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

  const initialEntries = await loadParentFeedEntries(base.admin, base.children, { date: todayStr }).catch(() => [])

  return (
    <PortalPage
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
