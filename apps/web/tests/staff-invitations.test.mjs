import { fileURLToPath } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as crypto from 'node:crypto'
import { loadTypescript } from './helpers/load-typescript.mjs'

test('adding staff automatically generates an invitation and sends an email', async () => {
  let createdInvite = null
  let sentEmail = null
  let markedEmailedId = null
  let upsertedRow = null

  const mockAdmin = {
    from: (table) => {
      const q = {
        select: () => q,
        eq: () => q,
        maybeSingle: async () => {
          if (table === 'schools') return { data: { id: 'school-123' }, error: null }
          return { data: null, error: null }
        },
        upsert: (row) => {
          upsertedRow = row
          return {
            select: () => ({
              single: async () => ({
                data: { id: 'staff-456', ...row },
                error: null,
              }),
            }),
          }
        },
      }
      return q
    },
  }

  const route = loadTypescript(fileURLToPath(new URL('../src/app/api/staff/route.ts', import.meta.url)), {
    'next/server': {
      NextResponse: {
        json: (body, options = {}) => ({ body, status: options.status || 200 }),
      },
    },
    '@/lib/supabase/admin': {
      createAdminClient: () => mockAdmin,
    },
    '@/lib/supabase/server': {
      createClient: async () => ({
        auth: {
          getUser: async () => ({ data: { user: { id: 'operator-1' } } }),
        },
      }),
    },
    '@/lib/auth/roles': {
      getUserRole: () => 'operator',
    },
    '@/lib/invitations': {
      INVITE_DAYS: 14,
      getOrCreateInvite: async (_admin, input, options) => {
        createdInvite = { input, options }
        return { token: 'mock-token-xyz', id: 'invite-789', reused: false }
      },
      markEmailed: async (_admin, inviteId) => {
        markedEmailedId = inviteId
      },
    },
    '@/lib/email': {
      sendEmail: async (input) => {
        sentEmail = input
        return { sent: true, id: 'email-1' }
      },
    },
    '@/lib/email-templates': {
      invitationEmail: ({ schoolName, role, url, email }) => ({
        subject: `Join ${schoolName}`,
        html: `<p>Join at ${url}</p>`,
        text: `Join at ${url}`,
      }),
    },
    '@/lib/school-profile': {
      getSchoolProfile: async () => ({
        name: 'Little Acorns',
        logoUrl: null,
        contactEmail: 'contact@acorns.test',
      }),
    },
    '@/lib/site-origin': {
      siteOrigin: () => 'https://acorns.doodlepad.test',
    },
  })

  const req = {
    nextUrl: { origin: 'https://acorns.doodlepad.test' },
    json: async () => ({ email: 'Jane.Doe@example.test', name: 'Jane Doe' }),
  }

  const response = await route.POST(req)

  assert.equal(response.status, 200)
  // 1. Staff row is always created as invited with null user_id
  assert.equal(upsertedRow.status, 'invited')
  assert.equal(upsertedRow.user_id, null)
  assert.equal(upsertedRow.email, 'jane.doe@example.test')
  assert.equal(upsertedRow.name, 'Jane Doe')

  // 2. Fresh invite was created
  assert.ok(createdInvite)
  assert.equal(createdInvite.input.schoolId, 'school-123')
  assert.equal(createdInvite.input.role, 'teacher_guide')
  assert.equal(createdInvite.input.email, 'jane.doe@example.test')
  assert.equal(createdInvite.input.staffMemberId, 'staff-456')
  assert.equal(createdInvite.options.fresh, true)

  // 3. Email was sent and marked
  assert.ok(sentEmail)
  assert.equal(sentEmail.to, 'jane.doe@example.test')
  assert.equal(sentEmail.replyTo, 'contact@acorns.test')
  assert.equal(markedEmailedId, 'invite-789')

  // 4. Response contains staffMember, emailed=true, and path
  assert.equal(response.body.emailed, true)
  assert.equal(response.body.path, '/join?token=mock-token-xyz')
  assert.equal(response.body.staffMember.id, 'staff-456')
})

