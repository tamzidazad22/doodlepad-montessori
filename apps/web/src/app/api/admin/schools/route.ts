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
import {
  buildMontessoriPreset,
  preserveSchoolModel,
  type ModuleVisibility,
} from '@/lib/modules'
import { parseEnvironmentsInput, schoolEnvironments } from '@/lib/montessori-environments'

function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz })
    return true
  } catch {
    return false
  }
}

function generateTemporaryPassword(): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz'
  let random = ''
  for (let i = 0; i < 8; i++) {
    random += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return `Doodlepad-${random}!`
}

function selectAdminSchools(admin: ReturnType<typeof createAdminClient>) {
  return admin.from('schools').select('id, name, philosophy, operator_id, created_at, module_visibility, time_zone')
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
    selectAdminSchools(adminClient),
    adminClient.from('students').select('school_id, status'),
    adminClient.from('staff_members').select('school_id'),
    Promise.resolve(adminClient.from('families').select('school_id,policies_consented_at')).catch(() => ({ data: null })),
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
  const families = (familiesRes as unknown as { data: Array<{ school_id: string; policies_consented_at?: string | null }> | null }).data ?? []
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
        time_zone: (s as { time_zone?: string | null }).time_zone || 'America/Chicago',
        operator_email: emailById.get(s.operator_id) ?? null,
        students: students.filter((st) => st.school_id === s.id).length,
        activeStudents: students.filter((st) => st.school_id === s.id && st.status === 'active').length,
        teachers: staff.filter((t) => t.school_id === s.id).length,
        families: families.filter((f) => f.school_id === s.id).length,
        consentedFamilies: families.filter((f) => f.school_id === s.id && Boolean(f.policies_consented_at)).length,
        mrr,
        mrrAmount,
        overdueInvoices,
        lastActivityAt,
        module_visibility: (s as { module_visibility?: unknown }).module_visibility ?? null,
        environments: schoolEnvironments((s as { module_visibility?: unknown }).module_visibility),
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
      // Only server-controlled app_metadata is shown as the role; user_metadata is user-editable.
      role: (typeof u.app_metadata?.role === 'string' && u.app_metadata.role) || 'user',
    }))
    .filter((u) => Boolean(u.email))
    .sort((a, b) => a.email.localeCompare(b.email))

  return NextResponse.json({
    schools: enriched,
    users: candidateUsers,
    isSuperAdmin: access.isSuperAdmin,
    actorEmail: access.user.email,
    actorRole: access.role,
  })
}

type CreateSchoolErrorField = 'schoolName' | 'operatorEmail' | 'password' | 'environments' | 'timeZone'

function errorResponse(status: number, error: string, field?: CreateSchoolErrorField, code?: string) {
  return NextResponse.json({ error, ...(field ? { field } : {}), ...(code ? { code } : {}) }, { status })
}

function isDuplicateUserError(error: { message?: string; code?: string } | null | undefined): boolean {
  if (!error) return false
  if (error.code === 'email_exists' || error.code === 'user_already_exists' || error.code === '23505') return true
  return /already (been )?registered|already exists|duplicate key/i.test(error.message || '')
}

const DEFAULT_SCHOOL_TIME_ZONE = 'America/New_York'

