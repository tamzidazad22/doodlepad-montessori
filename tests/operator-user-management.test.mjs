import { fileURLToPath } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTypescript } from './helpers/load-typescript.mjs'

const source = (relative) => fileURLToPath(new URL(`../${relative}`, import.meta.url))
const roles = loadTypescript(source('src/lib/roles-users.ts'), {})

const OPERATOR_ID = '00000000-0000-4000-8000-000000000001'
const OWN_USER_ID = '00000000-0000-4000-8000-000000000002'
const OTHER_OPERATOR_ID = '00000000-0000-4000-8000-000000000003'
const OTHER_USER_ID = '00000000-0000-4000-8000-000000000004'
const OWN_SCHOOL_ID = '00000000-0000-4000-8000-000000000005'
const OTHER_SCHOOL_ID = '00000000-0000-4000-8000-000000000006'
const OWN_STAFF_ID = '00000000-0000-4000-8000-000000000007'
const OTHER_STAFF_ID = '00000000-0000-4000-8000-000000000008'
const OWN_PARENT_ID = '00000000-0000-4000-8000-000000000009'
const OWN_PARENT_USER_ID = '00000000-0000-4000-8000-000000000010'

test('consolidation keeps row ids separate from nullable auth user ids', () => {
  const users = roles.consolidateSchoolUsers({
    operator: { id: OPERATOR_ID, email: 'owner@example.test' },
    staff: [
      { id: 'staff-linked', email: 'linked@example.test', user_id: OWN_USER_ID, status: 'active' },
      { id: 'staff-invited', email: 'invited@example.test', user_id: null, status: 'invited' },
    ],
    families: [
      { id: 'family-linked', email: 'parent@example.test', user_id: 'family-auth-user' },
      { id: 'family-invited', email: 'pending@example.test', user_id: null },
    ],
    students: [{ id: 'student-row', first_name: 'Ada' }],
    invitations: [{ id: 'invite-row', email: 'new@example.test', role: 'parent', token: 'token' }],
  })

  assert.deepEqual(
    users.map(({ id, userId }) => [id, userId]),
    [
      [OPERATOR_ID, OPERATOR_ID],
      ['staff-linked', OWN_USER_ID],
      ['staff-invited', null],
      ['family-linked', 'family-auth-user'],
      ['family-invited', null],
      ['student-row', null],
      ['invite-row', null],
    ],
  )
})

function response(body, options = {}) {
  return { body, status: options.status ?? 200 }
}

function makeQuery(rows, writes) {
  const filters = []
  let one = false
  let mutation = null
  const query = {
    select() { return query },
    eq(column, value) {
      filters.push((row) => row[column] === value)
      return query
    },
    maybeSingle() { one = true; return query },
    single() { one = true; return query },
    update(value) { mutation = { type: 'update', value }; return query },
    insert(value) { mutation = { type: 'insert', value }; return query },
    delete() { mutation = { type: 'delete' }; return query },
    then(resolve) {
      let filtered = rows.filter((row) => filters.every((filter) => filter(row)))
      if (mutation?.type === 'insert') {
        const inserted = (Array.isArray(mutation.value) ? mutation.value : [mutation.value])
          .map((row, index) => ({ id: row.id ?? `inserted-${rows.length + index + 1}`, ...row }))
        rows.push(...inserted)
        filtered = inserted
        writes.push({ type: 'insert', rows: inserted, value: mutation.value })
      } else if (mutation?.type === 'update') {
        filtered.forEach((row) => Object.assign(row, mutation.value))
        if (filtered.length) writes.push({ type: 'update', rows: filtered, value: mutation.value })
      } else if (mutation?.type === 'delete') {
        for (const row of filtered) rows.splice(rows.indexOf(row), 1)
        if (filtered.length) writes.push({ type: 'delete', rows: filtered })
      }
      return Promise.resolve(resolve({ data: one ? (filtered[0] ?? null) : filtered, error: null }))
    },
  }
  return query
}

