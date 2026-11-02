import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import StaffClient from './StaffClient'
import type { StaffMember } from '@/lib/staff'

export default async function StaffPage({
  compact = false,
}: {
  compact?: boolean
} = {}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'operator') {
    redirect(getRoleHomePath(role))
  }

  let staff: StaffMember[] = []
  const classNames: Record<string, string[]> = {}
  if (user) {
    const admin = createAdminClient()
    const { data: school } = await admin.from('schools').select('id').eq('operator_id', user.id).maybeSingle()
    if (school) {
      const { data } = await admin.from('staff_members').select('*').eq('school_id', school.id).order('created_at', { ascending: false })
      staff = (data || []) as StaffMember[]
      const { data: classes } = await admin
        .from('school_classes')
        .select('name,guide_ids')
        .eq('school_id', school.id)
        .eq('archived', false)
        .order('name')
      for (const c of classes || [])
        for (const id of (c.guide_ids || []) as string[]) (classNames[id] ||= []).push(c.name as string)
    }
  }

  return <StaffClient compact={compact} initialStaff={staff} classNames={classNames} />
}
