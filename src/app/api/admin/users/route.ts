import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

// Independent admin auth — checks a secret token, not Supabase session
function checkAdminToken(req: NextRequest) {
  const token = req.headers.get('x-admin-token')
  return token === process.env.ADMIN_SECRET_TOKEN
}

// GET — list all users with their school info
export async function GET(req: NextRequest) {
  if (!checkAdminToken(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })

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
  if (!checkAdminToken(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })

  const { searchParams } = new URL(req.url)
  const userId = searchParams.get('id')
  if (!userId) return NextResponse.json({ error: 'Missing user id' }, { status: 400 })

  const adminClient = createAdminClient()
  const { error } = await adminClient.auth.admin.deleteUser(userId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ success: true })
}

// PATCH — confirm email / reset password / ban
export async function PATCH(req: NextRequest) {
  if (!checkAdminToken(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })

  const body = await req.json()
  const { userId, action, value } = body
  const adminClient = createAdminClient()

  if (action === 'confirm_email') {
    const { error } = await adminClient.auth.admin.updateUserById(userId, { email_confirm: true })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (action === 'reset_password') {
    const { error } = await adminClient.auth.admin.updateUserById(userId, { password: value })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (action === 'ban') {
    const { error } = await adminClient.auth.admin.updateUserById(userId, {
      ban_duration: value ? '876600h' : 'none',
    })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
