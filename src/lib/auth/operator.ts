import 'server-only'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'

type Failure = { error: string; status: number }

export type FamilyRecord = {
  id: string
  school_id: string
  name: string
  email: string
  phone: string | null
  user_id: string | null
  status: 'active' | 'inactive'
}

export async function findActiveOperatorSchoolId(
  userId: string,
  adminClient?: any,
  preferredSchoolId?: string | null,
) {
  const admin = adminClient || createAdminClient()

  if (preferredSchoolId) {
    const { data: preferredOwned, error: preferredOwnedError } = await admin
      .from('schools')
      .select('id')
      .eq('operator_id', userId)
      .eq('id', preferredSchoolId)
      .maybeSingle()
    if (preferredOwnedError) return { schoolId: null, error: preferredOwnedError }
    if (preferredOwned) return { schoolId: preferredSchoolId, error: null }

    const { data: preferredMembership, error: preferredMembershipError } = await admin
      .from('school_operators')
      .select('school_id')
      .eq('user_id', userId)
      .eq('school_id', preferredSchoolId)
      .eq('status', 'active')
      .maybeSingle()
    if (preferredMembershipError) return { schoolId: null, error: preferredMembershipError }
    if (preferredMembership) return { schoolId: preferredSchoolId, error: null }
  }

  const { data: ownedSchool, error: ownedError } = await admin
    .from('schools')
    .select('id')
    .eq('operator_id', userId)
    .maybeSingle()
  if (ownedError) return { schoolId: null, error: ownedError }
  if (ownedSchool) return { schoolId: ownedSchool.id as string, error: null }

  const { data: membership, error: membershipError } = await admin
    .from('school_operators')
    .select('school_id')
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('created_at', { ascending: true })
    .maybeSingle()
  if (membershipError || !membership) {
    return { schoolId: null, error: membershipError }
  }

  const { data: memberSchool, error: schoolError } = await admin
    .from('schools')
    .select('id')
    .eq('id', membership.school_id)
    .maybeSingle()
  return { schoolId: (memberSchool?.id as string | undefined) ?? null, error: schoolError }
}

export async function getOperatorSchoolIds(userId: string, adminClient?: any): Promise<string[]> {
  const admin = adminClient || createAdminClient()
  const [ownedSchools, memberships] = await Promise.all([
    admin.from('schools').select('id').eq('operator_id', userId),
    admin
      .from('school_operators')
      .select('school_id')
      .eq('user_id', userId)
      .eq('status', 'active')
      .order('created_at', { ascending: true }),
  ])
  return Array.from(
    new Set(
      [
        ...(ownedSchools.data ?? []).map((s: { id: string }) => s.id),
        ...(memberships.data ?? []).map((m: { school_id: string }) => m.school_id),
      ].filter(Boolean),
    ),
  )
}

/** The signed-in operator and their school, for routes only operators may call. */
export async function requireOperatorSchool(): Promise<
  { user: User; schoolId: string } | Failure
> {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) return { error: 'Sign in to continue.', status: 401 }
  const role = getUserRole(user)
  if (!isOperatorRole(role)) return { error: 'Only school operators can do this.', status: 403 }
  const { schoolId } = await getPrimarySchoolContextForUser(user, role)
  if (schoolId) return { user, schoolId }
  const preferred = (user.app_metadata?.school_id as string) || null
  const fallback = await findActiveOperatorSchoolId(user.id, null, preferred)
  if (fallback.error) return { error: 'Your school could not be loaded.', status: 503 }
  if (!fallback.schoolId) return { error: 'Set up your school first.', status: 403 }
  return { user, schoolId: fallback.schoolId }
}

/**
 * Who may manage a family: the operator of its school, or the parent who joined it.
 * `actor` tells the route which of the two is calling, because parents may do less.
 */
export async function requireFamilyManager(familyId: string): Promise<
  { user: User; actor: 'operator' | 'parent'; family: FamilyRecord } | Failure
