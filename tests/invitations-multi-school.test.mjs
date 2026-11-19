import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))

const invites = loadTypescript(path('src/lib/invitations.ts'), {
  'server-only': {},
  'node:crypto': crypto,
})

const stubAdminForInvites = (tables, writes = []) => ({
  from: (table) => {
    let filters = []
    const q = {
      select: () => q,
      eq: (col, val) => {
        filters.push([col, val])
        return q
      },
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
      maybeSingle: async () => {
        const rows = tables[table] || []
        const matched = rows.filter((r) => filters.every(([col, val]) => r[col] === undefined || r[col] === val))
        return { data: matched[0] ?? null, error: null }
      },
      then: (resolve) => {
        const rows = tables[table] || []
        const matched = rows.filter((r) => filters.every(([col, val]) => r[col] === undefined || r[col] === val))
        return resolve({ data: matched, error: null })
      },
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

test('acceptInvitation alias is exported and identical to acceptInvite', () => {
  assert.equal(typeof invites.acceptInvitation, 'function')
  assert.equal(invites.acceptInvitation, invites.acceptInvite)
})

test('operator of School A can accept a teacher invitation to School B', async () => {
  const writes = []
  const tables = {
    // User is operator of school-a
    schools: [{ id: 'school-a', operator_id: 'u1' }],
    staff_members: [{ id: 'staff-b', school_id: 'school-b', status: 'invited' }],
  }

  const inviteToSchoolB = {
    id: 'inv-b',
    school_id: 'school-b',
    role: 'teacher_guide',
    email: 'user@example.test',
    staff_member_id: 'staff-b',
    expires_at: '2030-01-01',
    accepted_at: null,
    revoked_at: null,
  }
  const user = { id: 'u1', email: 'user@example.test', app_metadata: {} }

  const result = await invites.acceptInvite(stubAdminForInvites(tables, writes), inviteToSchoolB, user)
  assert.deepEqual(result, { ok: true, role: 'teacher_guide' })
  assert.ok(writes.some((w) => w[0] === 'staff_members' && w[2].user_id === 'u1'))
  assert.ok(writes.some((w) => w[0] === 'auth' && w[2].app_metadata.school_id === 'school-b'))
})

test('operator of School A cannot accept a teacher invitation to School A', async () => {
  const writes = []
  const tables = {
    schools: [{ id: 'school-a', operator_id: 'u1' }],
    staff_members: [{ id: 'staff-a', school_id: 'school-a', status: 'invited' }],
  }

  const inviteToSchoolA = {
    id: 'inv-a',
    school_id: 'school-a',
    role: 'teacher_guide',
    email: 'user@example.test',
    staff_member_id: 'staff-a',
    expires_at: '2030-01-01',
    accepted_at: null,
    revoked_at: null,
  }
  const user = { id: 'u1', email: 'user@example.test', app_metadata: {} }

  const result = await invites.acceptInvite(stubAdminForInvites(tables, writes), inviteToSchoolA, user)
  assert.equal(result.ok, false)
  assert.equal(result.status, 409)
  assert.equal(writes.length, 0)
})

test('parent at School A can accept a teacher invitation to School B', async () => {
  const writes = []
  const tables = {
    families: [{ id: 'fam-a', school_id: 'school-a', user_id: 'u1' }],
    staff_members: [{ id: 'staff-b', school_id: 'school-b', status: 'invited' }],
  }

  const inviteToSchoolB = {
    id: 'inv-b',
    school_id: 'school-b',
    role: 'teacher_guide',
    email: 'user@example.test',
    staff_member_id: 'staff-b',
    expires_at: '2030-01-01',
    accepted_at: null,
    revoked_at: null,
  }
  const user = { id: 'u1', email: 'user@example.test', app_metadata: {} }

  const result = await invites.acceptInvite(stubAdminForInvites(tables, writes), inviteToSchoolB, user)
  assert.deepEqual(result, { ok: true, role: 'teacher_guide' })
})

test('parent at School A cannot accept a teacher invitation to School A', async () => {
  const writes = []
  const tables = {
    families: [{ id: 'fam-a', school_id: 'school-a', user_id: 'u1' }],
    staff_members: [{ id: 'staff-a', school_id: 'school-a', status: 'invited' }],
  }

  const inviteToSchoolA = {
    id: 'inv-a',
    school_id: 'school-a',
    role: 'teacher_guide',
    email: 'user@example.test',
    staff_member_id: 'staff-a',
    expires_at: '2030-01-01',
    accepted_at: null,
    revoked_at: null,
  }
  const user = { id: 'u1', email: 'user@example.test', app_metadata: {} }

  const result = await invites.acceptInvite(stubAdminForInvites(tables, writes), inviteToSchoolA, user)
  assert.equal(result.ok, false)
  assert.equal(result.status, 409)
  assert.equal(writes.length, 0)
})

test('teacher at School A cannot accept a parent invitation to School A', async () => {
  const writes = []
  const tables = {
    staff_members: [{ id: 'staff-a', school_id: 'school-a', user_id: 'u1' }],
    families: [{ id: 'fam-a', school_id: 'school-a', user_id: null, email: 'user@example.test' }],
  }

  const parentInviteToSchoolA = {
    id: 'inv-pa',
    school_id: 'school-a',
    role: 'parent',
    email: 'user@example.test',
    staff_member_id: null,
    expires_at: '2030-01-01',
    accepted_at: null,
    revoked_at: null,
  }
  const user = { id: 'u1', email: 'user@example.test', app_metadata: {} }

  const result = await invites.acceptInvite(stubAdminForInvites(tables, writes), parentInviteToSchoolA, user)
  assert.equal(result.ok, false)
  assert.equal(result.status, 409)
  assert.equal(writes.length, 0)
})

// Route tests for /api/invitations/accept
function createRouteHarness({
  authUserExists = false,
  passwordValid = true,
  existingSessionUser = null,
  isActiveMember = false,
  acceptInviteResult = { ok: true, role: 'teacher_guide' },
}) {
  const invite = {
    id: 'inv-123',
    school_id: 'school-beta',
    role: 'teacher_guide',
    email: 'existing@doodlepad.test',
    staff_member_id: 'staff-1',
    expires_at: '2030-01-01T00:00:00Z',
    accepted_at: null,
    revoked_at: null,
  }

  let signedInUser = null

  const mockAdmin = {
    from: (table) => {
      const q = {
        select: () => q,
        eq: () => q,
        limit: () => q,
        then: (resolve) => {
          if (isActiveMember && table === 'staff_members') {
            return resolve({
              data: [{ id: 'staff-1', status: 'active', user_id: 'user-existing-123' }],
              error: null,
            })
          }
          return resolve({ data: [], error: null })
        },
      }
      return q
    },
    auth: {
      admin: {
        createUser: async (body) => ({
          data: { user: { id: 'user-new-456', email: body.email, app_metadata: body.app_metadata } },
          error: null,
        }),
        updateUserById: async () => ({ error: null }),
      },
    },
  }

  const mockSupabase = {
    auth: {
      getUser: async () => ({ data: { user: existingSessionUser } }),
      signInWithPassword: async ({ email, password }) => {
        if (!passwordValid) {
          return { data: { user: null }, error: { message: 'Invalid login credentials' } }
        }
        signedInUser = {
          id: authUserExists ? 'user-existing-123' : 'user-new-456',
          email,
          app_metadata: {},
        }
        return { data: { user: signedInUser }, error: null }
      },
    },
  }

  const route = loadTypescript(path('src/app/api/invitations/accept/route.ts'), {
    'next/server': {
      NextResponse: {
        json: (body, options = {}) => ({ body, status: options.status || 200 }),
      },
    },
    '@/lib/supabase/admin': {
      createAdminClient: () => mockAdmin,
    },
    '@/lib/supabase/server': {
      createClient: async () => mockSupabase,
    },
    '@/lib/staff': {
      findAuthUserByEmail: async (email) => {
        if (authUserExists && email === invite.email) {
          return { id: 'user-existing-123', email }
        }
        return null
      },
    },
    '@/lib/invitations': {
      findInviteByToken: async () => invite,
      inviteState: () => 'ok',
      acceptInvite: async () => acceptInviteResult,
    },
    '@/lib/auth/roles': {
      getRoleHomePath: (role) => `/${role}`,
    },
  })

  return { route, invite, getSignedInUser: () => signedInUser }
}

test('POST /api/invitations/accept: existing auth user with correct password joins school', async () => {
  const { route } = createRouteHarness({
    authUserExists: true,
    passwordValid: true,
  })

  const req = {
    json: async () => ({ token: 'valid-token-abc', password: 'existingpassword123' }),
  }

  const res = await route.POST(req)
  assert.equal(res.status, 200)
  assert.equal(res.body.ok, true)
  assert.equal(res.body.role, 'teacher_guide')
  assert.equal(res.body.school_id, 'school-beta')
})

test('POST /api/invitations/accept: existing auth user with wrong password gets 401 with informative message', async () => {
  const { route } = createRouteHarness({
    authUserExists: true,
    passwordValid: false,
  })

  const req = {
    json: async () => ({ token: 'valid-token-abc', password: 'wrongpassword' }),
  }

  const res = await route.POST(req)
  assert.equal(res.status, 401)
  assert.match(res.body.error, /Incorrect password for existing account/)
})

test('POST /api/invitations/accept: user already an active member in target school returns 200 idempotently', async () => {
  const { route } = createRouteHarness({
    authUserExists: true,
    passwordValid: true,
    isActiveMember: true,
  })

  const req = {
    json: async () => ({ token: 'valid-token-abc', password: 'existingpassword123' }),
  }

  const res = await route.POST(req)
  assert.equal(res.status, 200)
  assert.equal(res.body.ok, true)
  assert.equal(res.body.role, 'teacher_guide')
  assert.equal(res.body.school_id, 'school-beta')
})

test('POST /api/invitations/accept: new auth user creates account and signs in', async () => {
  const { route, getSignedInUser } = createRouteHarness({
    authUserExists: false,
    passwordValid: true,
  })

  const req = {
    json: async () => ({ token: 'valid-token-abc', password: 'newaccountpass123' }),
  }

  const res = await route.POST(req)
  assert.equal(res.status, 200)
  assert.equal(res.body.ok, true)
  assert.equal(res.body.role, 'teacher_guide')
  assert.equal(getSignedInUser().email, 'existing@doodlepad.test')
})
