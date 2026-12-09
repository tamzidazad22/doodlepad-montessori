import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const path = (file) => fileURLToPath(new URL(`../src/lib/${file}`, import.meta.url))
const hierarchy = loadTypescript(path('role-hierarchy.ts'))
const roles = loadTypescript(path('auth/roles.ts'))

test('role hierarchy ranks are strictly ordered from Level 1 (super_admin) to Level 6 (student)', () => {
  const { ROLE_CONFIGS, ALL_ROLES } = hierarchy
  assert.equal(ALL_ROLES.length, 6)
  assert.equal(ROLE_CONFIGS.super_admin.rank, 1)
  assert.equal(ROLE_CONFIGS.admin.rank, 2)
  assert.equal(ROLE_CONFIGS.school_admin.rank, 3)
  assert.equal(ROLE_CONFIGS.teacher.rank, 4)
  assert.equal(ROLE_CONFIGS.parent.rank, 5)
  assert.equal(ROLE_CONFIGS.student.rank, 6)

  // Verify rank ordering
  for (let i = 0; i < ALL_ROLES.length - 1; i++) {
    const current = ROLE_CONFIGS[ALL_ROLES[i]].rank
    const next = ROLE_CONFIGS[ALL_ROLES[i + 1]].rank
    assert.ok(current < next, `${ALL_ROLES[i]} (${current}) should outrank ${ALL_ROLES[i + 1]} (${next})`)
  }
})

test('canActorEditTarget allows editing people at or below actor level, but blocks higher ranks', () => {
  const { canActorEditTarget } = hierarchy

  // Super admin (rank 1) can edit everyone
  for (const role of ['super_admin', 'admin', 'school_admin', 'teacher', 'parent', 'student']) {
    const res = canActorEditTarget({ role: 'super_admin' }, { role })
    assert.equal(res.allowed, true, `super_admin should be able to edit ${role}`)
  }

  // Admin (rank 2) can edit rank 2, 3, 4, 5, 6
  for (const role of ['admin', 'school_admin', 'teacher', 'parent', 'student']) {
    const res = canActorEditTarget({ role: 'admin' }, { role })
    assert.equal(res.allowed, true, `admin should be able to edit ${role}`)
  }
  // Admin CANNOT edit super_admin (rank 1)
  const adminVsSuper = canActorEditTarget({ role: 'admin' }, { role: 'super_admin' })
  assert.equal(adminVsSuper.allowed, false)
  assert.match(adminVsSuper.reason, /Platform Admins cannot modify a Super Admin/i)

  // School admin (rank 3) can edit rank 3, 4, 5, 6 within their school
  const schoolA = 'school-a-1111'
  const schoolB = 'school-b-2222'
  assert.equal(
    canActorEditTarget({ role: 'school_admin', schoolId: schoolA }, { role: 'teacher', schoolId: schoolA }).allowed,
    true,
  )
  assert.equal(
    canActorEditTarget({ role: 'school_admin', schoolId: schoolA }, { role: 'parent', schoolId: schoolA }).allowed,
    true,
  )
  assert.equal(
    canActorEditTarget({ role: 'school_admin', schoolId: schoolA }, { role: 'student', schoolId: schoolA }).allowed,
    true,
  )

  // School admin CANNOT edit platform admin or super admin
  assert.equal(
    canActorEditTarget({ role: 'school_admin', schoolId: schoolA }, { role: 'admin' }).allowed,
    false,
  )
  assert.equal(
    canActorEditTarget({ role: 'school_admin', schoolId: schoolA }, { role: 'super_admin' }).allowed,
    false,
  )

  // School admin CANNOT edit users in a different school
  const otherSchool = canActorEditTarget(
    { role: 'school_admin', schoolId: schoolA },
    { role: 'teacher', schoolId: schoolB },
  )
  assert.equal(otherSchool.allowed, false)
  assert.match(otherSchool.reason, /within your own school/i)

  // Teachers (rank 4) cannot edit school_admin (rank 3), admin (rank 2), or super_admin (rank 1)
  assert.equal(canActorEditTarget({ role: 'teacher' }, { role: 'school_admin' }).allowed, false)
  assert.equal(canActorEditTarget({ role: 'teacher' }, { role: 'admin' }).allowed, false)
  assert.equal(canActorEditTarget({ role: 'teacher' }, { role: 'super_admin' }).allowed, false)
})

