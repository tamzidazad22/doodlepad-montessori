import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  requirePlatformAdmin,
  isSuperAdmin,
  isPlatformAdmin,
  PRIMARY_SUPER_ADMIN_EMAIL,
} from '@/lib/admin-access'
import {
  PlatformRole,
  ROLE_CONFIGS,
  ROLE_DEFAULT_PERMISSIONS,
  canActorEditTarget,
  canActorAssignRole,
} from '@/lib/role-hierarchy'
import { isRetiredStudentAccount } from '@/lib/auth/roles'

const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface TargetContext {
  role: PlatformRole
  schoolId: string | null
  isPrimarySuperAdmin: boolean
}

// Helper to resolve a user's target context (role, school, primary flag)
export function resolveUserContext(
  u: {
    id: string
    email?: string | null
    app_metadata?: Record<string, unknown>
    user_metadata?: Record<string, unknown>
  },
  schools: Array<{ id: string; operator_id: string | null }>,
  staff: Array<{ user_id: string | null; email?: string | null; school_id: string }>,
  families: Array<{ user_id: string | null; email?: string | null; school_id: string }>,
  accounts: Array<{ user_id: string; school_id: string }>,
  students: Array<{ student_email?: string | null; school_id: string }>,
  operators: Array<{ user_id: string | null; email?: string | null; school_id: string; status?: string | null }> = [],
): TargetContext {
  const email = u.email?.toLowerCase() ?? ''
  const isPrimary = email === PRIMARY_SUPER_ADMIN_EMAIL.toLowerCase()

  // 1. Check the explicit role and normalize. Privileged roles come only from server-controlled
  //    app_metadata; user-editable user_metadata may only supply a legacy non-privileged role.
  //    Anything else falls through to the verified DB memberships below.
  const appRole = typeof u.app_metadata?.role === 'string' ? u.app_metadata.role : undefined
  const legacyUserRole = typeof u.user_metadata?.role === 'string' ? u.user_metadata.role : undefined
  const rawRole =
    appRole ??
    (legacyUserRole === 'parent' || legacyUserRole === 'teacher_guide' || legacyUserRole === 'teacher'
      ? legacyUserRole
      : undefined)

  let explicitRole: PlatformRole | undefined
  if (rawRole === 'operator') {
    explicitRole = 'school_admin'
  } else if (rawRole === 'teacher_guide') {
    explicitRole = 'teacher'
  } else if (rawRole && rawRole in ROLE_CONFIGS) {
    explicitRole = rawRole as PlatformRole
  }

  let role: PlatformRole
  let schoolId: string | null = (u.app_metadata?.school_id as string) || null

  const operatorSchool = schools.find((s) => s.operator_id === u.id)
  const coOperatorRecord = operators.find(
    (o) =>
      o.status === 'active' &&
      (o.user_id === u.id || (email && o.email?.toLowerCase() === email)),
  )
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

  if (isSuperAdmin(u)) {
    role = 'super_admin'
  } else if (isPlatformAdmin(u) || explicitRole === 'admin') {
    role = 'admin'
  } else if (explicitRole && explicitRole in ROLE_CONFIGS) {
    role = explicitRole
    if (!schoolId) {
      schoolId =
        operatorSchool?.id ||
        coOperatorRecord?.school_id ||
        staffRow?.school_id ||
        familyRow?.school_id ||
        accountRow?.school_id ||
        studentRow?.school_id ||
        null
    }
  } else if (operatorSchool) {
    role = 'school_admin'
    schoolId = operatorSchool.id
  } else if (coOperatorRecord) {
    role = 'school_admin'
    schoolId = coOperatorRecord.school_id
  } else if (staffRow) {
    role = 'teacher'
    schoolId = staffRow.school_id
  } else if (familyRow) {
    role = 'parent'
    schoolId = familyRow.school_id
  } else if (accountRow || studentRow) {
    // Retired student logins and hidden kiosk PIN identities rank as the lowest role.
    role = 'parent'
    schoolId = accountRow?.school_id || studentRow?.school_id || null
  } else {
    // Default fallback: lowest rank in the hierarchy
    role = 'parent'
  }

  return {
    role,
    schoolId,
    isPrimarySuperAdmin: isPrimary,
  }
}

