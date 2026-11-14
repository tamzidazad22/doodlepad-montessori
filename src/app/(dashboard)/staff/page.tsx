import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import StaffTimesheetsClient from './StaffTimesheetsClient'
import type { StaffMember } from '@/lib/staff'
import { getRequestUser } from '@/lib/auth/request-user'
import type { SessionRecord } from '@/lib/timesheets'

export default async function StaffPage(props: {
  searchParams?: Promise<{ tab?: string }> | { tab?: string }
  compact?: boolean
} = {}) {
  const compact = props.compact ?? false
  const user = await getRequestUser()
  const role = getUserRole(user)

  if (role !== 'operator') {
    redirect(getRoleHomePath(role))
  }

  let staff: StaffMember[] = []
  const classNames: Record<string, string[]> = {}
  let sessions: SessionRecord[] = []

  if (user) {
    const admin = createAdminClient()
    const { data: school } = await admin.from('schools').select('id').eq('operator_id', user.id).maybeSingle()
    if (school) {
      const { data } = await admin
        .from('staff_members')
        .select('*')
        .eq('school_id', school.id)
        .order('created_at', { ascending: false })
      staff = (data || []) as StaffMember[]

      const { data: classes } = await admin
        .from('school_classes')
        .select('name,guide_ids')
        .eq('school_id', school.id)
        .eq('archived', false)
        .order('name')
      for (const c of classes || []) {
        for (const id of (c.guide_ids || []) as string[]) {
          ;(classNames[id] ||= []).push(c.name as string)
        }
      }

      // Fetch sessions for timesheet derivation
      const { data: sessionRows } = await admin
        .from('learning_sessions')
        .select('id,class_id,activity_snapshot,guide_ids,starts_at,ends_at,status')
        .eq('school_id', school.id)
        .order('starts_at', { ascending: false })
        .limit(300)
      sessions = (sessionRows || []) as SessionRecord[]
    }
  }

  const resolvedParams = props.searchParams ? await props.searchParams : undefined
  const defaultTab = resolvedParams?.tab === 'timesheets' ? 'timesheets' : 'roster'

  return (
    <StaffTimesheetsClient
      compact={compact}
      initialStaff={staff}
      classNames={classNames}
      initialSessions={sessions}
      defaultTab={defaultTab}
    />
  )
}