function routeHarness() {
  const updates = []
  const writes = []
  const tables = {
    schools: [
      { id: OWN_SCHOOL_ID, operator_id: OPERATOR_ID, module_visibility: { school_model: 'microschool' } },
      { id: OTHER_SCHOOL_ID, operator_id: OTHER_OPERATOR_ID, module_visibility: { school_model: 'microschool' } },
    ],
    staff_members: [
      { id: OWN_STAFF_ID, school_id: OWN_SCHOOL_ID, user_id: OWN_USER_ID, name: 'Own Teacher', email: 'own@example.test', role: 'teacher_guide', status: 'active' },
      { id: OTHER_STAFF_ID, school_id: OTHER_SCHOOL_ID, user_id: OTHER_USER_ID, name: 'Other Teacher', email: 'other@example.test', role: 'teacher_guide', status: 'active' },
    ],
    families: [
      { id: OWN_PARENT_ID, school_id: OWN_SCHOOL_ID, user_id: OWN_PARENT_USER_ID, name: 'Own Parent', email: 'parent@example.test', status: 'active' },
    ],
    student_accounts: [],
    students: [],
    invitations: [],
    school_operators: [],
  }
  const authUsers = new Map([
    [OWN_USER_ID, { id: OWN_USER_ID, email: 'own@example.test', app_metadata: { role: 'teacher_guide' }, user_metadata: { role: 'teacher_guide', full_name: 'Own Teacher' } }],
    [OWN_PARENT_USER_ID, { id: OWN_PARENT_USER_ID, email: 'parent@example.test', app_metadata: { role: 'parent' }, user_metadata: { role: 'parent', full_name: 'Own Parent' } }],
    [OTHER_USER_ID, { id: OTHER_USER_ID, email: 'other@example.test', app_metadata: { role: 'teacher_guide' }, user_metadata: { role: 'teacher_guide', full_name: 'Other Teacher' } }],
  ])
  const admin = {
    from(table) { return makeQuery(tables[table] ?? [], writes) },
    auth: { admin: {
      async getUserById(id) { return { data: { user: authUsers.get(id) ?? null }, error: null } },
      async updateUserById(id, value) { updates.push({ id, value }); return { data: {}, error: null } },
      async deleteUser(id) { authUsers.delete(id); return { data: {}, error: null } },
      async generateLink({ email }) {
        return { data: { properties: { action_link: `https://school.example.test/auth/magic?email=${encodeURIComponent(email)}` } }, error: null }
      },
    } },
  }
  const currentUser = { id: OPERATOR_ID, email: 'owner@example.test', app_metadata: { role: 'operator' } }
  const route = loadTypescript(source('src/app/api/operator/users/route.ts'), {
    'next/server': { NextResponse: { json: response } },
    '@/lib/supabase/admin': { createAdminClient: () => admin },
    '@/lib/auth/operator': {
      requireOperatorSchool: async () => ({ schoolId: OWN_SCHOOL_ID, user: currentUser }),
    },
    '@/lib/supabase/server': {
      createClient: async () => ({ auth: { getUser: async () => ({ data: { user: currentUser }, error: null }) } }),
    },
    '@/lib/auth/request-user': { getRequestUser: async () => currentUser },
    '@/lib/auth/roles': { getUserRole: (user) => user?.app_metadata?.role ?? null },
    '@/lib/invitations': {
      getOrCreateInvite: async () => ({ id: 'invite', token: 'token' }),
      markEmailed: async () => {},
      INVITE_DAYS: 7,
    },
    '@/lib/email': { sendEmail: async () => ({ sent: true }) },
    '@/lib/email-templates': { invitationEmail: () => ({ subject: 'Invite', html: '' }) },
    '@/lib/school-profile': { getSchoolProfile: async () => ({ name: 'Own School', contactEmail: null }) },
    '@/lib/site-origin': { siteOrigin: () => 'https://school.example.test' },
  })
  return { route, updates, writes, tables }
}

const patchRequest = (body) => ({ json: async () => body, url: 'https://school.example.test/api/operator/users' })
const deleteRequest = (targetId, kind) => {
  const url = new URL('https://school.example.test/api/operator/users')
  url.searchParams.set('id', targetId)
  url.searchParams.set('kind', kind)
  return { url: url.href, nextUrl: url }
}

