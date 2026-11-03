import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { buildFamilyViews, type ChildRow, type FamilyRow, type FamilyView } from '@/lib/families'

const FAMILY_COLUMNS = 'id,school_id,name,email,phone,user_id,status'
const CHILD_COLUMNS = 'id,family_id,first_name,last_name,grade_level,date_of_birth,status'

/** Families (with children, logins and invitation state) for a whole school or specific families. */
export async function loadFamilyViews(
  admin: SupabaseClient,
  scope: { schoolId: string } | { familyIds: string[] },
): Promise<FamilyView[]> {
  let familyQuery = admin.from('families').select(FAMILY_COLUMNS)
  if ('schoolId' in scope) familyQuery = familyQuery.eq('school_id', scope.schoolId)
  else {
    if (!scope.familyIds.length) return []
    familyQuery = familyQuery.in('id', scope.familyIds)
  }
  const { data: families, error } = await familyQuery.order('name').limit(1000)
  if (error) throw new Error('Families could not be loaded.')
  if (!families?.length) return []
  const ids = families.map((f) => f.id as string)

  const [children, invites] = await Promise.all([
    admin.from('students').select(CHILD_COLUMNS).in('family_id', ids).limit(5000),
    admin
      .from('invitations')
      .select('family_id')
      .eq('role', 'parent')
      .in('family_id', ids)
      .is('accepted_at', null)
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString()),
  ])
  if (children.error || invites.error) throw new Error('Families could not be loaded.')

  const childIds = (children.data ?? []).map((c) => c.id as string)
  const accounts = childIds.length
    ? await admin.from('student_accounts').select('student_id,username').in('student_id', childIds)
    : { data: [], error: null }
  if (accounts.error) throw new Error('Families could not be loaded.')

  return buildFamilyViews({
    families: families as FamilyRow[],
    children: (children.data ?? []) as ChildRow[],
    usernames: Object.fromEntries(
      (accounts.data ?? []).map((a) => [a.student_id as string, a.username as string]),
    ),
    invitedFamilyIds: new Set((invites.data ?? []).map((i) => i.family_id as string)),
  })
}

/** The active families a signed-in parent belongs to. */
export async function getParentFamilyIds(admin: SupabaseClient, userId: string) {
  const { data, error } = await admin
    .from('families')
    .select('id')
    .eq('user_id', userId)
    .eq('status', 'active')
  if (error) throw new Error('Your family could not be loaded.')
  return (data ?? []).map((f) => f.id as string)
}

/** The ids of every active child a signed-in parent can see. */
export async function getParentChildIds(admin: SupabaseClient, userId: string) {
  const familyIds = await getParentFamilyIds(admin, userId)
  if (!familyIds.length) return []
  const { data, error } = await admin
    .from('students')
    .select('id')
    .in('family_id', familyIds)
    .eq('status', 'active')
  if (error) throw new Error('Your children could not be loaded.')
  return (data ?? []).map((s) => s.id as string)
}
