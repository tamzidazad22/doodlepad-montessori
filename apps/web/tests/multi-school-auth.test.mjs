import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const routePath = fileURLToPath(
  new URL('../src/app/api/auth/schools/route.ts', import.meta.url),
)
const selectContextRoutePath = fileURLToPath(
  new URL('../src/app/api/auth/select-context/route.ts', import.meta.url),
)
const membershipsPath = fileURLToPath(
  new URL('../src/lib/auth/school-memberships.ts', import.meta.url),
)
const rolesPath = fileURLToPath(new URL('../src/lib/auth/roles.ts', import.meta.url))

// Keep the school-member fixtures (tazad22@gmail.com) non-admin; dedicated admins are set here.
process.env.ADMIN_EMAILS = 'platform-admin@example.test'
process.env.SUPER_ADMIN_EMAILS = 'super-admin@example.test'

const adminAccess = loadTypescript(
  fileURLToPath(new URL('../src/lib/admin-access.ts', import.meta.url)),
  {
    'server-only': {},
    'next/headers': { cookies: async () => ({ get: () => undefined }) },
    '@supabase/supabase-js': { createClient: () => ({}) },
    '@/lib/supabase/server': { createClient: async () => ({}) },
  },
)
const membershipDeps = { 'server-only': {}, '@/lib/admin-access': adminAccess }

const HYBRID_ID = '10000000-0000-4000-8000-000000000001'
const SAGE_ID = '10000000-0000-4000-8000-000000000002'
const SINGLE_ID = '10000000-0000-4000-8000-000000000003'

const tables = {
  schools: [
    { id: HYBRID_ID, name: 'Hybrid Microschool', operator_id: 'user-tazad' },
    { id: SAGE_ID, name: 'Sage Montessori Test', operator_id: 'different-owner' },
    { id: SINGLE_ID, name: 'Single School', operator_id: 'single-owner' },
  ],
  // The duplicate Hybrid membership intentionally exercises role/school deduplication.
  school_operators: [
    {
      school_id: HYBRID_ID,
      user_id: 'user-tazad',
      email: 'tazad22@gmail.com',
      status: 'active',
      schools: { name: 'Hybrid Microschool' },
    },
  ],
  staff_members: [
    {
      school_id: SAGE_ID,
      user_id: 'user-tazad',
      email: 'tazad22@gmail.com',
      role: 'teacher_guide',
      status: 'active',
      schools: { name: 'Sage Montessori Test' },
    },
    {
      school_id: SINGLE_ID,
      user_id: 'user-single',
      email: 'single@example.test',
      role: 'teacher_guide',
      status: 'active',
      schools: { name: 'Single School' },
    },
  ],
  families: [],
  student_accounts: [],
  students: [],
}

const authUsers = [
  { id: 'user-tazad', email: 'tazad22@gmail.com' },
  { id: 'user-single', email: 'single@example.test' },
]

function comparable(value) {
  return typeof value === 'string' ? value.toLowerCase() : value
}

function createAdminHarness({ authUpdates = [] } = {}) {
  const admin = {
    schema: () => admin,
    from(table) {
      const filters = []
      let one = false

      const query = {
        select() {
          return query
        },
        eq(column, value) {
          filters.push((row) => comparable(row[column]) === comparable(value))
          return query
        },
        ilike(column, value) {
          const expected = String(value).replaceAll('\\%', '%').replaceAll('\\_', '_').toLowerCase()
          filters.push((row) => String(row[column] ?? '').toLowerCase() === expected)
          return query
        },
        in(column, values) {
          filters.push((row) => values.map(comparable).includes(comparable(row[column])))
          return query
        },
        or(expression) {
          const alternatives = expression.split(',').map((part) => {
            const [column, operator, ...rawValue] = part.split('.')
            return { column, operator, value: rawValue.join('.') }
          })
          filters.push((row) => alternatives.some(({ column, operator, value }) => {
            if (operator === 'eq') return comparable(row[column]) === comparable(value)
            if (operator === 'ilike') return comparable(row[column]) === comparable(value)
            return false
          }))
          return query
        },
        order() {
          return query
        },
        limit() {
          return query
        },
        maybeSingle() {
          one = true
          return query
        },
        single() {
          one = true
          return query
        },
        then(resolve, reject) {
          const rows = (tables[table] ?? []).filter((row) => filters.every((filter) => filter(row)))
          const result = { data: one ? (rows[0] ?? null) : rows, error: null }
          return Promise.resolve(result).then(resolve, reject)
        },
      }

      return query
    },
    auth: {
      admin: {
        async listUsers({ page = 1 } = {}) {
          return {
            data: { users: page === 1 ? authUsers : [] },
            error: null,
          }
        },
        async updateUserById(userId, attributes) {
          authUpdates.push({ userId, attributes })
          return { data: { user: { id: userId } }, error: null }
        },
      },
    },
  }

  return admin
}

