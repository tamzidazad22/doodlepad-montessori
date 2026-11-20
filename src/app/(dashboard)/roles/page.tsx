import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { normalizeModuleVisibility } from '@/lib/modules'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  consolidateSchoolUsers,
  type FamilyInput,
  type InvitationInput,
  type RoleUser,
  type StaffInput,
  type StudentInput,
} from '@/lib/roles-users'
import SchoolUsersClient from './SchoolUsersClient'

export default async function RolesPage(props: {
  searchParams?: Promise<{ tab?: string }> | { tab?: string }
} = {}) {
  const user = await getRequestUser()
  const role = getUserRole(user)

  if (!isOperatorRole(role)) {
    redirect(getRoleHomePath(role))
  }

  let users: RoleUser[] = []
  let schoolModel: string | null = null

  if (user) {
    try {
      const admin = createAdminClient()
      const { data: school } = await admin
        .from('schools')
        .select('id,module_visibility')
        .eq('operator_id', user.id)
        .maybeSingle()

      if (school) {
        const rawVisibility = school.module_visibility
        schoolModel = rawVisibility && typeof rawVisibility === 'object' && !Array.isArray(rawVisibility)
          ? normalizeModuleVisibility(rawVisibility).school_model ?? null
          : null
        const [staffRes, studentsRes, familiesRes, invitationsRes] = await Promise.all([
          admin
            .from('staff_members')
            .select('id,name,email,role,status,user_id,created_at')
            .eq('school_id', school.id)
            .order('created_at', { ascending: false }),
          admin.from('students').select('*').eq('school_id', school.id).order('last_name'),
          admin
            .from('families')
            .select('id,name,email,phone,user_id,status')
            .eq('school_id', school.id)
            .order('name'),
          admin
            .from('invitations')
            .select('id,email,role,token,created_at,emailed_at,accepted_at,revoked_at')
            .eq('school_id', school.id),
        ])

        users = consolidateSchoolUsers({
          operator: { id: user.id, email: user.email, name: null },
          staff: (staffRes.data ?? []) as StaffInput[],
          students: (studentsRes.data ?? []) as StudentInput[],
          families: (familiesRes.data ?? []) as FamilyInput[],
          invitations: (invitationsRes.data ?? []) as InvitationInput[],
        })
      } else {
        users = consolidateSchoolUsers({
          operator: { id: user.id, email: user.email, name: null },
        })
      }
    } catch {
      // A load failure degrades to just the operator so the workspace still renders.
      users = user
        ? consolidateSchoolUsers({ operator: { id: user.id, email: user.email, name: null } })
        : []
    }
  }

  const resolvedParams = props.searchParams ? await props.searchParams : undefined
  const defaultTab = resolvedParams?.tab === 'permissions' ? 'permissions' : 'users'

  return <SchoolUsersClient initialUsers={users} defaultTab={defaultTab} schoolModel={schoolModel} />
}
