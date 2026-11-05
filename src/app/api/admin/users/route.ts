import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requirePlatformAdmin } from '@/lib/admin-access'

const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// GET — list all users, each resolved to the school they belong to and their role.
// A user links to a school as operator (schools.operator_id), teacher (staff_members),
// parent (families) or student (student_accounts), with an email fallback.
export async function GET() {
  const access = await requirePlatformAdmin()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const adminClient = createAdminClient()

  const { data: { users }, error: usersError } = await adminClient.auth.admin.listUsers()
  if (usersError) return NextResponse.json({ error: usersError.message }, { status: 500 })

  const [schoolsRes, studentsRes, staffRes, familiesRes, accountsRes] = await Promise.all([
    adminClient.from('schools').select('id, name, philosophy, operator_id'),
    adminClient.from('students').select('school_id, status, student_email'),
    adminClient.from('staff_members').select('school_id, user_id, email'),
    adminClient.from('families').select('school_id, user_id, email'),
    adminClient.from('student_accounts').select('school_id, user_id'),
  ])
  const schools = schoolsRes.data ?? []
  const students = studentsRes.data ?? []
  const staff = staffRes.data ?? []
  const families = familiesRes.data ?? []
  const accounts = accountsRes.data ?? []

  const schoolById = new Map(
    schools.map((s) => [s.id, { id: s.id, name: s.name, philosophy: s.philosophy }]),
  )

  const enriched = users.map((u) => {
    const email = u.email?.toLowerCase() ?? ''
    let role: 'operator' | 'teacher' | 'parent' | 'student' | null = null
    let schoolId: string | null = null

    const operatorSchool = schools.find((s) => s.operator_id === u.id)
    if (operatorSchool) {
      role = 'operator'
      schoolId = operatorSchool.id
    } else {
      const staffRow =
        staff.find((s) => s.user_id === u.id) ||
        (email ? staff.find((s) => s.email?.toLowerCase() === email) : undefined)
      const familyRow =
        families.find((f) => f.user_id === u.id) ||
        (email ? families.find((f) => f.email?.toLowerCase() === email) : undefined)
      const accountRow = accounts.find((a) => a.user_id === u.id)
      const studentRow = email
        ? students.find((s) => s.student_email?.toLowerCase() === email)
        : undefined

      if (staffRow) {
        role = 'teacher'
        schoolId = staffRow.school_id
      } else if (familyRow) {
        role = 'parent'
        schoolId = familyRow.school_id
      } else if (accountRow) {
        role = 'student'
        schoolId = accountRow.school_id
      } else if (studentRow) {
        role = 'student'
        schoolId = studentRow.school_id
      }
    }

    const school = schoolId ? schoolById.get(schoolId) ?? null : null
    const opSchoolId = operatorSchool?.id
    const studentCount = opSchoolId
      ? students.filter((s) => s.school_id === opSchoolId).length
      : 0
    const activeStudents = opSchoolId
      ? students.filter((s) => s.school_id === opSchoolId && s.status === 'active').length
      : 0

    return {
      id: u.id,
      email: u.email,
      created_at: u.created_at,
      last_sign_in_at: u.last_sign_in_at,
      email_confirmed_at: u.email_confirmed_at,
      banned_until: u.banned_until,
      role,
      school,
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
