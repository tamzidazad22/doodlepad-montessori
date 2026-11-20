import { fileURLToPath } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTypescript, fakeDatabase } from './helpers/load-typescript.mjs'

const loadStaff = (tables) =>
  loadTypescript(fileURLToPath(new URL('../src/lib/staff.ts', import.meta.url)), {
    '@/lib/supabase/admin': { createAdminClient: () => fakeDatabase(tables) },
    '@/lib/auth/roles': { isOperatorRole: (r) => r === 'operator' || r === 'co_operator' || r === 'admin' },
  })

test('invited staff matched by email is reconciled and returns school_id', async () => {
  const tables = {
    staff_members: [
      {
        id: 's1',
        school_id: 'school-1',
        user_id: null,
        email: 'teacher@example.com',
        role: 'teacher_guide',
        status: 'invited',
        updated_at: '2026-01-01',
      },
    ],
    invitations: [
      {
        id: 'i1',
        school_id: 'school-1',
        role: 'teacher_guide',
        email: 'teacher@example.com',
        accepted_at: null,
        accepted_user_id: null,
        revoked_at: null,
      },
    ],
  }

  const { getSchoolIdForTeachingUser } = loadStaff(tables)
  const user = { id: 'user-1', email: 'teacher@example.com', app_metadata: {}, user_metadata: {} }

  const schoolId = await getSchoolIdForTeachingUser(user, 'teacher_guide')
  assert.equal(schoolId, 'school-1')

  assert.equal(tables.staff_members[0].status, 'active')
  assert.equal(tables.staff_members[0].user_id, 'user-1')

  assert.equal(tables.invitations[0].accepted_user_id, 'user-1')
  assert.ok(tables.invitations[0].accepted_at)
})

test('invited staff matched by user_id is promoted to active', async () => {
  const tables = {
    staff_members: [
      {
        id: 's1',
        school_id: 'school-1',
        user_id: 'user-1',
        email: 'teacher@example.com',
        role: 'teacher_guide',
        status: 'invited',
        updated_at: '2026-01-01',
      },
    ],
  }

  const { getSchoolIdForTeachingUser } = loadStaff(tables)
  const user = { id: 'user-1', email: 'teacher@example.com', app_metadata: {}, user_metadata: {} }

  const schoolId = await getSchoolIdForTeachingUser(user, 'teacher_guide')
  assert.equal(schoolId, 'school-1')
  assert.equal(tables.staff_members[0].status, 'active')
})

test('already-active staff returns school_id unchanged', async () => {
  const tables = {
    staff_members: [
      {
        id: 's1',
        school_id: 'school-1',
        user_id: 'user-1',
        email: 'teacher@example.com',
        role: 'teacher_guide',
        status: 'active',
        updated_at: '2026-01-01',
      },
    ],
  }

  const { getSchoolIdForTeachingUser } = loadStaff(tables)
  const user = { id: 'user-1', email: 'teacher@example.com', app_metadata: {}, user_metadata: {} }

  const schoolId = await getSchoolIdForTeachingUser(user, 'teacher_guide')
  assert.equal(schoolId, 'school-1')
  assert.equal(tables.staff_members[0].status, 'active')
})

test('inactive staff is not activated and returns null', async () => {
  const tables = {
    staff_members: [
      {
        id: 's1',
        school_id: 'school-1',
        user_id: 'user-1',
        email: 'teacher@example.com',
        role: 'teacher_guide',
        status: 'inactive',
        updated_at: '2026-01-01',
      },
    ],
  }

  const { getSchoolIdForTeachingUser } = loadStaff(tables)
  const user = { id: 'user-1', email: 'teacher@example.com', app_metadata: {}, user_metadata: {} }

  const schoolId = await getSchoolIdForTeachingUser(user, 'teacher_guide')
  assert.equal(schoolId, null)
  assert.equal(tables.staff_members[0].status, 'inactive')
})

test('no matching staff returns null', async () => {
  const tables = { staff_members: [] }

  const { getSchoolIdForTeachingUser } = loadStaff(tables)
  const user = { id: 'user-1', email: 'teacher@example.com', app_metadata: {}, user_metadata: {} }

  const schoolId = await getSchoolIdForTeachingUser(user, 'teacher_guide')
  assert.equal(schoolId, null)
})
