import { NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { findAuthUserByEmail } from '@/lib/staff'
import { acceptInvite, findInviteByToken, inviteState, resolveMergedAuthClaims } from '@/lib/invitations'
import { getRoleHomePath } from '@/lib/auth/roles'

const MESSAGES = {
  missing: 'This invitation link is not valid. Ask your school for a new one.',
  used: 'This invitation has already been used. Sign in instead.',
  revoked: 'This invitation was replaced. Ask your school for the latest link.',
  expired: 'This invitation has expired. Ask your school for a new one.',
} as const

async function checkIsActiveMember(
  admin: SupabaseClient,
  schoolId: string,
  userId: string,
  role: 'teacher_guide' | 'parent' | 'operator',
) {
  const table = role === 'teacher_guide'
    ? 'staff_members'
    : role === 'parent'
      ? 'families'
      : 'school_operators'
  const { data } = await admin
    .from(table)
    .select('id, status, user_id')
    .eq('school_id', schoolId)
    .eq('user_id', userId)
    .limit(1)

  if (!data) return false
  const rows = Array.isArray(data) ? data : [data]
  return rows.some((r) => r && r.status === 'active' && r.user_id === userId)
}

/**
 * Accepts an invitation. A new person sets a password and gets a confirmed account (the invitation
 * link already proves they received it). Someone with an account can sign in with their existing
 * password to join this school.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const token = typeof body.token === 'string' ? body.token : ''
  const password = typeof body.password === 'string' ? body.password : ''
  if (!token) return NextResponse.json({ error: MESSAGES.missing }, { status: 400 })

  const admin = createAdminClient()
  const invite = await findInviteByToken(admin, token)
  if (!invite) return NextResponse.json({ error: MESSAGES.missing }, { status: 410 })

  const state = inviteState(invite)
  if (state === 'revoked' || state === 'expired') {
    return NextResponse.json({ error: MESSAGES[state] }, { status: 410 })
  }

  const supabase = await createClient()
  const session = await supabase.auth.getUser()
  let user = session.data.user
  let createdHere = false

  if (user) {
    if (user.email?.toLowerCase() !== invite.email.toLowerCase()) {
      return NextResponse.json(
        { error: `This invitation is for ${invite.email}. Sign out and open the link again.` },
        { status: 403 },
      )
    }
  } else {
    if (!password) {
      return NextResponse.json(
        { error: 'Enter your password to join this school.' },
        { status: 400 },
      )
    }

    const existing = await findAuthUserByEmail(invite.email)
    if (existing) {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: invite.email,
        password,
      })
      if (authError || !authData.user) {
        return NextResponse.json(
          {
            error:
              'Incorrect password for existing account. Enter your password to join this school, or reset your password.',
          },
          { status: 401 },
        )
      }
      user = authData.user
    } else {
      if (password.length < 8) {
        return NextResponse.json({ error: 'Choose a password of at least 8 characters.' }, { status: 400 })
      }
      const created = await admin.auth.admin.createUser({
        email: invite.email,
        password,
        email_confirm: true,
        app_metadata: { role: invite.role, school_id: invite.school_id },
        user_metadata: { role: invite.role },
      })
      if (created.error) {
        const msg = (created.error.message || '').toLowerCase()
        if (msg.includes('already') || msg.includes('exists') || msg.includes('registered')) {
          const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
            email: invite.email,
            password,
          })
          if (authError || !authData.user) {
            return NextResponse.json(
              {
                error:
                  'Incorrect password for existing account. Enter your password to join this school, or reset your password.',
              },
              { status: 401 },
            )
          }
          user = authData.user
        } else {
          return NextResponse.json(
            { error: created.error.message || 'Your account could not be created.' },
            { status: 400 },
          )
        }
      } else if (created.data.user) {
        user = created.data.user
        createdHere = true
        await supabase.auth.signInWithPassword({
          email: invite.email,
          password,
        })
      }
    }
  }

  if (!user) {
    return NextResponse.json({ error: 'Your account could not be authenticated.' }, { status: 401 })
  }

  // Check if this user is already an active member of this school with this role
  const alreadyActive = await checkIsActiveMember(admin, invite.school_id, user.id, invite.role)
  if (alreadyActive) {
    const claims = resolveMergedAuthClaims(user, invite.role, invite.school_id)
    await admin.auth.admin.updateUserById(user.id, {
      app_metadata: claims.app_metadata,
      user_metadata: claims.user_metadata,
    })
    return NextResponse.json({
      ok: true,
      role: invite.role,
      school_id: invite.school_id,
      redirect: getRoleHomePath(invite.role),
      email: invite.email,
      alreadyMember: true,
    })
  }

  if (state === 'used') {
    return NextResponse.json({ error: MESSAGES.used }, { status: 410 })
  }

  const result = await acceptInvite(admin, invite, user)
  // An account made only for this invitation should not outlive a failed attempt.
  if (!result.ok && createdHere) {
    await admin.auth.admin.deleteUser(user.id)
  }
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }

  return NextResponse.json({
    ok: true,
    role: result.role,
    school_id: invite.school_id,
    redirect: getRoleHomePath(result.role),
    email: invite.email,
  })
}
