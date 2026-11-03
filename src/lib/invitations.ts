import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import type { SupabaseClient, User } from '@supabase/supabase-js'

export const INVITE_DAYS = 14

export function newInviteToken() {
  return randomBytes(32).toString('base64url')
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
    .select('id,school_id,role,email,staff_member_id,expires_at,accepted_at,revoked_at')
    .eq('token_hash', hashInviteToken(token))
    .maybeSingle()
  return (data as InviteRow | null) ?? null
}

/** Replaces any open invitation for the same person with a fresh link. */
export async function createInvite(
  admin: SupabaseClient,
  input: {
    schoolId: string
    role: 'teacher_guide' | 'parent'
    email: string
    staffMemberId?: string
    createdBy: string
  },
) {
  await admin
    .from('invitations')
    .update({ revoked_at: new Date().toISOString() })
    .eq('school_id', input.schoolId)
    .eq('role', input.role)
    .ilike('email', likeLiteral(input.email))
    .is('accepted_at', null)
    .is('revoked_at', null)
  const token = newInviteToken()
  const { error } = await admin.from('invitations').insert({
    school_id: input.schoolId,
    role: input.role,
    email: input.email,
    staff_member_id: input.staffMemberId ?? null,
    token_hash: hashInviteToken(token),
    expires_at: new Date(Date.now() + INVITE_DAYS * 86_400_000).toISOString(),
    created_by: input.createdBy,
  })
  if (error) throw new Error('The invitation could not be created.')
  return token
}

/** Links a parent account to every active child at the school whose parent email matches. */
export async function linkGuardianToChildren(
  admin: SupabaseClient,
  input: { userId: string; schoolId: string; email: string },
) {
  const { data: children, error } = await admin
    .from('students')
    .select('id')
    .eq('school_id', input.schoolId)
    .eq('status', 'active')
    .ilike('parent_email', likeLiteral(input.email))
  if (error) throw new Error('Children could not be loaded.')
  if (!children?.length) return 0
  const { error: linkError } = await admin.from('student_guardians').upsert(
    children.map((c) => ({ student_id: c.id, user_id: input.userId, school_id: input.schoolId })),
    { onConflict: 'student_id,user_id' },
  )
  if (linkError) throw new Error('Children could not be linked.')
  return children.length
}

/** When a child is added or its parent email changes, connect parents who already joined. */
export async function linkExistingGuardiansToStudent(
  admin: SupabaseClient,
  student: { id: string; school_id: string; parent_email?: string | null },
) {
  const email = cleanEmail(student.parent_email)
  if (!email) return
  const { data: accepted } = await admin
    .from('invitations')
    .select('accepted_user_id')
    .eq('school_id', student.school_id)
    .eq('role', 'parent')
    .not('accepted_user_id', 'is', null)
    .ilike('email', likeLiteral(email))
  const users = [...new Set((accepted ?? []).map((r) => r.accepted_user_id as string))]
  if (!users.length) return
  await admin.from('student_guardians').upsert(
    users.map((userId) => ({
      student_id: student.id,
      user_id: userId,
      school_id: student.school_id,
    })),
    { onConflict: 'student_id,user_id' },
  )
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

  // Never convert a school owner or a student login into a guide or parent.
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
      return { ok: false, error: 'Use a separate guide login for this school.', status: 409 }
    const { error } = await admin
      .from('staff_members')
      .update({ user_id: user.id, status: 'active', updated_at: new Date().toISOString() })
      .eq('id', invite.staff_member_id)
      .eq('school_id', invite.school_id)
    if (error) return { ok: false, error: 'The invitation could not be accepted.', status: 500 }
  } else {
    await linkGuardianToChildren(admin, {
      userId: user.id,
      schoolId: invite.school_id,
      email: invite.email,
    })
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
