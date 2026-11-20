import { fileURLToPath } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTypescript } from './helpers/load-typescript.mjs'

const lib = loadTypescript(fileURLToPath(new URL('../src/lib/roles-users.ts', import.meta.url)), {})

function sampleUsers() {
  return lib.consolidateSchoolUsers({
    operator: { id: 'op1', email: 'Owner@School.com' },
    staff: [
      { id: 's1', name: 'Jane Guide', email: 'jane@s.com', role: 'teacher_guide', status: 'active', user_id: 'u-jane' },
      { id: 's2', name: 'Tom Teach', email: 'tom@s.com', role: 'teacher_guide', status: 'invited', user_id: null },
    ],
    students: [
      {
        id: 'st1',
        first_name: 'Amy',
        last_name: 'Lee',
        grade_level: '3',
        status: 'active',
        login_identifier: 'amy.lee',
        pin: '1234',
      },
    ],
    families: [
      { id: 'f1', name: 'The Smiths', email: 'smith@fam.com', user_id: 'u-smith', status: 'active' },
      { id: 'f2', name: 'The Jones', email: 'jones@fam.com', user_id: null, status: 'active' },
    ],
    invitations: [
      // Duplicates the invited staff member tom@s.com -> must NOT become a separate row.
      { id: 'inv1', email: 'tom@s.com', role: 'teacher_guide', token: 'tok1', accepted_at: null, revoked_at: null },
      // Standalone pending parent invitation.
      { id: 'inv2', email: 'newparent@fam.com', role: 'parent', token: 'tok2', accepted_at: null, revoked_at: null },
      // Already accepted -> not pending.
      { id: 'inv3', email: 'done@fam.com', role: 'parent', token: 'tok3', accepted_at: '2020-01-01', revoked_at: null },
    ],
  })
}

test('operator access gating: a non-operator is redirected to their role home', async () => {
  const pagePath = fileURLToPath(new URL('../src/app/(dashboard)/roles/page.tsx', import.meta.url))
  let redirectedTo = null
  let adminTouched = false

  const page = loadTypescript(pagePath, {
    'react/jsx-runtime': { jsx: () => null, jsxs: () => null, Fragment: Symbol('Fragment') },
    'next/navigation': {
      redirect: (path) => {
        redirectedTo = path
        throw new Error('REDIRECT')
      },
    },
    '@/lib/auth/request-user': {
      getRequestUser: async () => ({ id: 'u1', email: 'parent@x.com', app_metadata: { role: 'parent' } }),
    },
    '@/lib/auth/roles': {
      getUserRole: () => 'parent',
      getRoleHomePath: (role) => (role === 'parent' ? '/parents' : '/dashboard'),
      isOperatorRole: (role) => role === 'operator' || role === 'co_operator' || role === 'admin',
    },
    '@/lib/supabase/admin': {
      createAdminClient: () => {
        adminTouched = true
        throw new Error('should not fetch for a non-operator')
      },
    },
    '@/lib/roles-users': { consolidateSchoolUsers: () => [] },
    './SchoolUsersClient': { default: () => null },
  })

  await assert.rejects(() => page.default({}), /REDIRECT/)
  assert.equal(redirectedTo, '/parents')
  assert.equal(adminTouched, false)
})

test('consolidateSchoolUsers merges every source into an ordered roster', () => {
  const users = sampleUsers()

  // Order: operator, staff, parents, students, standalone invitations.
  assert.deepEqual(
    users.map((u) => u.kind),
    ['operator', 'staff', 'staff', 'parent', 'parent', 'student', 'invitation'],
  )
  assert.equal(users.length, 7)

  const operator = users.find((u) => u.kind === 'operator')
  assert.equal(operator.roleKey, 'operator')
  assert.equal(operator.status, 'active')
  assert.equal(operator.email, 'owner@school.com')

  const active = users.find((u) => u.staffId === 's1')
  const invited = users.find((u) => u.staffId === 's2')
  assert.equal(active.status, 'active')
  assert.equal(invited.status, 'invited')

  const joinedParent = users.find((u) => u.familyId === 'f1')
  const pendingParent = users.find((u) => u.familyId === 'f2')
  assert.equal(joinedParent.status, 'active')
  assert.equal(pendingParent.status, 'invited')

  const student = users.find((u) => u.kind === 'student')
  assert.equal(student.roleKey, 'student')
  assert.equal(student.login, 'amy.lee')
  assert.equal(student.hasPin, true)
  assert.equal(student.subMeta, 'Grade 3')
  assert.equal(student.status, 'active')

  // The invitation that duplicates tom@s.com is dropped; only the standalone + non-accepted remains.
  const invitations = users.filter((u) => u.kind === 'invitation')
  assert.equal(invitations.length, 1)
  assert.equal(invitations[0].email, 'newparent@fam.com')
  assert.equal(invitations[0].roleKey, 'parent')
  assert.equal(invitations[0].inviteToken, 'tok2')
})

test('filterRoleUsers searches name/email/login and respects role + status', () => {
  const users = sampleUsers()

  // Login handle match (student).
  const byLogin = lib.filterRoleUsers(users, { search: 'amy' })
  assert.equal(byLogin.length, 1)
  assert.equal(byLogin[0].kind, 'student')

  // Email match (case-insensitive, trimmed).
  const byEmail = lib.filterRoleUsers(users, { search: '  JANE@S.COM ' })
  assert.equal(byEmail.length, 1)
  assert.equal(byEmail[0].staffId, 's1')

  // Role filter.
  assert.equal(lib.filterRoleUsers(users, { role: 'staff' }).length, 2)

  // Status filter: invited staff s2, pending parent f2, standalone invitation inv2.
  assert.equal(lib.filterRoleUsers(users, { status: 'invited' }).length, 3)
})

test('roleCounts totals each role key plus the overall count', () => {
  const counts = lib.roleCounts(sampleUsers())
  assert.equal(counts.all, 7)
  assert.equal(counts.operator, 1)
  assert.equal(counts.staff, 2)
  // Two family rows + the standalone parent invitation.
  assert.equal(counts.parent, 3)
  assert.equal(counts.student, 1)
})

test('inviteLinkFor builds a safe, encoded join link', () => {
  assert.equal(lib.inviteLinkFor('https://school.test', 'tok-abc'), 'https://school.test/join?token=tok-abc')
  // Trailing slash on origin is normalised.
  assert.equal(lib.inviteLinkFor('https://school.test/', 'tok'), 'https://school.test/join?token=tok')
  // Token is URL-encoded.
  assert.equal(lib.inviteLinkFor('https://school.test', 'a b/c'), 'https://school.test/join?token=a%20b%2Fc')
  // Missing pieces degrade to an empty string instead of a broken link.
  assert.equal(lib.inviteLinkFor('https://school.test', ''), '')
  assert.equal(lib.inviteLinkFor('', 'tok'), '')
})