// GET — list all users, resolved into their role hierarchy level, permissions, and school.
export async function GET() {
  const access = await requirePlatformAdmin()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const adminClient = createAdminClient()

  const { data: { users }, error: usersError } = await adminClient.auth.admin.listUsers()
  if (usersError) return NextResponse.json({ error: usersError.message }, { status: 500 })

  const [schoolsRes, studentsRes, staffRes, familiesRes, accountsRes, operatorsRes] = await Promise.all([
    adminClient.from('schools').select('id, name, philosophy, operator_id'),
    adminClient.from('students').select('school_id, status, student_email'),
    adminClient.from('staff_members').select('school_id, user_id, email, name'),
    adminClient.from('families').select('school_id, user_id, email, name'),
    adminClient.from('student_accounts').select('school_id, user_id'),
    adminClient.from('school_operators').select('school_id, user_id, email, status'),
  ])
  const schools = schoolsRes.data ?? []
  const students = studentsRes.data ?? []
  const staff = staffRes.data ?? []
  const families = familiesRes.data ?? []
  const accounts = accountsRes.data ?? []
  const operators = operatorsRes.data ?? []

  const schoolById = new Map(
    schools.map((s) => [s.id, { id: s.id, name: s.name, philosophy: s.philosophy }]),
  )

  const actor = {
    role: access.role,
    schoolId: null,
  }

  // Hidden kiosk PIN identities (student_accounts) are not people who sign in, so they are not listed.
  const kioskUserIds = new Set<string>(accounts.map((a: { user_id: string }) => a.user_id))
  type ListedUser = NonNullable<Parameters<typeof isRetiredStudentAccount>[0]> & { id: string }
  const enriched = users
    .filter((u: ListedUser) => !kioskUserIds.has(u.id) && !isRetiredStudentAccount(u))
    .map((u) => {
    const targetCtx = resolveUserContext(u, schools, staff, families, accounts, students, operators)
    const school = targetCtx.schoolId ? schoolById.get(targetCtx.schoolId) ?? null : null

    // Determine permissions: from app_metadata or defaults for role
    const permissions: string[] =
      Array.isArray(u.app_metadata?.permissions) && u.app_metadata.permissions.length > 0
        ? (u.app_metadata.permissions as string[])
        : ROLE_DEFAULT_PERMISSIONS[targetCtx.role] ?? []

    // Full name resolution
    const staffRow = staff.find((s) => s.user_id === u.id || (u.email && s.email?.toLowerCase() === u.email.toLowerCase()))
    const familyRow = families.find((f) => f.user_id === u.id || (u.email && f.email?.toLowerCase() === u.email.toLowerCase()))
    const fullName: string =
      (u.user_metadata?.full_name as string) ||
      staffRow?.name ||
      familyRow?.name ||
      ''

    // Calculate edit/delete permissions based on hierarchy rules:
    // "each level can edit people below them or at their level"
    const editCheck = canActorEditTarget(actor, {
      role: targetCtx.role,
      schoolId: targetCtx.schoolId,
      isPrimarySuperAdmin: targetCtx.isPrimarySuperAdmin,
      id: u.id,
      actorId: access.user.id,
    })

    const canDelete =
      u.id !== access.user.id &&
      !targetCtx.isPrimarySuperAdmin &&
      editCheck.allowed &&
      (access.role === 'super_admin' || targetCtx.role !== 'super_admin')

    const opSchoolId = targetCtx.schoolId
    const studentCount = opSchoolId
      ? students.filter((s) => s.school_id === opSchoolId).length
      : 0
    const activeStudents = opSchoolId
      ? students.filter((s) => s.school_id === opSchoolId && s.status === 'active').length
      : 0

    return {
      id: u.id,
      email: u.email,
      fullName,
      created_at: u.created_at,
      last_sign_in_at: u.last_sign_in_at,
      email_confirmed_at: u.email_confirmed_at,
      banned_until: u.banned_until,
      role: targetCtx.role,
      roleConfig: ROLE_CONFIGS[targetCtx.role],
      permissions,
      school,
      studentCount,
      activeStudents,
      isPrimarySuperAdmin: targetCtx.isPrimarySuperAdmin,
      canEdit: editCheck.allowed,
      editDisabledReason: editCheck.reason || null,
      canDelete,
    }
  })

  return NextResponse.json({
    users: enriched,
    schools: schools.map((s) => ({ id: s.id, name: s.name, philosophy: s.philosophy })),
    actorRole: access.role,
    actorId: access.user.id,
    actorEmail: access.user.email,
  })
}

