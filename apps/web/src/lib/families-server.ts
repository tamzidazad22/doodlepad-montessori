import 'server-only'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { buildFamilyViews, type ChildRow, type FamilyRow, type FamilyView, type UnassignedStudent } from '@/lib/families'
import { isAdmitted, isMissingColumn } from '@/lib/admission-access'

const FAMILY_COLUMNS = 'id,school_id,name,email,phone,user_id,status,created_at,updated_at'
const FAMILY_COLUMNS_WITH_SECONDARY = `${FAMILY_COLUMNS},secondary_parent_name,secondary_parent_email,secondary_parent_phone,payment_split_notes`
const FAMILY_COLUMNS_WITH_AUDIENCE = `${FAMILY_COLUMNS_WITH_SECONDARY},audience`
const FAMILY_COLUMNS_WITH_CONSENT = `${FAMILY_COLUMNS_WITH_AUDIENCE},policies_consented_at,policies_consented_by`
const CHILD_COLUMNS = 'id,family_id,first_name,last_name,grade_level,date_of_birth,status'
const CHILD_COLUMNS_WITH_ADMISSION = `${CHILD_COLUMNS},admission_status`
const CHILD_COLUMNS_WITH_TUITION = `${CHILD_COLUMNS_WITH_ADMISSION},tuition_plan_id,state_voucher_program,state_voucher_id,state_voucher_amount,sibling_discount_pct`

/** Families (with children, logins and invitation state) for a whole school or specific families. */
export async function loadFamilyViews(
  admin: SupabaseClient,
  scope: { schoolId: string } | { familyIds: string[] },
): Promise<FamilyView[]> {
  const runFamilyQuery = (columns: string) => {
    let q = admin.from('families').select(columns)
    if ('schoolId' in scope) q = q.eq('school_id', scope.schoolId)
    else {
      if (!scope.familyIds.length) return Promise.resolve({ data: [], error: null })
      q = q.in('id', scope.familyIds)
    }
    return q.order('created_at', { ascending: false }).limit(1000)
  }
  let famResult = await runFamilyQuery(FAMILY_COLUMNS_WITH_CONSENT)
  if (isMissingColumn(famResult.error)) famResult = await runFamilyQuery(FAMILY_COLUMNS_WITH_AUDIENCE)
  if (isMissingColumn(famResult.error)) famResult = await runFamilyQuery(FAMILY_COLUMNS_WITH_SECONDARY)
  if (isMissingColumn(famResult.error)) famResult = await runFamilyQuery(FAMILY_COLUMNS)
  if (famResult.error) throw new Error('Families could not be loaded.')
  const families = (famResult.data ?? []) as unknown as FamilyRow[]
  if (!families.length) return []
  const ids = families.map((f) => f.id)

  const childQuery = (columns: string) =>
    admin.from('students').select(columns).in('family_id', ids).limit(5000)
  const [firstTry, invites] = await Promise.all([
    childQuery(CHILD_COLUMNS_WITH_TUITION),
    admin
      .from('invitations')
      .select('family_id')
      .eq('role', 'parent')
      .in('family_id', ids)
      .is('accepted_at', null)
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString()),
  ])
  let children = firstTry
  if (isMissingColumn(children.error)) {
    children = await childQuery(CHILD_COLUMNS_WITH_ADMISSION)
  }
  if (isMissingColumn(children.error)) {
    children = await childQuery(CHILD_COLUMNS)
  }
  if (children.error || invites.error) throw new Error('Families could not be loaded.')

  const childRows = (children.data ?? []) as unknown as ChildRow[]
  const childIds = childRows.map((c) => c.id)
  const accounts = childIds.length
    ? await admin.from('student_accounts').select('student_id,username,pin').in('student_id', childIds)
    : { data: [], error: null }
  if (accounts.error) throw new Error('Families could not be loaded.')

  return buildFamilyViews({
    families: families as FamilyRow[],
    children: childRows,
    usernames: Object.fromEntries(
      (accounts.data ?? []).map((a) => [a.student_id as string, a.username as string]),
    ),
    pins: Object.fromEntries(
      (accounts.data ?? [])
        .filter((a: any) => a.pin)
        .map((a: any) => [a.student_id, a.pin]),
    ),
    invitedFamilyIds: new Set((invites.data ?? []).map((i) => i.family_id as string)),
  })
}

