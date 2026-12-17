import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import StaffTimesheetsClient from './StaffTimesheetsClient'
import type { StaffMember } from '@/lib/staff'
import { getRequestUser } from '@/lib/auth/request-user'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { detectArchetype, normalizeModuleVisibility, type SchoolArchetype } from '@/lib/modules'
import type { SessionRecord } from '@/lib/timesheets'

export default async function StaffPage(props: {
  searchParams?: Promise<{ tab?: string; record?: string }> | { tab?: string; record?: string }
  compact?: boolean
} = {}) {
  const compact = props.compact ?? false
  const user = await getRequestUser()
  const role = getUserRole(user)

  if (!isOperatorRole(role) && role !== 'teacher_guide') {
    redirect(getRoleHomePath(role))
  }

  let schoolModel: SchoolArchetype = 'custom'
  let schoolTimeZone = 'America/New_York'
  let staff: StaffMember[] = []
  const classNames: Record<string, string[]> = {}
  let sessions: SessionRecord[] = []
  let openEntries: Array<{ id: string; staff_member_id?: string; clock_in_at?: string; clock_out_at?: string | null }> = []

  if (user) {
    const admin = createAdminClient()
    const { schoolId } = await getPrimarySchoolContextForUser(user, role)
    let school: { id: string; module_visibility?: unknown; time_zone?: string | null } | null = null
    if (schoolId) {
      const { data } = await admin.from('schools').select('id,module_visibility,time_zone').eq('id', schoolId).maybeSingle()
      school = data
    }
    if (!school) {
      const { data } = await admin.from('schools').select('id,module_visibility,time_zone').eq('operator_id', user.id).maybeSingle()
      school = data
    }
    if (school) {
      schoolTimeZone = (school.time_zone as string | null) || schoolTimeZone
      schoolModel = detectArchetype(normalizeModuleVisibility(school.module_visibility))
      const [staffRes, classesRes, sessionRowsRes, openEntriesRes] = await Promise.all([
        admin
          .from('staff_members')
          .select('*')
          .eq('school_id', school.id)
          .order('created_at', { ascending: false }),
        admin
          .from('school_classes')
          .select('name,guide_ids')
          .eq('school_id', school.id)
          .eq('archived', false)
          .order('name'),
        admin
          .from('learning_sessions')
          .select('id,class_id,activity_snapshot,guide_ids,starts_at,ends_at,status')
          .eq('school_id', school.id)
          .order('starts_at', { ascending: false })
          .limit(300),
        admin
          .from('staff_time_entries')
          .select('id,staff_member_id,clock_in_at,clock_out_at')
          .eq('school_id', school.id)
          .is('clock_out_at', null),
      ])

      staff = (staffRes.data || []) as StaffMember[]
      if (role === 'teacher_guide' && user) {
        const userEmail = user.email?.toLowerCase().trim()
        const matched = staff.filter(
          (s) => (s.user_id && s.user_id === user.id) || (userEmail && s.email?.toLowerCase().trim() === userEmail)
        )
        if (matched.length > 0) {
          staff = matched
        }
      }
      const classes = classesRes.data || []
      for (const c of classes) {
        for (const id of (c.guide_ids || []) as string[]) {
          ;(classNames[id] ||= []).push(c.name as string)
        }
      }
      sessions = (sessionRowsRes.data || []) as SessionRecord[]
      openEntries = (openEntriesRes.data || []) as Array<{ id: string; staff_member_id?: string; clock_in_at?: string; clock_out_at?: string | null }>
    }
  }

  const resolvedParams = props.searchParams ? await props.searchParams : undefined
  const isTeacher = role === 'teacher_guide'
  const defaultTab = isTeacher ? 'timesheets' : (resolvedParams?.tab === 'timesheets' ? 'timesheets' : 'roster')

  return (
    <StaffTimesheetsClient
      compact={compact}
      initialStaff={staff}
      classNames={classNames}
      initialSessions={sessions}
      initialOpenEntries={openEntries}
      defaultTab={defaultTab}
      linkedRecordId={resolvedParams?.record}
      schoolModel={schoolModel}
      schoolTimeZone={schoolTimeZone}
      isTeacher={isTeacher}
    />
  )
}
