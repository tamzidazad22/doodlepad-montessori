import 'server-only'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { isPlatformAdminEmail, isSuperAdminEmail } from '@/lib/admin-access'

export const SCHOOL_MEMBERSHIP_ROLES = [
  'operator',
  'teacher_guide',
  'parent',
] as const

export type SchoolMembershipRole = (typeof SCHOOL_MEMBERSHIP_ROLES)[number]

export type SchoolMembership = {
  id: string
  name: string
  role: SchoolMembershipRole
  roleLabel: string
}

export const PLATFORM_ADMIN_MEMBERSHIP_ID = 'platform_admin'

export type PlatformAdminMembership = {
  id: typeof PLATFORM_ADMIN_MEMBERSHIP_ID
  name: string
  role: 'admin' | 'super_admin'
  roleLabel: string
}

export type LoginMembership = SchoolMembership | PlatformAdminMembership

type AdminClient = SupabaseClient
type MembershipSeed = Omit<SchoolMembership, 'name'>

const ROLE_LABELS: Record<SchoolMembershipRole, string> = {
  operator: 'Operator',
  teacher_guide: 'Teacher / Staff',
  parent: 'Parent / Guardian',
}

function unique<T>(values: Array<T | null | undefined>): T[] {
  return Array.from(new Set(values.filter((value): value is T => Boolean(value))))
}

function exactEmailPattern(email: string) {
  return email.replace(/[\\%_]/g, '\\$&')
}

function addSeeds(
  seeds: Map<string, MembershipSeed>,
  rows: Array<{ school_id?: string | null }> | null,
  role: SchoolMembershipRole,
) {
  for (const row of rows ?? []) {
    if (!row.school_id) continue
    seeds.set(`${row.school_id}:${role}`, {
      id: row.school_id,
      role,
      roleLabel: ROLE_LABELS[role],
    })
  }
}

async function findAuthUsersByEmail(admin: AdminClient, email: string): Promise<User[]> {
  // Supabase Auth does not expose an exact-email lookup in the admin JS API. Keep
  // paging bounded while still covering substantially more users than the default page.
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 })
    if (error) throw error
    const matches = data.users.filter((user) => user.email?.toLowerCase() === email)
    if (matches.length || data.users.length < 100) return matches
  }
  return []
}

/**
 * Resolve every active school/role membership for an identity. `userId` should
 * be supplied for an authenticated request; otherwise the matching auth user is
 * resolved from the normalized email.
 */
export async function getSchoolMembershipsForIdentity(
  admin: AdminClient,
  identity: { email: string; userId?: string | null },
): Promise<LoginMembership[]> {
  const schoolMemberships = await getSchoolOnlyMemberships(admin, identity)
  const adminMembership = getPlatformAdminMembership(identity.email)
  return adminMembership ? [adminMembership, ...schoolMemberships] : schoolMemberships
}

export function getPlatformAdminMembership(emailValue: string): PlatformAdminMembership | null {
  // The picker only lists the option; select-context re-checks the signed-in user (confirmed email).
  const email = emailValue.trim().toLowerCase()
  if (!isPlatformAdminEmail(email)) return null
  return {
    id: PLATFORM_ADMIN_MEMBERSHIP_ID,
    name: 'Doodlepad Admin Panel',
    role: isSuperAdminEmail(email) ? 'super_admin' : 'admin',
    roleLabel: 'Platform Administrator',
  }
}

async function getSchoolOnlyMemberships(
  admin: AdminClient,
  identity: { email: string; userId?: string | null },
): Promise<SchoolMembership[]> {
  const email = identity.email.trim().toLowerCase()
  const emailPattern = exactEmailPattern(email)
  const authUsers = identity.userId ? [] : await findAuthUsersByEmail(admin, email)
  const userIds = unique([identity.userId, ...authUsers.map((user) => user.id)])

  const ownedSchoolsPromise = userIds.length
    ? admin.from('schools').select('id').in('operator_id', userIds)
    : Promise.resolve({ data: [], error: null })
  const operatorsByUserPromise = userIds.length
    ? admin
        .from('school_operators')
        .select('school_id')
        .in('user_id', userIds)
        .eq('status', 'active')
    : Promise.resolve({ data: [], error: null })
  const staffByUserPromise = userIds.length
    ? admin
        .from('staff_members')
        .select('school_id')
        .in('user_id', userIds)
        .eq('role', 'teacher_guide')
        .eq('status', 'active')
    : Promise.resolve({ data: [], error: null })
  const familiesByUserPromise = userIds.length
    ? admin
        .from('families')
        .select('school_id')
        .in('user_id', userIds)
        .eq('status', 'active')
    : Promise.resolve({ data: [], error: null })

  const results = await Promise.all([
    ownedSchoolsPromise,
    admin
      .from('school_operators')
      .select('school_id')
      .ilike('email', emailPattern)
      .eq('status', 'active'),
    operatorsByUserPromise,
    admin
      .from('staff_members')
      .select('school_id')
      .ilike('email', emailPattern)
      .eq('role', 'teacher_guide')
      .eq('status', 'active'),
    staffByUserPromise,
    admin
      .from('families')
      .select('school_id')
      .ilike('email', emailPattern)
      .eq('status', 'active'),
    familiesByUserPromise,
  ] as const)

  const firstError = results.find((result) => result.error)?.error
  if (firstError) throw firstError

  const seeds = new Map<string, MembershipSeed>()
  addSeeds(
    seeds,
    (results[0].data ?? []).map((school) => ({ school_id: school.id })),
    'operator',
  )
  addSeeds(seeds, results[1].data, 'operator')
  addSeeds(seeds, results[2].data, 'operator')
  addSeeds(seeds, results[3].data, 'teacher_guide')
  addSeeds(seeds, results[4].data, 'teacher_guide')
  addSeeds(seeds, results[5].data, 'parent')
  addSeeds(seeds, results[6].data, 'parent')

  const schoolIds = unique(Array.from(seeds.values(), (membership) => membership.id))
  if (!schoolIds.length) return []

  const { data: schools, error: schoolsError } = await admin
    .from('schools')
    .select('id, name')
    .in('id', schoolIds)
  if (schoolsError) throw schoolsError

  const names = new Map(
    (schools ?? []).map((school) => [school.id as string, String(school.name || 'School')]),
  )

  return Array.from(seeds.values())
    .filter((membership) => names.has(membership.id))
    .map((membership) => ({ ...membership, name: names.get(membership.id)! }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.roleLabel.localeCompare(b.roleLabel))
}

export function isSchoolMembershipRole(value: unknown): value is SchoolMembershipRole {
  return SCHOOL_MEMBERSHIP_ROLES.includes(value as SchoolMembershipRole)
}
