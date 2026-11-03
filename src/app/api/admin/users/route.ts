import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requirePlatformAdmin } from '@/lib/admin-access'

const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// GET — list all users with their school info
export async function GET() {
  const access = await requirePlatformAdmin()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const adminClient = createAdminClient()

  const { data: { users }, error: usersError } = await adminClient.auth.admin.listUsers()
  if (usersError) return NextResponse.json({ error: usersError.message }, { status: 500 })

  const { data: schools } = await adminClient.from('schools').select('*')
  const { data: students } = await adminClient.from('students').select('school_id, status')

  const enriched = users.map(u => {
    const school = schools?.find(s => s.operator_id === u.id)
    const studentCount = students?.filter(s => s.school_id === school?.id).length ?? 0
    const activeStudents = students?.filter(s => s.school_id === school?.id && s.status === 'active').length ?? 0
    return {
      id: u.id,
      email: u.email,
      created_at: u.created_at,
      last_sign_in_at: u.last_sign_in_at,
      email_confirmed_at: u.email_confirmed_at,
      banned_until: u.banned_until,
      school: school ?? null,
      studentCount,
      activeStudents,
    }
  })

  return NextResponse.json({ users: enriched })
}

// DELETE — delete a user
export async function DELETE(req: NextRequest) {
  const access = await requirePlatformAdmin()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const { searchParams } = new URL(req.url)
  const userId = searchParams.get('id')
  if (!userId || !USER_ID.test(userId)) return NextResponse.json({ error: 'Missing user id' }, { status: 400 })
  if (userId === access.user.id)
    return NextResponse.json({ error: 'You cannot delete your own account here.' }, { status: 400 })

  const adminClient = createAdminClient()
  const { error } = await adminClient.auth.admin.deleteUser(userId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ success: true })
}

// PATCH — confirm email / reset password / ban
export async function PATCH(req: NextRequest) {
  const access = await requirePlatformAdmin()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  let body: { userId?: unknown; action?: unknown; value?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
  const { userId, action, value } = body
  if (typeof userId !== 'string' || !USER_ID.test(userId))
    return NextResponse.json({ error: 'Missing user id' }, { status: 400 })
  const adminClient = createAdminClient()

  if (action === 'confirm_email') {
    const { error } = await adminClient.auth.admin.updateUserById(userId, { email_confirm: true })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  }

  if (action === 'reset_password') {
    if (typeof value !== 'string' || value.length < 8 || value.length > 72)
      return NextResponse.json({ error: 'Password must be 8 to 72 characters.' }, { status: 400 })
    const { error } = await adminClient.auth.admin.updateUserById(userId, { password: value })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  }

  if (action === 'ban') {
    if (userId === access.user.id)
      return NextResponse.json({ error: 'You cannot ban your own account.' }, { status: 400 })
    const { error } = await adminClient.auth.admin.updateUserById(userId, {
      ban_duration: value ? '876600h' : 'none',
    })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
}
