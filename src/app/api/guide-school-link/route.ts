import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { findAuthUserByEmail } from '@/lib/staff'

function cleanEmail(email: unknown) {
  return typeof email === 'string' ? email.trim().toLowerCase() : ''
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user?.email || !user.email_confirmed_at)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (getUserRole(user) !== 'teacher_guide')
    return NextResponse.json(
      { error: 'Only guide accounts can connect to a school.' },
      { status: 403 },
    )

  const body = await req.json()
  const operatorEmail = cleanEmail(body.operatorEmail)
  if (!operatorEmail)
    return NextResponse.json({ error: 'School operator email is required.' }, { status: 400 })

  const operatorUser = await findAuthUserByEmail(operatorEmail)
  if (!operatorUser)
    return NextResponse.json(
      { error: 'No school operator was found with that email.' },
      { status: 404 },
    )

  const operatorRole =
    operatorUser.app_metadata?.role || operatorUser.user_metadata?.role || 'operator'
  if (operatorRole !== 'operator') {
    return NextResponse.json(
      { error: 'That email belongs to an account, but not a school operator.' },
      { status: 400 },
    )
  }

  const admin = createAdminClient()
  const { data: school, error: schoolError } = await admin
    .from('schools')
    .select('id, name')
    .eq('operator_id', operatorUser.id)
    .maybeSingle()

  if (schoolError || !school) {
    return NextResponse.json(
      { error: 'That operator account does not have a school set up yet.' },
      { status: 404 },
    )
  }

  const { data: otherMembership, error: membershipError } = await admin
    .from('staff_members')
    .select('id')
    .eq('user_id', user.id)
    .eq('status', 'active')
    .neq('school_id', school.id)
    .limit(1)
  if (membershipError)
    return NextResponse.json({ error: 'Your membership could not be checked.' }, { status: 503 })
  if (otherMembership?.length)
    return NextResponse.json(
      { error: 'Your guide account is already connected to another school.' },
      { status: 409 },
    )

  const { data: invitation, error: invitationError } = await admin
    .from('staff_members')
    .select('id, user_id')
    .eq('school_id', school.id)
    .eq('email', user.email.trim().toLowerCase())
    .eq('role', 'teacher_guide')
    .in('status', ['invited', 'active'])
    .maybeSingle()
  if (invitationError)
    return NextResponse.json(
      { error: 'Your invitation could not be checked. Try again.' },
      { status: 503 },
    )
  if (!invitation || (invitation.user_id && invitation.user_id !== user.id)) {
    return NextResponse.json(
      { error: 'Ask this school operator to invite your email in Staff before connecting.' },
      { status: 403 },
    )
  }

  const { error: userError } = await admin.auth.admin.updateUserById(user.id, {
    app_metadata: { ...user.app_metadata, role: 'teacher_guide', school_id: school.id },
  })
  if (userError)
    return NextResponse.json(
      { error: 'Your account could not be connected. Try again.' },
      { status: 503 },
    )
  const { data: connected, error: staffError } = await admin
    .from('staff_members')
    .update({ user_id: user.id, status: 'active', updated_at: new Date().toISOString() })
    .eq('id', invitation.id)
    .eq('school_id', school.id)
    .in('status', ['invited', 'active'])
    .select('id')
    .maybeSingle()
  if (staffError || !connected)
    return NextResponse.json(
      { error: 'Your invitation changed. Ask your operator to check your staff record.' },
      { status: 409 },
    )
  return NextResponse.json({ school })
}