test('reset_password accepts 8–72 characters and rejects values outside that range', async () => {
  for (const [length, expectedStatus] of [[7, 400], [8, 200], [72, 200], [73, 400]]) {
    const { route, updates } = routeHarness()
    const result = await route.PATCH(patchRequest({
      targetId: OWN_STAFF_ID,
      kind: 'staff',
      userId: OWN_USER_ID,
      action: 'reset_password',
      value: 'p'.repeat(length),
    }))
    assert.equal(result.status, expectedStatus, `password length ${length}`)
    assert.equal(updates.length, expectedStatus === 200 ? 1 : 0, `password length ${length} auth write`)
  }
})

test('operator route rejects a real cross-school roster target for PATCH', async () => {
  const { route, updates } = routeHarness()
  const result = await route.PATCH(patchRequest({
    targetId: OTHER_STAFF_ID,
    kind: 'staff',
    userId: OTHER_USER_ID,
    action: 'reset_password',
    value: 'valid-password',
  }))

  assert.ok([403, 404].includes(result.status), `expected forbidden/not found, received ${result.status}`)
  assert.equal(updates.length, 0)
})

test('operator route rejects a real cross-school roster target for DELETE', async () => {
  const { route, updates, writes } = routeHarness()
  const result = await route.DELETE(deleteRequest(OTHER_STAFF_ID, 'staff'))

  assert.ok([403, 404].includes(result.status), `expected forbidden/not found, received ${result.status}`)
  assert.equal(updates.length, 0)
  assert.equal(writes.length, 0)
})

test('operator route does not let userId spoof a different auth account for a local target', async () => {
  const { route, updates } = routeHarness()
  const result = await route.PATCH(patchRequest({
    targetId: OWN_STAFF_ID,
    kind: 'staff',
    userId: OTHER_USER_ID,
    action: 'reset_password',
    value: 'valid-password',
  }))

  assert.equal(result.status, 200)
  assert.deepEqual(updates, [{ id: OWN_USER_ID, value: { password: 'valid-password' } }])
})

test('change_role promotes a parent to a teacher and creates an active staff roster entry', async () => {
  const { route, updates, tables } = routeHarness()
  const result = await route.PATCH(patchRequest({
    action: 'change_role',
    targetId: OWN_PARENT_ID,
    kind: 'parent',
    newRole: 'teacher_guide',
  }))

  assert.equal(result.status, 200)
  assert.deepEqual(result.body, { success: true, newRole: 'teacher_guide' })
  assert.ok(tables.staff_members.some((member) =>
    member.school_id === OWN_SCHOOL_ID &&
    member.user_id === OWN_PARENT_USER_ID &&
    member.email === 'parent@example.test' &&
    member.name === 'Own Parent' &&
    member.role === 'teacher_guide' &&
    member.status === 'active'))
  assert.equal(updates.at(-1).id, OWN_PARENT_USER_ID)
  assert.equal(updates.at(-1).value.app_metadata.role, 'teacher_guide')
  assert.equal(updates.at(-1).value.user_metadata.role, 'teacher_guide')
})

test('change_role converts a teacher to a parent and deactivates their staff entry', async () => {
  const { route, updates, tables } = routeHarness()
  const result = await route.PATCH(patchRequest({
    action: 'change_role',
    targetId: OWN_STAFF_ID,
    kind: 'staff',
    newRole: 'parent',
  }))

  assert.equal(result.status, 200)
  assert.deepEqual(result.body, { success: true, newRole: 'parent' })
  assert.equal(tables.staff_members.find((member) => member.id === OWN_STAFF_ID).status, 'inactive')
  assert.ok(tables.families.some((family) =>
    family.school_id === OWN_SCHOOL_ID &&
    family.user_id === OWN_USER_ID &&
    family.email === 'own@example.test' &&
    family.name === 'Own Teacher' &&
    family.status === 'active'))
  assert.equal(updates.at(-1).id, OWN_USER_ID)
  assert.equal(updates.at(-1).value.app_metadata.role, 'parent')
  assert.equal(updates.at(-1).value.user_metadata.role, 'parent')
})

