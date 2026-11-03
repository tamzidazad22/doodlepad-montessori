import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { findAuthUserByEmail } from '@/lib/staff'
import { acceptInvite, findInviteByToken, inviteState } from '@/lib/invitations'

const MESSAGES = {
  missing: 'This invitation link is not valid. Ask your school for a new one.',
  used: 'This invitation has already been used. Sign in instead.',
  revoked: 'This invitation was replaced. Ask your school for the latest link.',
  expired: 'This invitation has expired. Ask your school for a new one.',
} as const

/**
 * Accepts an invitation. A new person sets a password and gets a confirmed account (the invitation
 * link already proves they received it). Someone with an account signs in first and accepts as
 * themselves.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const token = typeof body.token === 'string' ? body.token : ''
  const password = typeof body.password === 'string' ? body.password : ''
  if (!token) return NextResponse.json({ error: MESSAGES.missing }, { status: 400 })

  const admin = createAdminClient()
  const invite = await findInviteByToken(admin, token)
  const state = inviteState(invite)
  if (state !== 'ok' || !invite)
    return NextResponse.json({ error: MESSAGES[state === 'ok' ? 'missing' : state] }, { status: 410 })

  const session = await (await createClient()).auth.getUser()
  let user = session.data.user
  let createdHere = false

  if (user) {
    if (user.email?.toLowerCase() !== invite.email.toLowerCase())
      return NextResponse.json(
        { error: `This invitation is for ${invite.email}. Sign out and open the link again.` },
        { status: 403 },
      )
  } else {
    const existing = await findAuthUserByEmail(invite.email)
    if (existing)
      return NextResponse.json(
        {
          error: 'An account with this email already exists. Sign in, then open this link again.',
          signIn: true,
        },
        { status: 409 },
      )
    if (password.length < 8)
      return NextResponse.json({ error: 'Choose a password of at least 8 characters.' }, { status: 400 })
    const created = await admin.auth.admin.createUser({
      email: invite.email,
      password,
      email_confirm: true,
      app_metadata: { role: invite.role },
    })
    if (created.error || !created.data.user)
      return NextResponse.json(
        { error: created.error?.message || 'Your account could not be created.' },
        { status: 400 },
      )
    user = created.data.user
    createdHere = true
  }

  const result = await acceptInvite(admin, invite, user)
  // An account made only for this invitation should not outlive a failed attempt.
  if (!result.ok && createdHere) await admin.auth.admin.deleteUser(user.id)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ ok: true, role: result.role, email: invite.email })
}