test('primary super admin account is protected from non-super-admin editing', () => {
  const { canActorEditTarget } = hierarchy

  const attemptByAdmin = canActorEditTarget(
    { role: 'admin' },
    { role: 'super_admin', isPrimarySuperAdmin: true },
  )
  assert.equal(attemptByAdmin.allowed, false)

  const attemptBySuperAdmin = canActorEditTarget(
    { role: 'super_admin' },
    { role: 'super_admin', isPrimarySuperAdmin: true },
  )
  assert.equal(attemptBySuperAdmin.allowed, true)
})

test('canActorAssignRole enforces that actors can only assign roles at their level or below', () => {
  const { canActorAssignRole } = hierarchy

  // Super admin can assign all roles
  for (const r of ['super_admin', 'admin', 'school_admin', 'teacher', 'parent', 'student']) {
    assert.equal(canActorAssignRole('super_admin', r), true)
  }

  // Admin can assign admin, school_admin, teacher, parent, student; NOT super_admin
  assert.equal(canActorAssignRole('admin', 'super_admin'), false)
  assert.equal(canActorAssignRole('admin', 'admin'), true)
  assert.equal(canActorAssignRole('admin', 'school_admin'), true)
  assert.equal(canActorAssignRole('admin', 'teacher'), true)
  assert.equal(canActorAssignRole('admin', 'parent'), true)
  assert.equal(canActorAssignRole('admin', 'student'), true)

  // School admin cannot assign admin or super_admin
  assert.equal(canActorAssignRole('school_admin', 'super_admin'), false)
  assert.equal(canActorAssignRole('school_admin', 'admin'), false)
  assert.equal(canActorAssignRole('school_admin', 'school_admin'), true)
  assert.equal(canActorAssignRole('school_admin', 'teacher'), true)
})

test('default permissions are populated for all roles', () => {
  const { ROLE_DEFAULT_PERMISSIONS, ALL_ROLES, PERMISSION_DEFINITIONS } = hierarchy

  for (const role of ALL_ROLES) {
    const perms = ROLE_DEFAULT_PERMISSIONS[role]
    assert.ok(Array.isArray(perms), `permissions for ${role} should be an array`)
    assert.ok(perms.length > 0, `permissions for ${role} should not be empty`)

    // Verify all permission IDs exist in PERMISSION_DEFINITIONS
    const validIds = new Set(PERMISSION_DEFINITIONS.map((p) => p.id))
    for (const pid of perms) {
      assert.ok(validIds.has(pid), `permission ${pid} must be defined`)
    }
  }

  // Super Admin has all permissions
  assert.equal(ROLE_DEFAULT_PERMISSIONS.super_admin.length, PERMISSION_DEFINITIONS.length)
})

test('getUserRole bridges teacher and school_admin to appropriate app routes', () => {
  assert.equal(roles.getUserRole({ app_metadata: { role: 'teacher' } }), 'teacher_guide')
  assert.equal(roles.getUserRole({ app_metadata: { role: 'teacher_guide' } }), 'teacher_guide')
  assert.equal(roles.getUserRole({ app_metadata: { role: 'school_admin' } }), 'operator')
  assert.equal(roles.getUserRole({ app_metadata: { role: 'parent' } }), 'parent')
  assert.equal(roles.getUserRole({ app_metadata: { role: 'student' } }), 'student')
  assert.equal(roles.getUserRole(null), 'operator')
})
