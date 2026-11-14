import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requirePlatformAdmin } from '@/lib/admin-access'
import { emailConfigured, sendEmail } from '@/lib/email'
import { operatorWelcomeEmail } from '@/lib/email-templates'
import { siteOrigin } from '@/lib/site-origin'
import {
  calculateSchoolMrr,
  calculateOverdueInvoices,
  calculateLastActivityAt,
} from '@/lib/admin-school-health'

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

  const [
    { data: { users } },
    schoolsRes,
    studentsRes,
    staffRes,
    familiesRes,
    invoicesRes,
    dailyFeedPostsRes,
    dailyFeedEntriesRes,
    attendanceRecordsRes,
    attendanceRes,
  ] = await Promise.all([
    adminClient.auth.admin.listUsers(),
    adminClient.from('schools').select('id, name, philosophy, operator_id, created_at'),
    adminClient.from('students').select('school_id, status'),
    adminClient.from('staff_members').select('school_id'),
    adminClient.from('families').select('school_id'),
    adminClient.from('invoices').select('school_id, amount, status, paid_at, due_date, created_at'),
    Promise.resolve(adminClient.from('daily_feed_posts').select('school_id, created_at')).catch(() => ({ data: null })),
    Promise.resolve(adminClient.from('daily_feed_entries').select('school_id, timestamp, created_at')).catch(() => ({ data: null })),
    Promise.resolve(adminClient.from('attendance_records').select('school_id, created_at, date')).catch(() => ({ data: null })),
    Promise.resolve(adminClient.from('attendance').select('school_id, created_at, date')).catch(() => ({ data: null })),
  ])

  const emailById = new Map((users ?? []).map((u) => [u.id, u.email]))
  const schools = schoolsRes.data ?? []
  const students = studentsRes.data ?? []
  const staff = staffRes.data ?? []
  const families = familiesRes.data ?? []
  const invoices = invoicesRes.data ?? []
  const feedItems = [
    ...((dailyFeedPostsRes?.data as any[]) ?? []),
    ...((dailyFeedEntriesRes?.data as any[]) ?? []),
  ]
  const attendanceItems = [
    ...((attendanceRecordsRes?.data as any[]) ?? []),
    ...((attendanceRes?.data as any[]) ?? []),
  ]

  const now = new Date()

  const enriched = schools
    .map((s) => {
      const { mrr, mrrAmount } = calculateSchoolMrr(invoices, s.id, now)
      const overdueInvoices = calculateOverdueInvoices(invoices, s.id, now)
      const lastActivityAt = calculateLastActivityAt({ feedItems, attendanceItems, schoolId: s.id })

      return {
        id: s.id,
        name: s.name,
        philosophy: s.philosophy,
        operator_id: s.operator_id ?? null,
        created_at: s.created_at,
        operator_email: emailById.get(s.operator_id) ?? null,
        students: students.filter((st) => st.school_id === s.id).length,
        activeStudents: students.filter((st) => st.school_id === s.id && st.status === 'active').length,
        teachers: staff.filter((t) => t.school_id === s.id).length,
        families: families.filter((f) => f.school_id === s.id).length,
        mrr,
        mrrAmount,
        overdueInvoices,
        lastActivityAt,
      }
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  const candidateUsers = (users ?? [])
    .map((u) => ({
      id: u.id,
      email: u.email ?? '',
      name:
        (typeof u.user_metadata?.full_name === 'string' && u.user_metadata.full_name.trim()) ||
        (typeof u.user_metadata?.contactName === 'string' && u.user_metadata.contactName.trim()) ||
        null,
      role:
        (typeof u.app_metadata?.role === 'string' && u.app_metadata.role) ||
        (typeof u.user_metadata?.role === 'string' && u.user_metadata.role) ||
        'user',
    }))
    .filter((u) => Boolean(u.email))
    .sort((a, b) => a.email.localeCompare(b.email))

  return NextResponse.json({ schools: enriched, users: candidateUsers })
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

  let emailSent = false
  let emailError: string | null = null

  if (emailConfigured()) {
    try {
      const loginUrl = `${siteOrigin(req.nextUrl.origin)}/login`
      const emailMessage = operatorWelcomeEmail({
        schoolName,
        contactName: contactName || null,
        email: operatorEmail,
        temporaryPassword: finalPassword,
        loginUrl,
      })
      const emailResult = await sendEmail({
        to: operatorEmail,
        ...emailMessage,
      })
      emailSent = emailResult.sent
      if (!emailResult.sent) {
        emailError = emailResult.message
      }
    } catch (err) {
      console.error('Failed to send operator welcome email:', err)
      emailError = err instanceof Error ? err.message : 'Failed to send welcome email'
    }
  }

  return NextResponse.json({
    success: true,
    school,
    emailSent,
    emailError,
    operator: {
      id: operatorUserId,
      email: operatorEmail,
      contactName: contactName || null,
      temporaryPassword: finalPassword,
      isExistingUser: Boolean(existingUser),
    },
  })
}

// PATCH — update school profile & operator assignment. Platform admins only.
export async function PATCH(req: NextRequest) {
  const access = await requirePlatformAdmin()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  let body: {
    schoolId?: unknown
    name?: unknown
    philosophy?: unknown
    operatorId?: unknown
    operatorEmail?: unknown
    operatorName?: unknown
  }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
  }

  const schoolId = typeof body.schoolId === 'string' ? body.schoolId.trim() : ''
  if (!schoolId) {
    return NextResponse.json({ error: 'schoolId is required' }, { status: 400 })
  }

  const adminClient = createAdminClient()

  // Verify school exists
  const { data: existingSchool, error: schoolFetchErr } = await adminClient
    .from('schools')
    .select('id, name, philosophy, operator_id, created_at')
    .eq('id', schoolId)
    .maybeSingle()

  if (schoolFetchErr || !existingSchool) {
    return NextResponse.json({ error: 'School not found' }, { status: 404 })
  }

  const updates: {
    name?: string
    philosophy?: string
    operator_id?: string | null
  } = {}

  let newName = existingSchool.name
  if (typeof body.name === 'string') {
    const trimmed = body.name.trim()
    if (!trimmed || trimmed.length > 120) {
      return NextResponse.json({ error: 'Please enter a school name between 1 and 120 characters.' }, { status: 400 })
    }
    updates.name = trimmed
    newName = trimmed
  }

  if (typeof body.philosophy === 'string') {
    const trimmed = body.philosophy.trim().toLowerCase()
    if (trimmed) {
      updates.philosophy = trimmed
    }
  }

  // Operator assignment logic
  if (body.operatorId === '' || body.operatorId === null) {
    updates.operator_id = null
  } else if (typeof body.operatorId === 'string' && body.operatorId.trim()) {
    const targetUserId = body.operatorId.trim()

    // Verify target user exists
    const { data: userData, error: userErr } = await adminClient.auth.admin.getUserById(targetUserId)
    if (userErr || !userData.user) {
      return NextResponse.json({ error: 'Selected operator user not found.' }, { status: 400 })
    }

    // Check if user operates another school
    const { data: otherSchool } = await adminClient
      .from('schools')
      .select('id, name')
      .eq('operator_id', targetUserId)
      .neq('id', schoolId)
      .maybeSingle()

    if (otherSchool) {
      return NextResponse.json({
        error: `User is already operator of "${otherSchool.name}". Each school must have a distinct operator.`
      }, { status: 400 })
    }

    updates.operator_id = targetUserId

    // Update user metadata to associate with school
    await adminClient.auth.admin.updateUserById(targetUserId, {
      user_metadata: {
        ...userData.user.user_metadata,
        role: 'operator',
        school_name: newName,
      },
      app_metadata: {
        ...userData.user.app_metadata,
        role: 'school_admin',
        school_id: schoolId,
      }
    })
  } else if (typeof body.operatorEmail === 'string' && body.operatorEmail.trim()) {
    const email = body.operatorEmail.trim().toLowerCase()
    if (!email.includes('@') || !email.includes('.')) {
      return NextResponse.json({ error: 'Please enter a valid operator email address.' }, { status: 400 })
    }

    const { data: { users }, error: listUsersError } = await adminClient.auth.admin.listUsers()
    if (listUsersError) {
      return NextResponse.json({ error: `Failed to check users: ${listUsersError.message}` }, { status: 500 })
    }

    const existingUser = users.find((u) => u.email?.toLowerCase() === email)
    if (existingUser) {
      const { data: otherSchool } = await adminClient
        .from('schools')
        .select('id, name')
        .eq('operator_id', existingUser.id)
        .neq('id', schoolId)
        .maybeSingle()

      if (otherSchool) {
        return NextResponse.json({
          error: `User ${email} is already operator of "${otherSchool.name}". Each school must have a distinct operator.`
        }, { status: 400 })
      }

      updates.operator_id = existingUser.id

      await adminClient.auth.admin.updateUserById(existingUser.id, {
        user_metadata: {
          ...existingUser.user_metadata,
          role: 'operator',
          school_name: newName,
        },
        app_metadata: {
          ...existingUser.app_metadata,
          role: 'school_admin',
          school_id: schoolId,
        }
      })
    } else {
      const tempPassword = generateTemporaryPassword()
      const contactName = typeof body.operatorName === 'string' ? body.operatorName.trim() : ''
      const { data: newUser, error: createError } = await adminClient.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
        user_metadata: {
          role: 'operator',
          school_name: newName,
          full_name: contactName || email.split('@')[0],
        },
        app_metadata: {
          role: 'school_admin',
          school_id: schoolId,
        }
      })

      if (createError || !newUser.user) {
        return NextResponse.json({ error: createError?.message || 'Failed to create operator user.' }, { status: 400 })
      }

      updates.operator_id = newUser.user.id
    }
  }

  if (Object.keys(updates).length > 0) {
    const { error: updateErr } = await adminClient
      .from('schools')
      .update(updates)
      .eq('id', schoolId)

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message || 'Failed to update school.' }, { status: 500 })
    }
  }

  // Fetch enriched school details
  const [{ data: { users } }, updatedSchoolRes, studentsRes, staffRes, familiesRes] = await Promise.all([
    adminClient.auth.admin.listUsers(),
    adminClient.from('schools').select('id, name, philosophy, operator_id, created_at').eq('id', schoolId).single(),
    adminClient.from('students').select('school_id, status').eq('school_id', schoolId),
    adminClient.from('staff_members').select('school_id').eq('school_id', schoolId),
    adminClient.from('families').select('school_id').eq('school_id', schoolId),
  ])

  const emailById = new Map((users ?? []).map((u) => [u.id, u.email]))
  const schoolRow = updatedSchoolRes.data ?? existingSchool
  const students = studentsRes.data ?? []
  const staff = staffRes.data ?? []
  const families = familiesRes.data ?? []

  const enrichedSchool = {
    id: schoolRow.id,
    name: schoolRow.name,
    philosophy: schoolRow.philosophy,
    operator_id: schoolRow.operator_id ?? null,
    created_at: schoolRow.created_at,
    operator_email: schoolRow.operator_id ? (emailById.get(schoolRow.operator_id) ?? null) : null,
    students: students.length,
    activeStudents: students.filter((st) => st.status === 'active').length,
    teachers: staff.length,
    families: families.length,
  }

  return NextResponse.json({
    success: true,
    school: enrichedSchool,
  })
}