// POST — create a Montessori school and its operator account. Platform admins only.
// Legacy `archetype`, `philosophy` and `module_visibility` fields from older clients are ignored:
// every new school gets the Montessori preset for the environments it offers.
export async function POST(req: NextRequest) {
  const access = await requirePlatformAdmin()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  let body: {
    schoolName?: unknown
    operatorEmail?: unknown
    contactName?: unknown
    password?: unknown
    pilotRequestId?: unknown
    environments?: unknown
    time_zone?: unknown
    timeZone?: unknown
  }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
  }
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
  }

  const schoolName = typeof body.schoolName === 'string' ? body.schoolName.trim() : ''
  const operatorEmail = typeof body.operatorEmail === 'string' ? body.operatorEmail.trim().toLowerCase() : ''
  const contactName = typeof body.contactName === 'string' ? body.contactName.trim() : ''
  const customPassword = typeof body.password === 'string' ? body.password.trim() : ''
  const pilotRequestId = typeof body.pilotRequestId === 'string' ? body.pilotRequestId.trim() : ''
  const rawTimeZone = body.time_zone ?? body.timeZone

  if (!schoolName || schoolName.length > 120) {
    return errorResponse(400, 'Please enter a school name between 1 and 120 characters.', 'schoolName')
  }

  if (!operatorEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(operatorEmail)) {
    return errorResponse(400, 'Please enter a valid operator email address.', 'operatorEmail')
  }

  const environmentsInput = parseEnvironmentsInput(body.environments)
  if (!environmentsInput.ok) {
    return errorResponse(400, environmentsInput.error, 'environments')
  }
  const environments = environmentsInput.environments

  let timeZone = DEFAULT_SCHOOL_TIME_ZONE
  if (rawTimeZone !== undefined && rawTimeZone !== null && rawTimeZone !== '') {
    if (typeof rawTimeZone !== 'string' || !isValidTimeZone(rawTimeZone.trim())) {
      return errorResponse(400, 'Choose a valid time zone.', 'timeZone')
    }
    timeZone = rawTimeZone.trim()
  }

  if (customPassword && customPassword.length < 8) {
    return errorResponse(400, 'Password must be at least 8 characters long.', 'password')
  }

  const adminClient = createAdminClient()
  const finalPassword = customPassword || generateTemporaryPassword()

  // 1. Find an existing account for this email.
  const { data: { users }, error: listUsersError } = await adminClient.auth.admin.listUsers()
  if (listUsersError) {
    return errorResponse(500, `Could not check existing accounts: ${listUsersError.message}`)
  }

  const existingUser = (users ?? []).find((u: { email?: string | null }) => u.email?.toLowerCase() === operatorEmail)
  let operatorUser: { id: string; app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown> }

  if (existingUser) {
    // 2a. One operator account per school: the operator workspace resolves a single owned school.
    // `.limit(1)` rather than `.maybeSingle()`, which errors when the account already owns several.
    const { data: ownedSchools, error: ownedError } = await adminClient
      .from('schools')
      .select('id, name')
      .eq('operator_id', existingUser.id)
      .limit(1)
    if (ownedError) {
      return errorResponse(500, `Could not check the operator's schools: ${ownedError.message}`)
    }
    const ownedSchool = Array.isArray(ownedSchools) ? ownedSchools[0] : null
    if (ownedSchool) {
      return errorResponse(
        409,
        `${operatorEmail} already runs "${ownedSchool.name}". Use a different operator email for this school.`,
        'operatorEmail',
        'operator_has_school',
      )
    }

    const appRole =
      existingUser.app_metadata?.role === 'super_admin' || existingUser.app_metadata?.role === 'admin'
        ? existingUser.app_metadata.role
        : 'operator'
    const app_metadata = { ...existingUser.app_metadata, role: appRole }
    const user_metadata = {
      ...existingUser.user_metadata,
      role: 'operator',
      school_name: schoolName,
      full_name: contactName || existingUser.user_metadata?.full_name,
    }

    // The role that grants access lives in server-controlled app_metadata. A platform admin
    // keeps their admin role; user_metadata.role is display-only.
    const { data: updated, error: updateError } = await adminClient.auth.admin.updateUserById(existingUser.id, {
      password: finalPassword,
      email_confirm: true,
      app_metadata,
      user_metadata,
    })
    if (updateError) {
      return errorResponse(500, `Could not update the operator account: ${updateError.message}`)
    }
    operatorUser = {
      id: existingUser.id,
      app_metadata: updated?.user?.app_metadata ?? app_metadata,
      user_metadata: updated?.user?.user_metadata ?? user_metadata,
    }
  } else {
    // 2b. Create the operator account with a confirmed email.
    const { data: newUser, error: createUserError } = await adminClient.auth.admin.createUser({
      email: operatorEmail,
      password: finalPassword,
      email_confirm: true,
      app_metadata: { role: 'operator' },
      user_metadata: {
        role: 'operator',
        school_name: schoolName,
        full_name: contactName,
      },
    })

    if (createUserError || !newUser?.user) {
      if (isDuplicateUserError(createUserError)) {
        return errorResponse(409, `An account for ${operatorEmail} already exists. Refresh and try again.`, 'operatorEmail', 'duplicate_email')
      }
      return errorResponse(500, createUserError?.message || 'Could not create the operator account.')
    }
    operatorUser = {
      id: newUser.user.id,
      app_metadata: newUser.user.app_metadata ?? { role: 'operator' },
      user_metadata: newUser.user.user_metadata ?? {},
    }
  }

  // 3. schools.operator_id references the database's auth.users(id). Accounts managed in Supabase
  // Auth are not there until synced, so make sure the row exists (same id) before the insert.
  const { error: syncError } = await adminClient.auth.admin.syncUserToDatabase({
    id: operatorUser.id,
    email: operatorEmail,
    password: finalPassword,
    email_confirm: true,
    app_metadata: operatorUser.app_metadata ?? { role: 'operator' },
    user_metadata: operatorUser.user_metadata ?? {},
  })
  if (syncError) {
    if (syncError.code === 'email_conflict') {
      return errorResponse(
        409,
        `${operatorEmail} belongs to a different account in the school database, so it can't be linked automatically. Use a different operator email or contact engineering.`,
        'operatorEmail',
        'email_conflict',
      )
    }
    return errorResponse(500, `Could not save the operator account to the school database: ${syncError.message}`)
  }

  // 4. Create the school with the Montessori preset for its environments.
  const initialVisibility = buildMontessoriPreset(environments)
  delete initialVisibility.onboarding_completed_at

  const { data: school, error: schoolError } = await adminClient
    .from('schools')
    .insert({
      name: schoolName,
      philosophy: 'montessori',
      operator_id: operatorUser.id,
      module_visibility: initialVisibility,
      time_zone: timeZone,
    })
    .select('id, name, philosophy, created_at, operator_id, module_visibility, time_zone')
    .single()

  if (schoolError || !school) {
    if (schoolError?.code === '23503') {
      return errorResponse(500, 'The operator account is missing from the school database, so the school could not be linked to it. Please try again.')
    }
    if (schoolError?.code === '23505') {
      return errorResponse(409, 'A school with these details already exists.', 'schoolName', 'duplicate_school')
    }
    return errorResponse(500, schoolError?.message || 'Could not create the school record.')
  }

  // If this school was created from a pilot request, mark it as won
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
    school: { ...school, environments },
    emailSent,
    emailError,
    operator: {
      id: operatorUser.id,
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
    module_visibility?: unknown
    moduleVisibility?: unknown
    time_zone?: unknown
    timeZone?: unknown
    environments?: unknown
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

  const fetchSchool = () => selectAdminSchools(adminClient).eq('id', schoolId).maybeSingle()
  const { data: existingSchool, error: schoolFetchErr } = await fetchSchool()

  if (schoolFetchErr || !existingSchool) {
    return NextResponse.json({ error: 'School not found' }, { status: 404 })
  }

  const updates: {
    name?: string
    philosophy?: string
    operator_id?: string | null
    module_visibility?: ModuleVisibility
    time_zone?: string
  } = {}

  const rawTimeZone = body.time_zone !== undefined ? body.time_zone : body.timeZone
  if (rawTimeZone !== undefined) {
    if (typeof rawTimeZone === 'string' && isValidTimeZone(rawTimeZone.trim())) {
      updates.time_zone = rawTimeZone.trim()
    } else {
      return NextResponse.json({ error: 'Invalid time zone' }, { status: 400 })
    }
  }

  let rawVisibility: unknown = undefined
  if (body.module_visibility !== undefined) {
    rawVisibility = body.module_visibility
  } else if (body.moduleVisibility !== undefined) {
    rawVisibility = body.moduleVisibility
  }

  if (rawVisibility !== undefined) {
    updates.module_visibility = preserveSchoolModel(rawVisibility, existingSchool.module_visibility)
  }

  if (body.environments !== undefined) {
    const environmentsInput = parseEnvironmentsInput(body.environments)
    if (!environmentsInput.ok) {
      return NextResponse.json({ error: environmentsInput.error, field: 'environments' }, { status: 400 })
    }
    const base = updates.module_visibility ?? preserveSchoolModel(undefined, existingSchool.module_visibility)
    updates.module_visibility = { ...base, environments: environmentsInput.environments }
  }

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
  let newOperatorPassword: string | null = null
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
    // `.limit(1)`: `.maybeSingle()` errors (and reads as "no school") when the user owns several.
    const { data: otherSchools } = await adminClient
      .from('schools')
      .select('id, name')
      .eq('operator_id', targetUserId)
      .neq('id', schoolId)
      .limit(1)
    const otherSchool = Array.isArray(otherSchools) ? otherSchools[0] : null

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
      const { data: otherSchools } = await adminClient
        .from('schools')
        .select('id, name')
        .eq('operator_id', existingUser.id)
        .neq('id', schoolId)
        .limit(1)
      const otherSchool = Array.isArray(otherSchools) ? otherSchools[0] : null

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
      newOperatorPassword = tempPassword
    }
  }

  // schools.operator_id references the database's auth.users(id): make sure the assigned account
  // is there (same id) before the update, or the foreign key rejects it.
  if (updates.operator_id) {
    const { data: operatorData, error: operatorErr } = await adminClient.auth.admin.getUserById(updates.operator_id)
    if (operatorErr || !operatorData?.user?.email) {
      return NextResponse.json({ error: 'Selected operator user not found.' }, { status: 400 })
    }
    const { error: syncError } = await adminClient.auth.admin.syncUserToDatabase({
      id: updates.operator_id,
      email: operatorData.user.email,
      ...(newOperatorPassword ? { password: newOperatorPassword } : {}),
      email_confirm: Boolean(operatorData.user.email_confirmed_at),
      app_metadata: operatorData.user.app_metadata ?? {},
      user_metadata: operatorData.user.user_metadata ?? {},
    })
    if (syncError) {
      const message = syncError.code === 'email_conflict'
        ? `${operatorData.user.email} belongs to a different account in the school database, so it can't be linked automatically.`
        : `Could not save the operator account to the school database: ${syncError.message}`
      return NextResponse.json({ error: message }, { status: syncError.code === 'email_conflict' ? 409 : 500 })
    }
  }

  if (Object.keys(updates).length > 0) {
    // Last-write-wins: platform admins are the only writers here, so no optimistic
    // concurrency guard (the previous jsonb equality filter produced false 409s).
    const { error } = await adminClient.from('schools').update(updates).eq('id', schoolId)
    if (error) {
      return NextResponse.json({ error: error.message || 'Failed to update school.' }, { status: 500 })
    }
  }

  // Fetch enriched school details
  const [{ data: { users } }, updatedSchoolRes, studentsRes, staffRes, familiesRes] = await Promise.all([
    adminClient.auth.admin.listUsers(),
    fetchSchool(),
    adminClient.from('students').select('school_id, status').eq('school_id', schoolId),
    adminClient.from('staff_members').select('school_id').eq('school_id', schoolId),
    adminClient.from('families').select('school_id,policies_consented_at').eq('school_id', schoolId),
  ])

  const emailById = new Map((users ?? []).map((u) => [u.id, u.email]))
  const schoolRow = updatedSchoolRes.data ?? existingSchool
  const students = studentsRes.data ?? []
  const staff = staffRes.data ?? []
  const families = (familiesRes.data ?? []) as Array<{ school_id: string; policies_consented_at?: string | null }>

  const enrichedSchool = {
    id: schoolRow.id,
    name: schoolRow.name,
    philosophy: schoolRow.philosophy,
    operator_id: schoolRow.operator_id ?? null,
    created_at: schoolRow.created_at,
    time_zone: (schoolRow as { time_zone?: string | null }).time_zone || 'America/Chicago',
    operator_email: schoolRow.operator_id ? (emailById.get(schoolRow.operator_id) ?? null) : null,
    students: students.length,
    activeStudents: students.filter((st) => st.status === 'active').length,
    teachers: staff.length,
    families: families.length,
    consentedFamilies: families.filter((f) => Boolean(f.policies_consented_at)).length,
    module_visibility: (schoolRow as { module_visibility?: unknown }).module_visibility ?? null,
    environments: schoolEnvironments((schoolRow as { module_visibility?: unknown }).module_visibility),
  }

  return NextResponse.json({
    success: true,
    school: enrichedSchool,
  })
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// DELETE — permanently delete a school, clean up dependent records, and purge associated users. Super admins only.
export async function DELETE(req: NextRequest) {
  const access = await requirePlatformAdmin()
  if ('error' in access) {
    return NextResponse.json({ error: access.error }, { status: access.status })
  }

  if (!access.isSuperAdmin) {
    return NextResponse.json({ error: 'Only Super Admins can delete schools.' }, { status: 403 })
  }

  let schoolId: string | null = null

  // 1. Try URL search params (?id=...)
  try {
    if (req.nextUrl?.searchParams) {
      schoolId = req.nextUrl.searchParams.get('id')
    } else if (req.url) {
      const parsed = new URL(req.url, 'http://localhost')
      schoolId = parsed.searchParams.get('id')
    }
  } catch {
    // Fall back to request body
  }

  // 2. Try JSON body ({ id: string })
  if (!schoolId) {
    try {
      const body = await req.json()
      if (body && typeof body.id === 'string') {
        schoolId = body.id
      }
    } catch {
      // Body not present or invalid JSON
    }
  }

  if (schoolId) {
    schoolId = schoolId.trim()
  }

  if (!schoolId || !UUID_REGEX.test(schoolId)) {
    return NextResponse.json({ error: 'A valid school ID is required.' }, { status: 400 })
  }

  const adminClient = createAdminClient()

  // Fetch the school by id
  const { data: school, error: schoolFetchErr } = await adminClient
    .from('schools')
    .select('id, name, operator_id')
    .eq('id', schoolId)
    .maybeSingle()

  if (schoolFetchErr || !school) {
    return NextResponse.json({ error: 'School not found' }, { status: 404 })
  }

  // Clean up dependent tables that may lack foreign key ON DELETE CASCADE
  // Order of deletion respects foreign key dependencies
  const childTables = [
    'school_curriculum_ai_usage',
    'curriculum_imports',
    'learning_artifacts',
    'learning_events',
    'learning_files',
    'family_learning_updates',
    'learning_work',
    'learning_records',
    'learning_session_history',
    'learning_sessions',
    'learning_activities',
    'curriculum_plans',
    'curriculum_subjects',
    'curriculum_catalog',
    'school_class_history',
    'school_classes',
    'invoice_checkouts',
  ]

  for (const table of childTables) {
    try {
      await adminClient.from(table).delete().eq('school_id', schoolId)
    } catch {
      // Table may not exist or not have records; proceed
    }
  }

  // Delete the school record from schools table
  const { error: deleteErr } = await adminClient.from('schools').delete().eq('id', schoolId)
  if (deleteErr) {
    return NextResponse.json(
      { error: deleteErr.message || 'Failed to delete school.' },
      { status: 500 }
    )
  }

  // If the school had an operator_id or users associated with school_id,
  // permanently purge those user accounts from Supabase Auth so attempting
  // to log in fails with "Invalid login credentials", preventing orphaned users from landing back in /getting-started.
  try {
    const userIdsToDelete = new Set<string>()
    if (school.operator_id) {
      userIdsToDelete.add(school.operator_id)
    }

    for (let page = 1; page <= 100; page += 1) {
      const { data: userData, error: listErr } = await adminClient.auth.admin.listUsers({ page, perPage: 100 })
      if (listErr) break
      const users = userData?.users ?? []
      for (const u of users) {
        const appMeta = u.app_metadata as Record<string, unknown> | undefined
        if (
          appMeta?.school_id === schoolId ||
          (school.operator_id && u.id === school.operator_id)
        ) {
          userIdsToDelete.add(u.id)
        }
      }
      if (users.length < 100) break
    }

    await Promise.allSettled(
      Array.from(userIdsToDelete).map(async (userId) => {
        try {
          const { error } = await adminClient.auth.admin.deleteUser(userId)
          if (error) {
            console.error(`Failed to delete user ${userId} following school deletion:`, error)
          }
        } catch (err) {
          console.error(`Exception deleting user ${userId} following school deletion:`, err)
        }
      })
    )
  } catch (err) {
    console.error('Failed to purge users following school deletion:', err)
  }

  return NextResponse.json({ success: true, deletedSchoolId: schoolId })
}
