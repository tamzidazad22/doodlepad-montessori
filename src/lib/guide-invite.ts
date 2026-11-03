import 'server-only'
import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'

type LinkResult =
  | { ok: true; staffMember: Record<string, unknown> }
  | { ok: false; error: string; status: number }

/**
 * Connects a confirmed guide account to the staff invitation the operator created.
 * The invitation must match the account's confirmed email and not belong to another account.
 */
export async function linkGuideToInvite(user: User, inviteId: string): Promise<LinkResult> {
  if (!user.email || !user.email_confirmed_at)
    return { ok: false, error: 'Unauthorized', status: 401 }

  const admin = createAdminClient()
  const { data: invite, error: inviteError } = await admin
    .from('staff_members')
    .select('*')
    .eq('id', inviteId)
    .neq('status', 'inactive')
    .maybeSingle()

  if (inviteError || !invite) return { ok: false, error: 'Invite not found', status: 404 }
  if (invite.email.toLowerCase() !== user.email.toLowerCase())
    return {
      ok: false,
      error: `This invite is for ${invite.email}. Please sign up with that email.`,
      status: 403,
    }
  if (invite.user_id && invite.user_id !== user.id)
    return {
      ok: false,
      error: 'This invitation is already linked to another account.',
      status: 403,
    }

  const [owned, memberships] = await Promise.all([
    admin.from('schools').select('id').eq('operator_id', user.id).limit(1),
    admin
      .from('staff_members')
      .select('id')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .neq('school_id', invite.school_id)
      .limit(1),
  ])
  if (owned.error || memberships.error)
    return { ok: false, error: 'Account membership could not be checked.', status: 503 }
  if (owned.data?.length || memberships.data?.length)
    return { ok: false, error: 'Use a separate guide login for this school.', status: 409 }

  const { error: userError } = await admin.auth.admin.updateUserById(user.id, {
    app_metadata: {
      ...user.app_metadata,
      role: 'teacher_guide',
      school_id: invite.school_id,
    },
  })
  if (userError) return { ok: false, error: userError.message, status: 500 }

  const { data: staffMember, error: staffError } = await admin
    .from('staff_members')
    .update({
      user_id: user.id,
      status: 'active',
      updated_at: new Date().toISOString(),
    })
    .eq('id', invite.id)
    .select()
    .single()

  if (staffError) return { ok: false, error: staffError.message, status: 500 }
  return { ok: true, staffMember }
}
