import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import crypto from 'node:crypto'
import { loadTypescript } from './helpers/load-typescript.mjs'
const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const invites = loadTypescript(path('src/lib/invitations.ts'), {
  'server-only': {},
  'node:crypto': crypto,
})
const login = loadTypescript(path('src/lib/auth/student-login.ts'))

test('invitation tokens are long, unique and only their hash is stored', () => {
  const a = invites.newInviteToken(),
    b = invites.newInviteToken()
  assert.notEqual(a, b)
  assert.ok(a.length >= 40)
  assert.notEqual(invites.hashInviteToken(a), a)
  assert.equal(invites.hashInviteToken(a), invites.hashInviteToken(a))
  assert.match(invites.hashInviteToken(a), /^[0-9a-f]{64}$/)
})

test('invitation state distinguishes unusable links', () => {
  const base = {
    id: 'i',
    school_id: 's',
    role: 'parent',
    email: 'p@example.test',
    staff_member_id: null,
    expires_at: '2030-01-01T00:00:00Z',
    accepted_at: null,
    revoked_at: null,
  }
  const now = new Date('2026-06-01T00:00:00Z')
  assert.equal(invites.inviteState(null, now), 'missing')
  assert.equal(invites.inviteState(base, now), 'ok')
  assert.equal(invites.inviteState({ ...base, accepted_at: '2026-01-01' }, now), 'used')
  assert.equal(invites.inviteState({ ...base, revoked_at: '2026-01-01' }, now), 'revoked')
  assert.equal(invites.inviteState({ ...base, expires_at: '2026-05-31T00:00:00Z' }, now), 'expired')
})

test('student usernames map to a private address and the login form accepts either', () => {
  assert.equal(login.usernameToEmail(' Maya.K7 '), 'maya.k7@students.doodlepad.invalid')
  assert.equal(login.loginIdentifierToEmail('maya.k7'), 'maya.k7@students.doodlepad.invalid')
  assert.equal(login.loginIdentifierToEmail('parent@example.test'), 'parent@example.test')
  assert.equal(login.isStudentLoginEmail('maya.k7@students.doodlepad.invalid'), true)
  assert.equal(login.isStudentLoginEmail('parent@example.test'), false)
  for (const ok of ['maya', 'maya.k_7-1', 'a1b'])
    assert.equal(login.isValidUsername(ok), true, ok)
  for (const bad of ['ab', 'Maya', 'has space', '-lead', 'x@y', 'a'.repeat(31)])
    assert.equal(login.isValidUsername(bad), false, bad)
  assert.match(login.suggestUsername('Zoë', () => 0.5), /^zoe\d{3}$/)
})

// A tiny query stub: each table returns the rows given, whatever the filters.
const stubAdmin = (tables, writes = []) => ({
  from: (table) => {
    const q = {
      select: () => q,
      eq: () => q,
      neq: () => q,
      limit: () => q,
      ilike: () => q,
      is: () => q,
      update: (patch) => {
        writes.push([table, 'update', patch])
        return q
      },
      upsert: (rows) => {
        writes.push([table, 'upsert', rows])
        return q
      },
      maybeSingle: async () => ({ data: Array.isArray(tables[table]) ? tables[table][0] ?? null : tables[table] ?? null, error: null }),
      then: (resolve) => resolve({ data: tables[table] ?? [], error: null }),
    }
    return q
  },
  auth: {
    admin: {
      updateUserById: async (id, body) => {
        writes.push(['auth', id, body])
        return { error: null }
      },
    },
  },
})
const invite = {
  id: 'inv',
  school_id: 'school-a',
  role: 'teacher_guide',
  email: 'guide@example.test',
  staff_member_id: 'staff-1',
  expires_at: '2030-01-01',
  accepted_at: null,
  revoked_at: null,
}
const user = { id: 'u1', email: 'Guide@Example.test', app_metadata: {} }

test('accepting a guide invitation links the staff row and sets the role from the server', async () => {
  const writes = []
  const result = await invites.acceptInvite(stubAdmin({}, writes), invite, user)
  assert.deepEqual(result, { ok: true, role: 'teacher_guide' })
  assert.ok(writes.some((w) => w[0] === 'staff_members' && w[2].user_id === 'u1'))
  assert.ok(writes.some((w) => w[0] === 'auth' && w[2].app_metadata.role === 'teacher_guide'))
})

test('an invitation cannot be accepted by a different email', async () => {
  const writes = []
  const result = await invites.acceptInvite(
    stubAdmin({}, writes),
    invite,
    { ...user, email: 'someone@else.test' },
  )
  assert.equal(result.ok, false)
  assert.equal(result.status, 403)
  assert.equal(writes.length, 0)
})

test('school owners and student logins are never converted by an invitation', async () => {
  for (const tables of [{ schools: [{ id: 'x' }] }, { student_accounts: [{ student_id: 'x' }] }]) {
    const writes = []
    const result = await invites.acceptInvite(stubAdmin(tables, writes), invite, user)
    assert.equal(result.ok, false)
    assert.equal(result.status, 409)
    assert.equal(writes.length, 0)
  }
})

test('accepting a parent invitation joins the family and sets the role from the server', async () => {
  const writes = []
  const family = { id: 'fam', email: 'guide@example.test', user_id: null, status: 'active' }
  const result = await invites.acceptInvite(
    stubAdmin({ families: family }, writes),
    { ...invite, role: 'parent', staff_member_id: null, family_id: 'fam' },
    user,
  )
  assert.deepEqual(result, { ok: true, role: 'parent' })
  assert.ok(writes.some((w) => w[0] === 'families' && w[2].user_id === 'u1'))
  assert.ok(writes.some((w) => w[0] === 'auth' && w[2].app_metadata.role === 'parent'))
})

test('a family that already has a parent cannot be claimed by someone else', async () => {
  const writes = []
  const family = { id: 'fam', email: 'guide@example.test', user_id: 'someone-else', status: 'active' }
  const result = await invites.acceptInvite(
    stubAdmin({ families: family }, writes),
    { ...invite, role: 'parent', staff_member_id: null, family_id: 'fam' },
    user,
  )
  assert.equal(result.ok, false)
  assert.equal(result.status, 409)
  assert.equal(writes.length, 0)
})

test('an archived family cannot be joined', async () => {
  const result = await invites.acceptInvite(
    stubAdmin({ families: { id: 'fam', email: 'guide@example.test', user_id: null, status: 'inactive' } }),
    { ...invite, role: 'parent', staff_member_id: null, family_id: 'fam' },
    user,
  )
  assert.equal(result.ok, false)
  assert.equal(result.status, 410)
})