test('adding staff when email fails still returns staffMember and path with emailed=false', async () => {
  const mockAdmin = {
    from: (table) => {
      const q = {
        select: () => q,
        eq: () => q,
        maybeSingle: async () => ({ data: { id: 'school-123' }, error: null }),
        upsert: (row) => ({
          select: () => ({
            single: async () => ({
              data: { id: 'staff-456', ...row },
              error: null,
            }),
          }),
        }),
      }
      return q
    },
  }

  const route = loadTypescript(fileURLToPath(new URL('../src/app/api/staff/route.ts', import.meta.url)), {
    'next/server': {
      NextResponse: {
        json: (body, options = {}) => ({ body, status: options.status || 200 }),
      },
    },
    '@/lib/supabase/admin': {
      createAdminClient: () => mockAdmin,
    },
    '@/lib/supabase/server': {
      createClient: async () => ({
        auth: {
          getUser: async () => ({ data: { user: { id: 'operator-1' } } }),
        },
      }),
    },
    '@/lib/auth/roles': {
      getUserRole: () => 'operator',
    },
    '@/lib/invitations': {
      INVITE_DAYS: 14,
      getOrCreateInvite: async () => ({ token: 'mock-token-xyz', id: 'invite-789', reused: false }),
      markEmailed: async () => {},
    },
    '@/lib/email': {
      sendEmail: async () => ({ sent: false, reason: 'not_configured', message: 'Email not configured' }),
    },
    '@/lib/email-templates': {
      invitationEmail: () => ({ subject: 'Test', html: '<p>Test</p>', text: 'Test' }),
    },
    '@/lib/school-profile': {
      getSchoolProfile: async () => ({ name: 'Test School', logoUrl: null, contactEmail: 'test@school.test' }),
    },
    '@/lib/site-origin': {
      siteOrigin: () => 'https://test.school.test',
    },
  })

  const req = {
    nextUrl: { origin: 'https://test.school.test' },
    json: async () => ({ email: 'unconfigured@example.test', name: 'Unconfigured' }),
  }

  const response = await route.POST(req)
  assert.equal(response.status, 200)
  assert.equal(response.body.emailed, false)
  assert.equal(response.body.path, '/join?token=mock-token-xyz')
  assert.equal(response.body.staffMember.status, 'invited')
})

test('acceptInvite attaches app_metadata.school_id to the user on invite acceptance', async () => {
  const invites = loadTypescript(fileURLToPath(new URL('../src/lib/invitations.ts', import.meta.url)), {
    'server-only': {},
    'node:crypto': crypto,
  })

  const writes = []
  const stubAdmin = {
    from: (table) => {
      const q = {
        select: () => q,
        eq: () => q,
        limit: () => q,
        maybeSingle: async () => ({ data: { status: 'invited' }, error: null }),
        update: (patch) => {
          writes.push([table, 'update', patch])
          return q
        },
        is: () => q,
        then: (resolve) => resolve({ data: [], error: null }),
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
  }

  const inviteRow = {
    id: 'inv-123',
    school_id: 'target-school-456',
    role: 'teacher_guide',
    email: 'teacher@test.com',
    staff_member_id: 'staff-999',
    family_id: null,
    expires_at: '2030-01-01',
    accepted_at: null,
    revoked_at: null,
  }

  const testUser = {
    id: 'user-001',
    email: 'teacher@test.com',
    app_metadata: { role: 'teacher_guide', school_id: 'old-school-000' },
  }

  const result = await invites.acceptInvite(stubAdmin, inviteRow, testUser)
  assert.equal(result.ok, true)
  assert.equal(result.role, 'teacher_guide')

  const authUpdate = writes.find((w) => w[0] === 'auth')
  assert.ok(authUpdate)
  assert.equal(authUpdate[2].app_metadata.school_id, 'target-school-456')
  assert.equal(authUpdate[2].app_metadata.role, 'teacher_guide')
})
