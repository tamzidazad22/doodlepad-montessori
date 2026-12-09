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
  email: 'teacher@example.test',
  staff_member_id: 'staff-1',
  expires_at: '2030-01-01',
  accepted_at: null,
  revoked_at: null,
}
const user = { id: 'u1', email: 'Teacher@Example.test', app_metadata: {} }

test('accepting a teacher invitation links the staff row and sets the role from the server', async () => {
  const writes = []
  const result = await invites.acceptInvite(stubAdmin({ staff_members: { status: 'invited' } }, writes), invite, user)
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
  const family = { id: 'fam', email: 'teacher@example.test', user_id: null, status: 'active' }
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
  const family = { id: 'fam', email: 'teacher@example.test', user_id: 'someone-else', status: 'active' }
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
    stubAdmin({ families: { id: 'fam', email: 'teacher@example.test', user_id: null, status: 'inactive' } }),
    { ...invite, role: 'parent', staff_member_id: null, family_id: 'fam' },
    user,
  )
  assert.equal(result.ok, false)
  assert.equal(result.status, 410)
})

process.env.INVITE_TOKEN_SECRET = 'test-secret'
// A small invitations table: select returns the rows given, insert and update are recorded.
const inviteDb = (open) => {
  const log = { inserts: [], updates: [] }
  return {
    log,
    from: () => {
      const q = {
        select: () => q,
        eq: () => q,
        is: () => q,
        gt: () => q,
        ilike: () => q,
        order: () => q,
        limit: async () => ({ data: open }),
        update: (patch) => {
          log.updates.push(patch)
          return q
        },
        insert: async (row) => {
          log.inserts.push(row)
          return { error: null }
        },
        then: (resolve) => resolve({ data: null, error: null }),
      }
      return q
    },
  }
}
const target = { schoolId: 's', role: 'parent', email: 'p@example.test', familyId: 'fam', createdBy: 'op' }

test('an invitation link is rebuilt from its id and a server secret, never stored', () => {
  const a = invites.tokenForInvite('11111111-1111-4111-8111-111111111111')
  assert.equal(a, invites.tokenForInvite('11111111-1111-4111-8111-111111111111'))
  assert.notEqual(a, invites.tokenForInvite('22222222-2222-4222-8222-222222222222'))
  assert.ok(a.length >= 40)
  process.env.INVITE_TOKEN_SECRET = 'other-secret'
  assert.notEqual(a, invites.tokenForInvite('11111111-1111-4111-8111-111111111111'))
  process.env.INVITE_TOKEN_SECRET = 'test-secret'
})

test('asking for a link again returns the same one and changes nothing', async () => {
  const id = '33333333-3333-4333-8333-333333333333'
  const token = invites.tokenForInvite(id)
  const db = inviteDb([{ id, token_hash: invites.hashInviteToken(token) }])
  const result = await invites.getOrCreateInvite(db, target)
  assert.deepEqual(result, { token, reused: true, id })
  assert.equal(db.log.inserts.length, 0)
  assert.equal(db.log.updates.length, 0)
})

test('with no open invitation a new one is created whose link matches its stored hash', async () => {
  const db = inviteDb([])
  const result = await invites.getOrCreateInvite(db, target)
  assert.equal(result.reused, false)
  assert.equal(db.log.inserts.length, 1)
  const row = db.log.inserts[0]
  assert.equal(row.id, result.id)
  assert.equal(row.token_hash, invites.hashInviteToken(result.token))
  assert.equal(result.token, invites.tokenForInvite(result.id))
  assert.equal(row.family_id, 'fam')
})

test('a link that cannot be rebuilt, or a request for a fresh one, replaces the old invitation', async () => {
  const id = '44444444-4444-4444-8444-444444444444'
  const legacy = inviteDb([{ id, token_hash: invites.hashInviteToken('a-random-legacy-token') }])
  const a = await invites.getOrCreateInvite(legacy, target)
  assert.equal(a.reused, false)
  assert.ok(legacy.log.updates.some((u) => u.revoked_at))
  const token = invites.tokenForInvite(id)
  const live = inviteDb([{ id, token_hash: invites.hashInviteToken(token) }])
  const b = await invites.getOrCreateInvite(live, target, { fresh: true })
  assert.equal(b.reused, false)
  assert.notEqual(b.token, token)
  assert.ok(live.log.updates.some((u) => u.revoked_at))
})

test('a deactivated teacher cannot accept an unused invitation', async () => {
  const writes = []
  const result = await invites.acceptInvite(
    stubAdmin({ staff_members: { status: 'inactive' } }, writes),
    invite,
    user,
  )
  assert.equal(result.ok, false)
  assert.equal(result.status, 410)
  assert.equal(writes.length, 0)
  const missing = await invites.acceptInvite(stubAdmin({ staff_members: null }, []), invite, user)
  assert.equal(missing.ok, false)
})