// POST — create a new user with chosen role, school, and permissions according to hierarchy
export async function POST(req: NextRequest) {
  const access = await requirePlatformAdmin()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  let body: {
    email?: string
    password?: string
    fullName?: string
    role?: PlatformRole
    schoolId?: string | null
    permissions?: string[]
    confirmEmail?: boolean
  }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const { email, password, fullName, role, schoolId, permissions, confirmEmail = true } = body

  if (!email || !email.includes('@')) {
    return NextResponse.json({ error: 'Valid email is required.' }, { status: 400 })
  }
  if (!password || password.length < 8 || password.length > 72) {
    return NextResponse.json({ error: 'Password must be between 8 and 72 characters.' }, { status: 400 })
  }
  if (!role || !(role in ROLE_CONFIGS)) {
    return NextResponse.json({ error: 'Valid role is required.' }, { status: 400 })
  }

  // Hierarchy validation: actor cannot assign a role higher than their own rank
  if (!canActorAssignRole(access.role, role)) {
    return NextResponse.json(
      { error: `You cannot create a user with a higher rank than your own (${ROLE_CONFIGS[role].label}).` },
      { status: 403 },
    )
  }

  // If school-scoped role, verify schoolId if provided
  const adminClient = createAdminClient()
  if (schoolId) {
    const { data: school } = await adminClient.from('schools').select('id').eq('id', schoolId).maybeSingle()
    if (!school) {
      return NextResponse.json({ error: 'Selected school was not found.' }, { status: 400 })
    }
  }

  const assignedPermissions =
    Array.isArray(permissions) && permissions.length > 0
      ? permissions
      : ROLE_DEFAULT_PERMISSIONS[role]

  // Create Auth User
  const { data: created, error: createError } = await adminClient.auth.admin.createUser({
    email: email.trim().toLowerCase(),
    password,
    email_confirm: confirmEmail,
    user_metadata: {
      full_name: (fullName || '').trim(),
    },
    app_metadata: {
      role,
      permissions: assignedPermissions,
      school_id: schoolId || null,
    },
  })

  if (createError || !created.user) {
    return NextResponse.json({ error: createError?.message || 'Failed to create user' }, { status: 500 })
  }

  const newUserId = created.user.id

  // Synchronize school and role tables
  try {
    if (schoolId) {
      if (role === 'school_admin') {
        // Link as school operator
        await adminClient.from('schools').update({ operator_id: newUserId }).eq('id', schoolId)
      } else if (role === 'teacher') {
        await adminClient.from('staff_members').upsert(
          {
            school_id: schoolId,
            user_id: newUserId,
            email: email.trim().toLowerCase(),
            name: fullName?.trim() || email.split('@')[0],
            role: 'teacher_guide',
            status: 'active',
          },
          { onConflict: 'school_id,email' },
        )
      } else if (role === 'parent') {
        await adminClient.from('families').upsert(
          {
            school_id: schoolId,
            user_id: newUserId,
            email: email.trim().toLowerCase(),
            name: fullName?.trim() || email.split('@')[0],
            status: 'active',
          },
          { onConflict: 'school_id,email' },
        )
      }
    }
  } catch (syncErr) {
    console.error('Error synchronizing user role with domain tables:', syncErr)
  }

  return NextResponse.json({
    success: true,
    user: {
      id: newUserId,
      email: created.user.email,
      role,
    },
  })
}

// DELETE — delete a user with hierarchy check
export async function DELETE(req: NextRequest) {
  const access = await requirePlatformAdmin()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const { searchParams } = new URL(req.url)
  const userId = searchParams.get('id')
  if (!userId || !USER_ID.test(userId)) return NextResponse.json({ error: 'Missing user id' }, { status: 400 })
  if (userId === access.user.id)
    return NextResponse.json({ error: 'You cannot delete your own account here.' }, { status: 400 })

  const adminClient = createAdminClient()
  const { data: targetUser, error: fetchError } = await adminClient.auth.admin.getUserById(userId)
  if (fetchError || !targetUser.user) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  const targetEmail = (targetUser.user.email || '').toLowerCase()
  if (targetEmail === PRIMARY_SUPER_ADMIN_EMAIL.toLowerCase()) {
    return NextResponse.json({ error: 'The Super Admin account cannot be deleted.' }, { status: 403 })
  }

  const [schoolsRes, staffRes, familiesRes, accountsRes, studentsRes, operatorsRes] = await Promise.all([
    adminClient.from('schools').select('id, operator_id'),
    adminClient.from('staff_members').select('school_id, user_id, email'),
    adminClient.from('families').select('school_id, user_id, email'),
    adminClient.from('student_accounts').select('school_id, user_id'),
    adminClient.from('students').select('school_id, student_email'),
    adminClient.from('school_operators').select('school_id, user_id, email, status'),
  ])

  const targetCtx = resolveUserContext(
    targetUser.user,
    schoolsRes.data ?? [],
    staffRes.data ?? [],
    familiesRes.data ?? [],
    accountsRes.data ?? [],
    studentsRes.data ?? [],
    operatorsRes.data ?? [],
  )

  const check = canActorEditTarget(
    { role: access.role },
    {
      role: targetCtx.role,
      schoolId: targetCtx.schoolId,
      isPrimarySuperAdmin: targetCtx.isPrimarySuperAdmin,
      id: userId,
      actorId: access.user.id,
    },
  )

  if (!check.allowed) {
    return NextResponse.json({ error: check.reason || 'Not authorized to delete this user.' }, { status: 403 })
  }

  const { error } = await adminClient.auth.admin.deleteUser(userId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ success: true })
}