function nextResponseJson(body, init) {
  const response = Response.json(body, init)
  response.cookies = {
    set(nameOrOptions, maybeValue) {
      const { name, value } =
        typeof nameOrOptions === 'string' ? { name: nameOrOptions, value: maybeValue } : nameOrOptions
      response.headers.append('set-cookie', `${name}=${value}`)
    },
  }
  return response
}

function loadSelectContextRoute(user, { session = null } = {}) {
  const authUpdates = []
  const refreshes = []
  const admin = createAdminHarness({ authUpdates })
  const memberships = loadTypescript(membershipsPath, membershipDeps)
  const roles = loadTypescript(rolesPath)
  const sessionClient = {
    auth: {
      async getUser() {
        return { data: { user }, error: null }
      },
      async getSession() {
        return { data: { session }, error: null }
      },
      async refreshSession() {
        refreshes.push(true)
        return { data: { session: {} }, error: null }
      },
    },
  }

  const route = loadTypescript(selectContextRoutePath, {
    'next/server': { NextResponse: { json: nextResponseJson } },
    '@/lib/admin-access': adminAccess,
    '@/lib/support-impersonation': { SUPPORT_IMPERSONATION_COOKIE: 'doodlepad_support_impersonation' },
    '@/lib/supabase/server': { createClient: async () => sessionClient },
    '@/lib/supabase/admin': { createAdminClient: () => admin },
    '@/lib/auth/roles': roles,
    '@/lib/auth/school-memberships': memberships,
  })

  return { route, authUpdates, refreshes }
}

function selectContextRequest(body) {
  return new Request('https://doodlepad.test/api/auth/select-context', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function loadRoute() {
  const memberships = loadTypescript(membershipsPath, membershipDeps)
  return loadTypescript(routePath, {
    'next/server': { NextResponse: { json: Response.json } },
    '@/lib/supabase/admin': { createAdminClient: createAdminHarness },
    '@/lib/auth/school-memberships': memberships,
  })
}

async function requestSchools(email) {
  const route = loadRoute()
  if (typeof route.POST === 'function') {
    return route.POST(new Request('https://doodlepad.test/api/auth/schools', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email }),
    }))
  }

  assert.equal(typeof route.GET, 'function', 'schools route must export GET or POST')
  const url = new URL('https://doodlepad.test/api/auth/schools')
  url.searchParams.set('email', email)
  return route.GET(new Request(url))
}

test('/api/auth/schools returns every distinct school and role for a multi-school email', async () => {
  const response = await requestSchools('  TAZAD22@GMAIL.COM  ')
  assert.equal(response.status, 200)

  const body = await response.json()
  const schools = [...body.schools].sort((a, b) => a.id.localeCompare(b.id))
  assert.deepEqual(schools, [
    {
      id: HYBRID_ID,
      name: 'Hybrid Microschool',
      role: 'operator',
      roleLabel: 'Operator',
    },
    {
      id: SAGE_ID,
      name: 'Sage Montessori Test',
      role: 'teacher_guide',
      roleLabel: 'Teacher / Staff',
    },
  ])
})

test('/api/auth/schools returns one correctly labelled membership for a single-school email', async () => {
  const response = await requestSchools('single@example.test')
  assert.equal(response.status, 200)

  const body = await response.json()
  assert.deepEqual(body.schools, [
    {
      id: SINGLE_ID,
      name: 'Single School',
      role: 'teacher_guide',
      roleLabel: 'Teacher / Staff',
    },
  ])
})

test('/api/auth/select-context rejects unauthenticated requests', async () => {
  const { route, authUpdates, refreshes } = loadSelectContextRoute(null)
  const response = await route.POST(selectContextRequest({
    schoolId: SAGE_ID,
    role: 'teacher_guide',
  }))

  assert.equal(response.status, 401)
  assert.deepEqual(await response.json(), { error: 'Unauthorized' })
  assert.equal(authUpdates.length, 0)
  assert.equal(refreshes.length, 0)
})

