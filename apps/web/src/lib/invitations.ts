import 'server-only'
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto'
import type { SupabaseClient, User } from '@supabase/supabase-js'

export const INVITE_DAYS = 14

export const ROLE_PRIORITY: Record<string, number> = {
  super_admin: 100,
  admin: 90,
  school_admin: 80,
  operator: 80,
  teacher_guide: 50,
  teacher: 50,
  parent: 20,
}

/** Roles a legacy account may carry in user_metadata without being trusted for privilege. */
const USER_METADATA_SAFE_ROLES = new Set(['parent', 'teacher_guide', 'teacher'])

export function resolveMergedAuthClaims(
  user: User | { id?: string; email?: string | null; app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown>; [key: string]: unknown },
  newRole: 'teacher_guide' | 'parent' | 'operator',
  newSchoolId: string,
  operatorName?: string | null,
) {
  // user_metadata is user-editable: it may only contribute non-privileged legacy roles, never a
  // privileged one that would then be copied into server-controlled app_metadata.
  const appRole = typeof user.app_metadata?.role === 'string' ? user.app_metadata.role : ''
  const legacyUserRole = typeof user.user_metadata?.role === 'string' ? user.user_metadata.role : ''
  const existingRole =
    appRole || (USER_METADATA_SAFE_ROLES.has(legacyUserRole) ? legacyUserRole : '')
  const rawExisting = [
    ...(Array.isArray(user.app_metadata?.roles) ? (user.app_metadata.roles as string[]) : []),
    ...(Array.isArray(user.user_metadata?.roles)
      ? (user.user_metadata.roles as unknown[]).filter(
          (role): role is string => typeof role === 'string' && USER_METADATA_SAFE_ROLES.has(role),
        )
      : []),
    ...(existingRole ? [existingRole] : []),
  ]
  const existingRoles = Array.from(new Set(rawExisting.filter(Boolean)))
  const roles = Array.from(new Set([...existingRoles, newRole]))

  const existingPriority = ROLE_PRIORITY[existingRole] ?? 0
  const newPriority = ROLE_PRIORITY[newRole] ?? 0

  const isExistingHigher = existingPriority > newPriority
  const effectiveRole = isExistingHigher ? existingRole : newRole
  const effectiveSchoolId = isExistingHigher
    ? ((user.app_metadata?.school_id as string) || newSchoolId)
    : newSchoolId

  const existingParentSchoolIds: string[] = Array.isArray(user.app_metadata?.parent_school_ids)
    ? (user.app_metadata.parent_school_ids as string[])
    : []
  const parentSchoolIds =
    newRole === 'parent'
      ? Array.from(new Set([...existingParentSchoolIds, newSchoolId]))
      : existingParentSchoolIds

  const app_metadata: Record<string, unknown> = {
    ...user.app_metadata,
    role: effectiveRole,
    roles,
    school_id: effectiveSchoolId,
    ...(parentSchoolIds.length > 0 ? { parent_school_ids: parentSchoolIds } : {}),
  }

  const user_metadata: Record<string, unknown> = {
    ...user.user_metadata,
    ...(newRole === 'operator' && operatorName && !user.user_metadata?.full_name
      ? { full_name: operatorName }
      : {}),
    role: effectiveRole,
    roles,
  }

  return {
    role: effectiveRole,
    roles,
    school_id: effectiveSchoolId,
    parent_school_ids: parentSchoolIds,
    app_metadata,
    user_metadata,
  }
}

export function newInviteToken() {
  return randomBytes(32).toString('base64url')
}

function inviteSecret() {
  const secret = process.env.INVITE_TOKEN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!secret) throw new Error('Invitations are not configured on this server.')
  return secret
}

/**
 * The secret part of an invitation link, derived from the invitation's id and a server secret.
 * Only its hash is stored, so a database leak does not expose links, yet the server can rebuild
 * the same link whenever the operator asks for it again.
 */
export function tokenForInvite(id: string) {
  return createHmac('sha256', inviteSecret()).update(`doodlepad-invite:${id}`).digest('base64url')
}

export function hashInviteToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

export function cleanEmail(value: unknown) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

export async function markEmailed(admin: SupabaseClient, inviteId: string) {
  await admin.from('invitations').update({ emailed_at: new Date().toISOString() }).eq('id', inviteId)
}

