import 'server-only'
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto'
import type { SupabaseClient, User } from '@supabase/supabase-js'

export const INVITE_DAYS = 14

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

function likeLiteral(value: string) {
  return value.replace(/[\\%_]/g, '\\$&')
}

export type InviteRow = {
  id: string
  school_id: string
  role: 'teacher_guide' | 'parent'
  email: string
  staff_member_id: string | null
  family_id: string | null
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
    .select('id,school_id,role,email,staff_member_id,family_id,expires_at,accepted_at,revoked_at')
    .eq('token_hash', hashInviteToken(token))
    .maybeSingle()
  return (data as InviteRow | null) ?? null
}

type InviteTarget = {
  schoolId: string
  role: 'teacher_guide' | 'parent'
  email: string
  staffMemberId?: string
  familyId?: string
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
  const key = input.familyId
    ? { column: 'family_id', value: input.familyId }
    : { column: 'staff_member_id', value: input.staffMemberId ?? '' }
  const { data: open } = await admin
    .from('invitations')
    .select('id,token_hash')
    .eq('school_id', input.schoolId)
    .eq('role', input.role)
    .eq(key.column, key.value)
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
  await admin
    .from('invitations')
    .update({ revoked_at: new Date().toISOString() })
    .eq('school_id', input.schoolId)
    .eq('role', input.role)
    .ilike('email', likeLiteral(input.email))
    .is('accepted_at', null)
    .is('revoked_at', null)
  const id = randomUUID()
  const token = tokenForInvite(id)
  const { error } = await admin.from('invitations').insert({
    id,
    school_id: input.schoolId,
    role: input.role,
    email: input.email,
    staff_member_id: input.staffMemberId ?? null,
    family_id: input.familyId ?? null,
    token_hash: hashInviteToken(token),
    expires_at: new Date(Date.now() + INVITE_DAYS * 86_400_000).toISOString(),
    created_by: input.createdBy,
  })
  if (error) throw new Error('The invitation could not be created.')
  return { token, reused: false, id }
}

export type AcceptResult =
  | { ok: true; role: 'teacher_guide' | 'parent' }
  | { ok: false; error: string; status: number }

/** Connects a confirmed account to the invitation. The account email must match the invitation. */
export async function acceptInvite(
  admin: SupabaseClient,
  invite: InviteRow,
  user: User,
): Promise<AcceptResult> {
  if (!user.email || user.email.toLowerCase() !== invite.email.toLowerCase())
    return { ok: false, error: `This invitation is for ${invite.email}.`, status: 403 }

  // Never convert a school owner or a student login into a teacher or parent.
  const [owned, studentAccount] = await Promise.all([
    admin.from('schools').select('id').eq('operator_id', user.id).limit(1),
    admin.from('student_accounts').select('student_id').eq('user_id', user.id).limit(1),
  ])
  if (owned.error || studentAccount.error)
    return { ok: false, error: 'Your account could not be checked.', status: 503 }
  if (owned.data?.length || studentAccount.data?.length)
    return {
      ok: false,
      error: 'This email belongs to a different kind of account. Use another email address.',
      status: 409,
    }

  if (invite.role === 'teacher_guide') {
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
    const elsewhere = await admin
      .from('staff_members')
      .select('id')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .neq('school_id', invite.school_id)
      .limit(1)
    if (elsewhere.error)
      return { ok: false, error: 'Your account could not be checked.', status: 503 }
    if (elsewhere.data?.length)
      return { ok: false, error: 'Use a separate teacher login for this school.', status: 409 }
    const { error } = await admin
      .from('staff_members')
      .update({ user_id: user.id, status: 'active', updated_at: new Date().toISOString() })
      .eq('id', invite.staff_member_id)
      .eq('school_id', invite.school_id)
    if (error) return { ok: false, error: 'The invitation could not be accepted.', status: 500 }
  } else {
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
    const { error } = await admin
      .from('families')
      .update({ user_id: user.id, updated_at: new Date().toISOString() })
      .eq('id', family.id)
    if (error) return { ok: false, error: 'The invitation could not be accepted.', status: 500 }
  }

  const { error: roleError } = await admin.auth.admin.updateUserById(user.id, {
    app_metadata: { ...user.app_metadata, role: invite.role },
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