// PATCH — update role, permissions, password, email confirmation, or ban status with hierarchy enforcement
export async function PATCH(req: NextRequest) {
  const access = await requirePlatformAdmin()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  let body: {
    userId?: unknown
    action?: unknown
    value?: unknown
    role?: unknown
    schoolId?: unknown
    permissions?: unknown
    fullName?: unknown
  }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
  const { userId, action, value } = body
  if (typeof userId !== 'string' || !USER_ID.test(userId))
    return NextResponse.json({ error: 'Missing user id' }, { status: 400 })

  const adminClient = createAdminClient()
  const { data: targetData, error: targetError } = await adminClient.auth.admin.getUserById(userId)
  if (targetError || !targetData.user) {
    return NextResponse.json({ error: 'Target user not found' }, { status: 404 })
  }

  const targetUser = targetData.user
  const targetEmail = (targetUser.email || '').toLowerCase()
  const isTargetPrimary = targetEmail === PRIMARY_SUPER_ADMIN_EMAIL.toLowerCase()

  const [schoolsRes, staffRes, familiesRes, accountsRes, studentsRes, operatorsRes] = await Promise.all([
    adminClient.from('schools').select('id, operator_id, module_visibility'),
    adminClient.from('staff_members').select('school_id, user_id, email'),
    adminClient.from('families').select('school_id, user_id, email'),
    adminClient.from('student_accounts').select('school_id, user_id'),
    adminClient.from('students').select('school_id, student_email'),
    adminClient.from('school_operators').select('school_id, user_id, email, status'),
  ])

  const targetCtx = resolveUserContext(
    targetUser,
    schoolsRes.data ?? [],
    staffRes.data ?? [],
    familiesRes.data ?? [],
    accountsRes.data ?? [],
    studentsRes.data ?? [],
    operatorsRes.data ?? [],
  )

  // Hierarchy check on target user: "each level can edit people below them or at their level"
  const check = canActorEditTarget(
    { role: access.role },
    {
      role: targetCtx.role,
      schoolId: targetCtx.schoolId,
      isPrimarySuperAdmin: isTargetPrimary,
      id: userId,
      actorId: access.user.id,
    },
  )

  if (!check.allowed) {
    return NextResponse.json({ error: check.reason || 'Forbidden by role hierarchy.' }, { status: 403 })
  }

  // Action: update_role_and_permissions
  if (action === 'update_role_and_permissions') {
    const newRole = body.role as PlatformRole | undefined
    const newSchoolId = (typeof body.schoolId === 'string' ? body.schoolId : null)
    const newPermissions = Array.isArray(body.permissions) ? (body.permissions as string[]) : undefined
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : undefined

    if (!newRole || !(newRole in ROLE_CONFIGS)) {
      return NextResponse.json({ error: 'Valid role is required.' }, { status: 400 })
    }

    // Protection: Primary Super Admin cannot be demoted from super_admin
    if (isTargetPrimary && newRole !== 'super_admin') {
      return NextResponse.json({ error: 'The primary Super Admin role cannot be demoted.' }, { status: 400 })
    }

    // Hierarchy rule: actor can only assign roles at their level or below
    if (!canActorAssignRole(access.role, newRole)) {
      return NextResponse.json(
        { error: `You cannot assign a role higher than your own (${ROLE_CONFIGS[newRole].label}).` },
        { status: 403 },
      )
    }

    const finalPermissions = newPermissions ?? ROLE_DEFAULT_PERMISSIONS[newRole]
    const effectiveSchoolId = newSchoolId ?? targetCtx.schoolId
    const selectedSchool = effectiveSchoolId
      ? schoolsRes.data?.find((school) => school.id === effectiveSchoolId)
      : null
    const moduleVisibility = selectedSchool?.module_visibility
    const isMicroschool =
      typeof moduleVisibility === 'object' &&
      moduleVisibility !== null &&
      !Array.isArray(moduleVisibility) &&
      moduleVisibility.school_model === 'microschool'
    const microschoolUserRole =
      newRole === 'school_admin'
        ? 'operator'
        : newRole === 'teacher'
          ? 'teacher_guide'
          : newRole === 'parent'
            ? 'parent'
            : newRole

    // Update Auth User
    const updatePayload: {
      app_metadata: Record<string, unknown>
      user_metadata?: Record<string, unknown>
    } = {
      app_metadata: {
        ...(targetUser.app_metadata || {}),
        role: newRole,
        permissions: finalPermissions,
        school_id: newSchoolId,
      },
    }

    if (fullName !== undefined || isMicroschool) {
      updatePayload.user_metadata = {
        ...(targetUser.user_metadata || {}),
        ...(fullName !== undefined ? { full_name: fullName } : {}),
        ...(isMicroschool ? { role: microschoolUserRole } : {}),
      }
    }

    const { error: updateError } = await adminClient.auth.admin.updateUserById(userId, updatePayload)
    if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 })

    // Synchronize school / staff / families / student_accounts associations
    try {
      if (newSchoolId) {
        if (newRole === 'school_admin') {
          const { error: schoolSyncError } = await adminClient
            .from('schools')
            .update({ operator_id: userId })
            .eq('id', newSchoolId)
          if (schoolSyncError) {
            return NextResponse.json({ error: 'The school operator could not be updated.' }, { status: 500 })
          }
        } else if (newRole === 'teacher') {
          const { error: staffSyncError } = await adminClient.from('staff_members').upsert(
            {
              school_id: newSchoolId,
              user_id: userId,
              email: targetEmail,
              name: fullName || targetEmail.split('@')[0],
              role: 'teacher_guide',
              status: 'active',
            },
            { onConflict: 'school_id,email' },
          )
          if (staffSyncError) {
            return NextResponse.json({ error: 'The staff roster could not be updated.' }, { status: 500 })
          }
        } else if (newRole === 'parent') {
          const { error: familySyncError } = await adminClient.from('families').upsert(
            {
              school_id: newSchoolId,
              user_id: userId,
              email: targetEmail,
              name: fullName || targetEmail.split('@')[0],
              status: 'active',
            },
            { onConflict: 'school_id,email' },
          )
          if (familySyncError) {
            return NextResponse.json({ error: 'The family roster could not be updated.' }, { status: 500 })
          }
          if (isMicroschool) {
            const { error: staffDeactivateError } = await adminClient
              .from('staff_members')
              .update({ status: 'inactive' })
              .eq('school_id', newSchoolId)
              .eq('user_id', userId)
            if (staffDeactivateError) {
              return NextResponse.json({ error: 'The previous staff role could not be deactivated.' }, { status: 500 })
            }
          }
        }
      }
    } catch (syncErr) {
      console.error('Error synchronizing domain tables:', syncErr)
      return NextResponse.json({ error: 'The role associations could not be updated.' }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  }

  // Action: confirm_email
  if (action === 'confirm_email') {
    const { error } = await adminClient.auth.admin.updateUserById(userId, { email_confirm: true })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  }

  // Action: reset_password
  if (action === 'reset_password') {
    if (typeof value !== 'string' || value.length < 8 || value.length > 72)
      return NextResponse.json({ error: 'Password must be 8 to 72 characters.' }, { status: 400 })
    const { error } = await adminClient.auth.admin.updateUserById(userId, { password: value })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  }

  // Action: ban
  if (action === 'ban') {
    if (userId === access.user.id)
      return NextResponse.json({ error: 'You cannot ban your own account.' }, { status: 400 })
    if (isTargetPrimary)
      return NextResponse.json({ error: 'The Super Admin account cannot be banned.' }, { status: 403 })

    const { error } = await adminClient.auth.admin.updateUserById(userId, {
      ban_duration: value ? '876600h' : 'none',
    })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
}