type ParentUserOrId =
  | string
  | User
  | {
      id: string
      email?: string | null
      app_metadata?: { school_id?: string; [key: string]: unknown }
      [key: string]: unknown
    }

/** The active families a signed-in parent belongs to. */
export async function getParentFamilyIds(admin: SupabaseClient, userOrId: ParentUserOrId) {
  const userId = typeof userOrId === 'string' ? userOrId : userOrId?.id
  if (!userId) return []

  const { data, error } = await admin
    .from('families')
    .select('id')
    .eq('user_id', userId)
    .eq('status', 'active')
  if (error) throw new Error('Your family could not be loaded.')
  const existingIds = (data ?? []).map((f) => f.id as string)
  if (existingIds.length) {
    return existingIds
  }

  // Email fallback & auto-healing
  let userEmail: string | null = null
  let schoolId: string | null = null

  if (typeof userOrId === 'object' && userOrId !== null) {
    if (typeof userOrId.email === 'string') {
      userEmail = userOrId.email
    }
    if (typeof userOrId.app_metadata?.school_id === 'string') {
      schoolId = userOrId.app_metadata.school_id
    }
  }

  if (!userEmail) {
    const { data: authUser } = await admin.auth.admin.getUserById(userId)
    if (authUser?.user?.email) {
      userEmail = authUser.user.email
    }
    if (!schoolId && typeof authUser?.user?.app_metadata?.school_id === 'string') {
      schoolId = authUser.user.app_metadata.school_id
    }
  }

  if (!userEmail || !userEmail.trim()) {
    return []
  }

  const escapedEmail = userEmail.trim().replace(/[\\%_]/g, '\\$&')

  const baseQuery = () =>
    admin
      .from('families')
      .select('id, user_id')
      .eq('status', 'active')
      .ilike('email', escapedEmail)

  let famResult = schoolId ? await baseQuery().eq('school_id', schoolId) : await baseQuery()

  if (schoolId && (!famResult.data || famResult.data.length === 0)) {
    famResult = await baseQuery()
  }

  if (famResult.error) throw new Error('Your family could not be loaded.')

  const matched = (famResult.data ?? []) as Array<{ id: string; user_id: string | null }>
  if (!matched.length) {
    return []
  }

  const toHeal = matched.filter((f) => !f.user_id || f.user_id !== userId)
  if (toHeal.length > 0) {
    const healIds = toHeal.map((f) => f.id)
    await admin
      .from('families')
      .update({ user_id: userId, updated_at: new Date().toISOString() })
      .in('id', healIds)
  }

  return matched.map((f) => f.id as string)
}

/**
 * The ids of every active, admitted child a signed-in parent can see. A child still waiting on
 * their admission fee is left out, so they reach nothing in the portal until it is paid.
 */
export async function getParentChildIds(admin: SupabaseClient, userOrId: ParentUserOrId) {
  const familyIds = await getParentFamilyIds(admin, userOrId)
  if (!familyIds.length) return []
  const query = (columns: string) =>
    admin.from('students').select(columns).in('family_id', familyIds).eq('status', 'active')
  let result = await query('id,admission_status')
  if (isMissingColumn(result.error)) result = await query('id')
  if (result.error) throw new Error('Your children could not be loaded.')
  return ((result.data ?? []) as unknown as Array<{ id: string; admission_status?: unknown }>)
    .filter(isAdmitted)
    .map((s) => s.id)
}

/**
 * Loads unassigned students at the school who do not belong to any family yet.
 */
export async function loadUnassignedStudents(
  admin: SupabaseClient,
  schoolId: string,
): Promise<UnassignedStudent[]> {
  const { data, error } = await admin
    .from('students')
    .select('id,first_name,last_name,grade_level,date_of_birth,family_id,status')
    .eq('school_id', schoolId)
    .neq('status', 'inactive')
    .order('first_name')
  if (error || !data) return []
  return data
    .filter((s) => !s.family_id || String(s.family_id).trim() === '')
    .map((s) => ({
      id: String(s.id),
      first_name: String(s.first_name || ''),
      last_name: String(s.last_name || ''),
      grade_level: s.grade_level ? String(s.grade_level) : null,
      date_of_birth: s.date_of_birth ? String(s.date_of_birth) : null,
    }))
}