test('/api/auth/select-context updates preserved metadata and returns the selected role home', async () => {
  const user = {
    id: 'user-tazad',
    email: 'tazad22@gmail.com',
    app_metadata: { provider: 'email', theme: 'dark', role: 'operator', school_id: HYBRID_ID },
    user_metadata: { full_name: 'Tazad', locale: 'en-CA', role: 'operator', school_name: 'Hybrid Microschool' },
  }
  const { route, authUpdates, refreshes } = loadSelectContextRoute(user)
  const response = await route.POST(selectContextRequest({
    schoolId: SAGE_ID,
    role: 'teacher_guide',
  }))

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { success: true, redirect: '/teacher-home' })
  assert.deepEqual(authUpdates, [
    {
      userId: 'user-tazad',
      attributes: {
        app_metadata: {
          provider: 'email',
          theme: 'dark',
          role: 'teacher_guide',
          school_id: SAGE_ID,
        },
        user_metadata: {
          full_name: 'Tazad',
          locale: 'en-CA',
          role: 'teacher_guide',
          school_name: 'Sage Montessori Test',
        },
      },
    },
  ])
  assert.equal(refreshes.length, 1)
})

test('/api/auth/select-context rejects a non-member school and role without updating auth', async () => {
  const user = {
    id: 'user-tazad',
    email: 'tazad22@gmail.com',
    app_metadata: { role: 'operator', school_id: HYBRID_ID },
    user_metadata: { role: 'operator', school_name: 'Hybrid Microschool' },
  }
  const { route, authUpdates, refreshes } = loadSelectContextRoute(user)
  const response = await route.POST(selectContextRequest({
    schoolId: SINGLE_ID,
    role: 'teacher_guide',
  }))

  assert.equal(response.status, 403)
  assert.match((await response.json()).error, /do not have access/i)
  assert.equal(authUpdates.length, 0)
  assert.equal(refreshes.length, 0)
})

test('platform admins get a Doodlepad Admin Panel option alongside school memberships', async () => {
  const memberships = loadTypescript(membershipsPath, membershipDeps)
  const platform = memberships.getPlatformAdminMembership('Platform-Admin@example.test')
  assert.deepEqual(platform, {
    id: 'platform_admin',
    name: 'Doodlepad Admin Panel',
    role: 'admin',
    roleLabel: 'Platform Administrator',
  })
  assert.equal(memberships.getPlatformAdminMembership('super-admin@example.test').role, 'super_admin')
  assert.equal(memberships.getPlatformAdminMembership('someone@example.com'), null)

  const response = await requestSchools('platform-admin@example.test')
  const { schools } = await response.json()
  assert.equal(schools[0].id, 'platform_admin')
  assert.equal(schools.length, 1)
})

test('non-admin emails never see the platform admin option', async () => {
  const response = await requestSchools('single@example.test')
  const { schools } = await response.json()
  assert.ok(!schools.some((school) => school.id === 'platform_admin'))
})

test('select-context for platform_admin sets dp_admin_token and keeps the admin role', async () => {
  const user = {
    id: 'user-tazad',
    email: 'platform-admin@example.test',
    app_metadata: { role: 'admin', school_id: HYBRID_ID },
    user_metadata: {},
  }
  const { route, authUpdates } = loadSelectContextRoute(user, {
    session: { access_token: 'jwt-123' },
  })
  const response = await route.POST(selectContextRequest({ schoolId: 'platform_admin', role: 'admin' }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { success: true, redirect: '/admin/schools' })
  assert.match(response.headers.get('set-cookie') ?? '', /dp_admin_token=jwt-123/)
  assert.equal(authUpdates.length, 0)
})

test('select-context never overwrites a platform admin role with a school role', async () => {
  const user = {
    id: 'user-tazad',
    email: 'platform-admin@example.test',
    app_metadata: { role: 'admin', school_id: HYBRID_ID },
    user_metadata: { role: 'admin' },
  }
  const { route, authUpdates } = loadSelectContextRoute(user)
  const response = await route.POST(selectContextRequest({ schoolId: SAGE_ID, role: 'teacher_guide' }))
  assert.equal(response.status, 200)
  const { app_metadata, user_metadata } = authUpdates[0].attributes
  assert.equal(app_metadata.role, 'admin')
  assert.equal(app_metadata.active_role, 'teacher_guide')
  assert.equal(app_metadata.school_id, SAGE_ID)
  assert.equal(user_metadata.role, 'admin')
})