function likeLiteral(value: string) {
  return value.replace(/[\\%_]/g, '\\$&')
}

export type InviteRow = {
  id: string
  school_id: string
  role: 'teacher_guide' | 'parent' | 'operator'
  email: string
  staff_member_id: string | null
  family_id: string | null
  school_operator_id: string | null
  expires_at: string
  accepted_at: string | null
  revoked_at: string | null
}

export type InviteState = 'ok' | 'used' | 'revoked' | 'expired' | 'missing'

export function inviteState(invite: InviteRow | null, now = new Date()): InviteState {
  if (!invite) return 'missing'
  if (invite.revoked_at) return 'revoked'
  if (invite.accepted_at) return 'used'
  if (new Date(invite.expires_at) < now) return 'expired'
  return 'ok'
}

export async function findInviteByToken(admin: SupabaseClient, token: string) {
  const { data } = await admin
    .from('invitations')
    .select('id,school_id,role,email,staff_member_id,family_id,school_operator_id,expires_at,accepted_at,revoked_at')
    .eq('token_hash', hashInviteToken(token))
    .maybeSingle()
  return (data as InviteRow | null) ?? null
}

type InviteTarget = {
  schoolId: string
  role: 'teacher_guide' | 'parent' | 'operator'
  email: string
  staffMemberId?: string
  familyId?: string
  schoolOperatorId?: string
  createdBy: string
}

/**
 * The link for a person's invitation. If an unused, unexpired invitation already exists its link is
 * returned again, so copying or re-sending never breaks a link that was already shared. A new link
 * is made only when there is none, or when `fresh` is set to replace (and cancel) the current one.
 */
export async function getOrCreateInvite(
  admin: SupabaseClient,
  input: InviteTarget,
  options: { fresh?: boolean } = {},
) {
  const email = cleanEmail(input.email)
  const key = input.role === 'operator'
    ? input.schoolOperatorId
      ? { column: 'school_operator_id', value: input.schoolOperatorId }
      : { column: 'email', value: email }
    : input.familyId
      ? { column: 'family_id', value: input.familyId }
      : { column: 'staff_member_id', value: input.staffMemberId ?? '' }
  let openQuery = admin
    .from('invitations')
    .select('id,token_hash')
    .eq('school_id', input.schoolId)
    .eq('role', input.role)
  openQuery = key.column === 'email'
    ? openQuery.ilike('email', likeLiteral(key.value))
    : openQuery.eq(key.column, key.value)
  const { data: open } = await openQuery
    .is('accepted_at', null)
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
  const existing = open?.[0]
  if (existing && !options.fresh) {
    const token = tokenForInvite(existing.id)
    // Links made before links could be rebuilt cannot be recovered, so they are replaced.
    if (hashInviteToken(token) === existing.token_hash)
      return { token, reused: true, id: existing.id as string }
  }
  let revokeQuery = admin
    .from('invitations')
    .update({ revoked_at: new Date().toISOString() })
    .eq('school_id', input.schoolId)
    .eq('role', input.role)
  revokeQuery = input.role === 'operator' && input.schoolOperatorId
    ? revokeQuery.eq('school_operator_id', input.schoolOperatorId)
    : revokeQuery.ilike('email', likeLiteral(email))
  await revokeQuery
    .is('accepted_at', null)
    .is('revoked_at', null)
  const id = randomUUID()
  const token = tokenForInvite(id)
  const { error } = await admin.from('invitations').insert({
    id,
    school_id: input.schoolId,
    role: input.role,
    email,
    staff_member_id: input.staffMemberId ?? null,
    family_id: input.familyId ?? null,
    school_operator_id: input.schoolOperatorId ?? null,
    token_hash: hashInviteToken(token),
    expires_at: new Date(Date.now() + INVITE_DAYS * 86_400_000).toISOString(),
    created_by: input.createdBy,
  })
  if (error) throw new Error('The invitation could not be created.')
  return { token, reused: false, id }
}

export type AcceptResult =
  | { ok: true; role: 'teacher_guide' | 'parent' | 'operator' }
  | { ok: false; error: string; status: number }

