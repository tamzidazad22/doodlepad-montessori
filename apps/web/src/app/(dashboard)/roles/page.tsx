import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { normalizeModuleVisibility } from '@/lib/modules'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  consolidateSchoolUsers,
  type FamilyInput,
  type InvitationInput,
  type OperatorInput,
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
      let school: { id: string; operator_id?: string | null; module_visibility: unknown } | null = null
      const { data: ownedSchool } = await admin
        .from('schools')
        .select('id,operator_id,module_visibility')
        .eq('operator_id', user.id)
        .maybeSingle()

      if (ownedSchool) {
        school = ownedSchool
      } else {
        const { data: membership } = await admin
          .from('school_operators')
          .select('school_id')
          .eq('user_id', user.id)
          .eq('status', 'active')
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle()
        if (membership?.school_id) {
          const { data: memberSchool } = await admin
            .from('schools')
            .select('id,operator_id,module_visibility')
            .eq('id', membership.school_id)
            .maybeSingle()
          school = memberSchool
        }
      }

      if (school) {
        const rawVisibility = school.module_visibility
        schoolModel = rawVisibility && typeof rawVisibility === 'object' && !Array.isArray(rawVisibility)
          ? normalizeModuleVisibility(rawVisibility).school_model ?? null
          : null
        const [staffRes, studentsRes, familiesRes, invitationsRes, operatorsRes] = await Promise.all([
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
          admin
            .from('school_operators')
            .select('id,name,email,role,status,user_id,created_at')
            .eq('school_id', school.id)
            .order('created_at', { ascending: true }),
        ])

        let ownerEmail: string | null | undefined = user.email
        const ownerId = school.operator_id || user.id
        if (school.operator_id && school.operator_id !== user.id) {
          const { data: ownerUser } = await admin.auth.admin
            .getUserById(school.operator_id)
            .catch(() => ({ data: { user: null } }))
          ownerEmail = ownerUser?.user?.email ?? null
        }

        users = consolidateSchoolUsers({
          operator: { id: ownerId, email: ownerEmail, name: null },
          operators: (operatorsRes.data ?? []) as OperatorInput[],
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