test('change_role promotes a teacher to school operator', async () => {
  const { route, updates, tables } = routeHarness()
  const result = await route.PATCH(patchRequest({
    action: 'change_role',
    targetId: OWN_STAFF_ID,
    kind: 'staff',
    newRole: 'operator',
  }))

  assert.equal(result.status, 200)
  assert.deepEqual(result.body, { success: true, newRole: 'operator' })
  // Multi-operator: promotion adds an active school_operators row rather than replacing schools.operator_id.
  assert.ok(tables.school_operators.some((operator) =>
    operator.school_id === OWN_SCHOOL_ID &&
    operator.user_id === OWN_USER_ID &&
    operator.role === 'operator' &&
    operator.status === 'active'))
  assert.equal(updates.at(-1).id, OWN_USER_ID)
  assert.equal(updates.at(-1).value.app_metadata.role, 'operator')
  assert.equal(updates.at(-1).value.user_metadata.role, 'operator')
})

test('change_role rejects a cross-school roster target without writes', async () => {
  const { route, updates, writes } = routeHarness()
  const result = await route.PATCH(patchRequest({
    action: 'change_role',
    targetId: OTHER_STAFF_ID,
    kind: 'staff',
    newRole: 'parent',
  }))

  assert.ok([403, 404].includes(result.status), `expected forbidden/not found, received ${result.status}`)
  assert.equal(updates.length, 0)
  assert.equal(writes.length, 0)
})

test('change_role rejects a non-microschool without writes', async () => {
  const { route, updates, writes, tables } = routeHarness()
  tables.schools.find((school) => school.id === OWN_SCHOOL_ID).module_visibility.school_model = 'childcare'

  const result = await route.PATCH(patchRequest({
    action: 'change_role',
    targetId: OWN_STAFF_ID,
    kind: 'staff',
    newRole: 'parent',
  }))

  assert.equal(result.status, 403)
  assert.equal(updates.length, 0)
  assert.equal(writes.length, 0)
})

test('change_role rejects a school-scoped roster target linked to the operator auth account', async () => {
  const { route, updates, writes, tables } = routeHarness()
  const operatorStaffId = '00000000-0000-4000-8000-000000000011'
  tables.staff_members.push({
    id: operatorStaffId,
    school_id: OWN_SCHOOL_ID,
    user_id: OPERATOR_ID,
    name: 'Owner Duplicate',
    email: 'owner@example.test',
    role: 'teacher_guide',
    status: 'active',
  })

  const result = await route.PATCH(patchRequest({
    action: 'change_role',
    targetId: operatorStaffId,
    kind: 'staff',
    newRole: 'parent',
  }))

  assert.equal(result.status, 403)
  assert.equal(updates.length, 0)
  assert.equal(writes.length, 0)
})

test('resend_invite generates a sign-in link for an active staff member with user_id', async () => {
  const { route } = routeHarness()

  // copy_link (send=false)
  const copyResult = await route.PATCH(patchRequest({
    action: 'resend_invite',
    targetId: OWN_STAFF_ID,
    kind: 'staff',
    sendEmail: false,
  }))
  assert.equal(copyResult.status, 200)
  assert.ok(copyResult.body.inviteUrl?.startsWith('https://'), 'copy: inviteUrl is a URL')
  assert.ok(!copyResult.body.inviteUrl?.includes('/join?token='), 'copy: not a /join token link')

  // send=true
  const sendResult = await route.PATCH(patchRequest({
    action: 'resend_invite',
    targetId: OWN_STAFF_ID,
    kind: 'staff',
    sendEmail: true,
  }))
  assert.equal(sendResult.status, 200)
  assert.ok(sendResult.body.inviteUrl?.startsWith('https://'), 'send: inviteUrl is a URL')
  assert.ok(!sendResult.body.inviteUrl?.includes('/join?token='), 'send: not a /join token link')
  assert.equal(sendResult.body.emailed, true, 'send: emailed flag is true')
})

test('resend_invite returns 409 for inactive staff member', async () => {
  const { route, tables } = routeHarness()
  tables.staff_members.find((m) => m.id === OWN_STAFF_ID).status = 'inactive'

  const result = await route.PATCH(patchRequest({
    action: 'resend_invite',
    targetId: OWN_STAFF_ID,
    kind: 'staff',
    sendEmail: false,
  }))
  assert.equal(result.status, 409)
  assert.ok(result.body.error?.includes('Activate'), `expected activation message, got: ${result.body.error}`)
})