/** Connects a confirmed account to the invitation. The account email must match the invitation. */
export async function acceptInvite(
  admin: SupabaseClient,
  invite: InviteRow,
  user: User,
): Promise<AcceptResult> {
  if (!user.email || user.email.toLowerCase() !== invite.email.toLowerCase())
    return { ok: false, error: `This invitation is for ${invite.email}.`, status: 403 }

  // Same-school constraint: never convert an operator or a kiosk PIN identity of this same school.
  const [owned, activeOperator, studentAccount] = await Promise.all([
    admin.from('schools').select('id').eq('id', invite.school_id).eq('operator_id', user.id).limit(1),
    admin.from('school_operators').select('id')
      .eq('school_id', invite.school_id).eq('user_id', user.id).eq('status', 'active').limit(1),
    admin.from('student_accounts').select('student_id').eq('school_id', invite.school_id).eq('user_id', user.id).limit(1),
  ])
  if (owned.error || activeOperator.error || studentAccount.error)
    return { ok: false, error: 'Your account could not be checked.', status: 503 }
  if (
    owned.data?.length ||
    studentAccount.data?.length ||
    (invite.role !== 'operator' && activeOperator.data?.length)
  )
    return {
      ok: false,
      error: 'This email belongs to a different kind of account. Use another email address.',
      status: 409,
    }

  let operatorName: string | null = null
  if (invite.role === 'teacher_guide') {
    // Cannot also be a parent in the same school
    const { data: existingFamily, error: famError } = await admin
      .from('families')
      .select('id')
      .eq('school_id', invite.school_id)
      .eq('user_id', user.id)
      .limit(1)
    if (famError) return { ok: false, error: 'Your account could not be checked.', status: 503 }
    if (existingFamily && existingFamily.length > 0) {
      return {
        ok: false,
        error: 'This email is already registered as a parent at this school. Use another email address.',
        status: 409,
      }
    }

    if (!invite.staff_member_id)
      return { ok: false, error: 'This invitation is no longer valid.', status: 410 }
    const { data: member, error: memberError } = await admin
      .from('staff_members')
      .select('status')
      .eq('id', invite.staff_member_id)
      .eq('school_id', invite.school_id)
      .maybeSingle()
    if (memberError) return { ok: false, error: 'The invitation could not be accepted.', status: 500 }
    if (!member || member.status === 'inactive')
      return { ok: false, error: 'This invitation is no longer valid. Ask your school for a new one.', status: 410 }

    // Check if user is already linked to another staff member at the same school
    const { data: otherStaff, error: otherStaffError } = await admin
      .from('staff_members')
      .select('id, user_id')
      .eq('school_id', invite.school_id)
      .eq('user_id', user.id)
      .limit(2)
    if (otherStaffError) return { ok: false, error: 'Your account could not be checked.', status: 503 }
    if (Array.isArray(otherStaff)) {
      const conflicting = otherStaff.filter(
        (s) => s && s.id !== invite.staff_member_id && s.user_id === user.id,
      )
      if (conflicting.length > 0) {
        return {
          ok: false,
          error: 'This email is already associated with another staff account at this school.',
          status: 409,
        }
      }
    }

    const { error } = await admin
      .from('staff_members')
      .update({ user_id: user.id, status: 'active', updated_at: new Date().toISOString() })
      .eq('id', invite.staff_member_id)
      .eq('school_id', invite.school_id)
    if (error) return { ok: false, error: 'The invitation could not be accepted.', status: 500 }
  } else if (invite.role === 'parent') {
    // Cannot also be a staff member (teacher) in the same school
    const { data: existingStaff, error: staffError } = await admin
      .from('staff_members')
      .select('id')
      .eq('school_id', invite.school_id)
      .eq('user_id', user.id)
      .limit(1)
    if (staffError) return { ok: false, error: 'Your account could not be checked.', status: 503 }
    if (existingStaff && existingStaff.length > 0) {
      return {
        ok: false,
        error: 'This email is already registered as a teacher at this school. Use another email address.',
        status: 409,
      }
    }

    if (!invite.family_id)
      return { ok: false, error: 'This invitation is no longer valid.', status: 410 }
    const { data: family, error: familyError } = await admin
      .from('families')
      .select('id,email,user_id,status')
      .eq('id', invite.family_id)
      .eq('school_id', invite.school_id)
      .maybeSingle()
    if (familyError) return { ok: false, error: 'The invitation could not be accepted.', status: 500 }
    if (!family || family.status !== 'active')
      return { ok: false, error: 'This family is no longer active at the school.', status: 410 }
    if (family.user_id && family.user_id !== user.id)
      return { ok: false, error: 'Someone has already joined this family.', status: 409 }
    if (family.email.toLowerCase() !== invite.email.toLowerCase())
      return { ok: false, error: 'This invitation is out of date. Ask your school for a new one.', status: 410 }

    // Check if user is already linked to another family at the same school
    const { data: otherFamily, error: otherFamError } = await admin
      .from('families')
      .select('id, user_id')
      .eq('school_id', invite.school_id)
      .eq('user_id', user.id)
      .limit(2)
    if (otherFamError) return { ok: false, error: 'Your account could not be checked.', status: 503 }
    if (Array.isArray(otherFamily)) {
      const conflicting = otherFamily.filter(
        (f) => f && f.id !== invite.family_id && f.user_id === user.id,
      )
      if (conflicting.length > 0) {
        return {
          ok: false,
          error: 'This email is already associated with another family at this school.',
          status: 409,
        }
      }
    }

    const { error } = await admin
      .from('families')
      .update({ user_id: user.id, updated_at: new Date().toISOString() })
      .eq('id', family.id)
    if (error) return { ok: false, error: 'The invitation could not be accepted.', status: 500 }
  } else {
    let operatorQuery = admin
      .from('school_operators')
      .select('id,email,name,user_id,status')
      .eq('school_id', invite.school_id)
    operatorQuery = invite.school_operator_id
      ? operatorQuery.eq('id', invite.school_operator_id)
      : operatorQuery.ilike('email', likeLiteral(invite.email))
    const { data: schoolOperator, error: operatorError } = await operatorQuery.maybeSingle()
    if (operatorError)
      return { ok: false, error: 'The invitation could not be accepted.', status: 500 }
    if (!schoolOperator || schoolOperator.status === 'inactive')
      return {
        ok: false,
        error: 'This invitation is no longer valid. Ask your school for a new one.',
        status: 410,
      }
    if (schoolOperator.email.toLowerCase() !== invite.email.toLowerCase())
      return {
        ok: false,
        error: 'This invitation is out of date. Ask your school for a new one.',
        status: 410,
      }
    if (schoolOperator.user_id && schoolOperator.user_id !== user.id)
      return { ok: false, error: 'Someone has already joined this operator account.', status: 409 }

    const { data: otherOperators, error: otherOperatorsError } = await admin
      .from('school_operators')
      .select('id')
      .eq('school_id', invite.school_id)
      .eq('user_id', user.id)
      .limit(2)
    if (otherOperatorsError)
      return { ok: false, error: 'Your account could not be checked.', status: 503 }
    if (otherOperators?.some((operator) => operator.id !== schoolOperator.id))
      return {
        ok: false,
        error: 'This email is already associated with another operator account at this school.',
        status: 409,
      }

    const { error } = await admin
      .from('school_operators')
      .update({ user_id: user.id, status: 'active' })
      .eq('id', schoolOperator.id)
      .eq('school_id', invite.school_id)
    if (error) return { ok: false, error: 'The invitation could not be accepted.', status: 500 }
    operatorName = typeof schoolOperator.name === 'string' ? schoolOperator.name.trim() : null
  }

  const claims = resolveMergedAuthClaims(user, invite.role, invite.school_id, operatorName)
  const { error: roleError } = await admin.auth.admin.updateUserById(user.id, {
    app_metadata: claims.app_metadata,
    user_metadata: claims.user_metadata,
  })
  if (roleError) return { ok: false, error: 'The invitation could not be accepted.', status: 500 }

  const { error } = await admin
    .from('invitations')
    .update({ accepted_at: new Date().toISOString(), accepted_user_id: user.id })
    .eq('id', invite.id)
    .is('accepted_at', null)
  if (error) return { ok: false, error: 'The invitation could not be accepted.', status: 500 }
  return { ok: true, role: invite.role }
}

export const acceptInvitation = acceptInvite
