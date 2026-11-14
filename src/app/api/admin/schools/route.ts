import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requirePlatformAdmin } from '@/lib/admin-access'

function generateTemporaryPassword(): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz'
  let random = ''
  for (let i = 0; i < 8; i++) {
    random += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return `Doodlepad-${random}!`
}

// GET — list schools (clients) with their operator and counts. Platform admins only.
export async function GET() {
  const access = await requirePlatformAdmin()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const adminClient = createAdminClient()

  const [{ data: { users } }, schoolsRes, studentsRes, staffRes, familiesRes] = await Promise.all([
    adminClient.auth.admin.listUsers(),
    adminClient.from('schools').select('id, name, philosophy, operator_id, created_at'),
    adminClient.from('students').select('school_id, status'),
    adminClient.from('staff_members').select('school_id'),
    adminClient.from('families').select('school_id'),
  ])

  const emailById = new Map((users ?? []).map((u) => [u.id, u.email]))
  const schools = schoolsRes.data ?? []
  const students = studentsRes.data ?? []
  const staff = staffRes.data ?? []
  const families = familiesRes.data ?? []

  const enriched = schools
    .map((s) => ({
      id: s.id,
      name: s.name,
      philosophy: s.philosophy,
      created_at: s.created_at,
      operator_email: emailById.get(s.operator_id) ?? null,
      students: students.filter((st) => st.school_id === s.id).length,
      activeStudents: students.filter((st) => st.school_id === s.id && st.status === 'active').length,
      teachers: staff.filter((t) => t.school_id === s.id).length,
      families: families.filter((f) => f.school_id === s.id).length,
    }))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  return NextResponse.json({ schools: enriched })
}

// POST — create client profile & provision school. Platform admins only.
export async function POST(req: NextRequest) {
  const access = await requirePlatformAdmin()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  let body: {
    schoolName?: unknown
    operatorEmail?: unknown
    contactName?: unknown
    philosophy?: unknown
    password?: unknown
    pilotRequestId?: unknown
  }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
  }

  const schoolName = typeof body.schoolName === 'string' ? body.schoolName.trim() : ''
  const operatorEmail = typeof body.operatorEmail === 'string' ? body.operatorEmail.trim().toLowerCase() : ''
  const contactName = typeof body.contactName === 'string' ? body.contactName.trim() : ''
  const philosophy = typeof body.philosophy === 'string' && body.philosophy.trim() ? body.philosophy.trim().toLowerCase() : 'classical'
  const customPassword = typeof body.password === 'string' ? body.password.trim() : ''
  const pilotRequestId = typeof body.pilotRequestId === 'string' ? body.pilotRequestId.trim() : ''

  if (!schoolName || schoolName.length > 120) {
    return NextResponse.json({ error: 'Please enter a school name between 1 and 120 characters.' }, { status: 400 })
  }

  if (!operatorEmail || !operatorEmail.includes('@') || !operatorEmail.includes('.')) {
    return NextResponse.json({ error: 'Please enter a valid operator email address.' }, { status: 400 })
  }

  if (customPassword && customPassword.length < 8) {
    return NextResponse.json({ error: 'Password must be at least 8 characters long.' }, { status: 400 })
  }

  const adminClient = createAdminClient()
  const finalPassword = customPassword || generateTemporaryPassword()

  // Check if an operator user already exists
  const { data: { users }, error: listUsersError } = await adminClient.auth.admin.listUsers()
  if (listUsersError) {
    return NextResponse.json({ error: `Failed to check users: ${listUsersError.message}` }, { status: 500 })
  }

  const existingUser = users.find((u) => u.email?.toLowerCase() === operatorEmail)
  let operatorUserId: string

  if (existingUser) {
    // Check if this user already operates a school
    const { data: existingSchool } = await adminClient
      .from('schools')
      .select('id, name')
      .eq('operator_id', existingUser.id)
      .maybeSingle()

    if (existingSchool) {
      return NextResponse.json({
        error: `A school ("${existingSchool.name}") is already operated by ${operatorEmail}. Each client school must have a unique operator account.`
      }, { status: 400 })
    }

    operatorUserId = existingUser.id

    // Update metadata and ensure role is operator
    const { error: updateError } = await adminClient.auth.admin.updateUserById(operatorUserId, {
      password: finalPassword,
      email_confirm: true,
      user_metadata: {
        ...existingUser.user_metadata,
        role: 'operator',
        school_name: schoolName,
        full_name: contactName || existingUser.user_metadata?.full_name,
      }
    })

    if (updateError) {
      return NextResponse.json({ error: `Failed to update operator: ${updateError.message}` }, { status: 400 })
    }
  } else {
    // Create new operator user with confirmed email
    const { data: newUser, error: createError } = await adminClient.auth.admin.createUser({
      email: operatorEmail,
      password: finalPassword,
      email_confirm: true,
      user_metadata: {
        role: 'operator',
        school_name: schoolName,
        full_name: contactName,
      }
    })

    if (createError || !newUser.user) {
      return NextResponse.json({ error: createError?.message || 'Failed to create operator user.' }, { status: 400 })
    }

    operatorUserId = newUser.user.id
  }

  // Create the school record linked to this operator
  const { data: school, error: schoolError } = await adminClient
    .from('schools')
    .insert({
      name: schoolName,
      philosophy,
      operator_id: operatorUserId,
    })
    .select('id, name, philosophy, created_at, operator_id')
    .single()

  if (schoolError || !school) {
    return NextResponse.json({ error: schoolError?.message || 'Failed to provision school record.' }, { status: 500 })
  }

  // If this client profile was created from a pilot request, mark it as won
  if (pilotRequestId) {
    await adminClient
      .from('pilot_requests')
      .update({ status: 'won' })
      .eq('id', pilotRequestId)
  }

  return NextResponse.json({
    success: true,
    school,
    operator: {
      id: operatorUserId,
      email: operatorEmail,
      contactName: contactName || null,
      temporaryPassword: finalPassword,
      isExistingUser: Boolean(existingUser),
    },
  })
}
