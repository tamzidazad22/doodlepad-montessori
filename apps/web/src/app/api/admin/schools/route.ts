import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requirePlatformAdmin } from '@/lib/admin-access'
import { isMissingColumn } from '@/lib/admission-access'
import { isMultiProgramEnabled } from '@/lib/programs-server'
import { emailConfigured, sendEmail } from '@/lib/email'
import { operatorWelcomeEmail } from '@/lib/email-templates'
import { siteOrigin } from '@/lib/site-origin'
import {
  calculateSchoolMrr,
  calculateOverdueInvoices,
  calculateLastActivityAt,
} from '@/lib/admin-school-health'
import {
  normalizeModuleVisibility,
  detectArchetype,
  isSchoolArchetype,
  preserveSchoolModel,
  ARCHETYPE_PRESETS,
  type ModuleVisibility,
} from '@/lib/modules'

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

function selectAdminSchools(admin: ReturnType<typeof createAdminClient>, includeMultiProgram = true) {
  return includeMultiProgram
    ? admin.from('schools').select('id, name, philosophy, operator_id, created_at, module_visibility, time_zone, multi_program')
    : admin.from('schools').select('id, name, philosophy, operator_id, created_at, module_visibility, time_zone')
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
    (async () => {
      const result = await selectAdminSchools(adminClient)
      return isMissingColumn(result.error) ? selectAdminSchools(adminClient, false) : result
    })(),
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
        multi_program: isMultiProgramEnabled(s),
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

  return NextResponse.json({
    schools: enriched,
    users: candidateUsers,
    isSuperAdmin: access.isSuperAdmin,
    actorEmail: access.user.email,
    actorRole: access.role,
  })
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
    archetype?: unknown
    module_visibility?: unknown
    moduleVisibility?: unknown
    time_zone?: unknown
    timeZone?: unknown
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
  const rawTimeZone = body.time_zone ?? body.timeZone
  const timeZone = typeof rawTimeZone === 'string' && isValidTimeZone(rawTimeZone.trim()) ? rawTimeZone.trim() : 'America/Chicago'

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

  const explicitModel = isSchoolArchetype(body.archetype) ? body.archetype : undefined
  const rawVisibility = body.module_visibility ?? body.moduleVisibility
  const preset = explicitModel && explicitModel !== 'custom' ? ARCHETYPE_PRESETS[explicitModel] : ARCHETYPE_PRESETS.microschool
  const initialFlags = rawVisibility === undefined ? preset : normalizeModuleVisibility(rawVisibility)
  const initialVisibility = { ...initialFlags, school_model: explicitModel ?? detectArchetype(initialFlags) }
  delete initialVisibility.onboarding_completed_at

  // Create the school record linked to this operator
  const { data: school, error: schoolError } = await adminClient
    .from('schools')
    .insert({
      name: schoolName,
      philosophy,
      operator_id: operatorUserId,
      module_visibility: initialVisibility,
      time_zone: timeZone,
    })
    .select('id, name, philosophy, created_at, operator_id, module_visibility, time_zone')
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
    multi_program?: unknown
    module_visibility?: unknown
    moduleVisibility?: unknown
    time_zone?: unknown
    timeZone?: unknown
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

  // Older installations can persist visibility before the standalone column exists.
  const fetchSchool = (includeMultiProgram: boolean) =>
    selectAdminSchools(adminClient, includeMultiProgram).eq('id', schoolId).maybeSingle()
  const result = await fetchSchool(true)
  const hasMultiProgramColumn = !isMissingColumn(result.error)
  const { data: existingSchool, error: schoolFetchErr } = hasMultiProgramColumn ? result : await fetchSchool(false)

  if (schoolFetchErr || !existingSchool) {
    return NextResponse.json({ error: 'School not found' }, { status: 404 })
  }

  const updates: {
    name?: string
    philosophy?: string
    operator_id?: string | null
    multi_program?: boolean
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
  if (body.multi_program !== undefined) {
    updates.multi_program = Boolean(body.multi_program)
  }
  const enabledByVisibility = isMultiProgramEnabled({ module_visibility: updates.module_visibility })
  if (enabledByVisibility) updates.multi_program = true
  if (updates.multi_program !== undefined && !hasMultiProgramColumn) {
    if (!updates.module_visibility || updates.multi_program !== enabledByVisibility) {
      return NextResponse.json({ error: 'Save multi-program settings through school capabilities.' }, { status: 503 })
    }
    delete updates.multi_program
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
    fetchSchool(hasMultiProgramColumn),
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
    multi_program: isMultiProgramEnabled(schoolRow),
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