> {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) return { error: 'Sign in to continue.', status: 401 }
  const admin = createAdminClient()
  const { data: family, error } = await admin
    .from('families')
    .select('id,school_id,name,email,phone,user_id,status')
    .eq('id', familyId)
    .maybeSingle()
  if (error) return { error: 'The family could not be loaded.', status: 503 }
  if (!family) return { error: 'Family not found.', status: 404 }
  const role = getUserRole(user)
  if (isOperatorRole(role)) {
    const [{ data: ownedSchool }, { data: membership }] = await Promise.all([
      admin
        .from('schools')
        .select('id')
        .eq('id', family.school_id)
        .eq('operator_id', user.id)
        .maybeSingle(),
      admin
        .from('school_operators')
        .select('id')
        .eq('school_id', family.school_id)
        .eq('user_id', user.id)
        .eq('status', 'active')
        .maybeSingle(),
    ])
    if (ownedSchool || membership) return { user, actor: 'operator', family: family as FamilyRecord }
  } else if (role === 'parent' && family.user_id === user.id && family.status === 'active') {
    return { user, actor: 'parent', family: family as FamilyRecord }
  }
  return { error: 'You cannot manage this family.', status: 403 }
}

/** Manager of the family a child belongs to. Returns the child's school and first name too. */
export async function requireStudentManager(studentId: string): Promise<
  | { user: User; schoolId: string; firstName: string; familyId: string }
  | Failure
> {
  const admin = createAdminClient()
  const { data: student, error } = await admin
    .from('students')
    .select('id,school_id,first_name,family_id,status')
    .eq('id', studentId)
    .maybeSingle()
  if (error) return { error: 'The student could not be loaded.', status: 503 }
  if (!student || !student.family_id) return { error: 'Student not found.', status: 404 }
  const access = await requireFamilyManager(student.family_id as string)
  if ('error' in access) return access
  if (access.actor === 'parent' && student.status !== 'active')
    return { error: 'You cannot manage this student.', status: 403 }
  return {
    user: access.user,
    schoolId: student.school_id as string,
    firstName: student.first_name as string,
    familyId: student.family_id as string,
  }
}

/** Teacher or operator — both may manage assignments. */
export async function requireTeacherOrOperatorSchool(): Promise<
  { user: User; schoolId: string; role: string; isOperator: boolean; isTeacher: boolean } | Failure
> {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) return { error: 'Sign in to continue.', status: 401 }
  const role = getUserRole(user)
  if (isOperatorRole(role)) {
    const { schoolId } = await getPrimarySchoolContextForUser(user, role)
    if (schoolId) return { user, schoolId, role, isOperator: true, isTeacher: false }
    const preferred = (user.app_metadata?.school_id as string) || null
    const fallback = await findActiveOperatorSchoolId(user.id, null, preferred)
    if (fallback.error) return { error: 'Your school could not be loaded.', status: 503 }
    if (!fallback.schoolId) return { error: 'Set up your school first.', status: 403 }
    return { user, schoolId: fallback.schoolId, role, isOperator: true, isTeacher: false }
  }
  if (role === 'teacher_guide') {
    try {
      const workspace = await getTeacherWorkspace(user)
      if (!workspace?.schoolId) return { error: 'Your school could not be loaded.', status: 403 }
      return { user, schoolId: workspace.schoolId, role, isOperator: false, isTeacher: true }
    } catch {
      return { error: 'Your school could not be loaded.', status: 403 }
    }
  }
  return { error: 'Only teachers and school operators can do this.', status: 403 }
}

/**
 * Who may post announcements: the operator (anywhere in the school) or a teacher (only to their own
 * classes). `classIds` is null for an operator, who is not limited to particular classes.
 */
export async function requireAnnouncer(): Promise<
  { user: User; schoolId: string; role: 'operator' | 'teacher_guide'; classIds: string[] | null } | Failure
> {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) return { error: 'Sign in to continue.', status: 401 }
  if (getUserRole(user) === 'teacher_guide') {
    try {
      const w = await getTeacherWorkspace(user)
      if (!w.schoolId) return { error: 'Ask your school to link your teacher account.', status: 403 }
      return { user, schoolId: w.schoolId, role: 'teacher_guide', classIds: w.classes.map((c) => c.id) }
    } catch {
      return { error: 'Your classes could not be loaded.', status: 503 }
    }
  }
  const operator = await requireOperatorSchool()
  if ('error' in operator) return operator
  return { user: operator.user, schoolId: operator.schoolId, role: 'operator', classIds: null }
}
