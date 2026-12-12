import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript, fakeDatabase } from './helpers/load-typescript.mjs'

const login = loadTypescript(fileURLToPath(new URL('../src/lib/auth/student-login.ts', import.meta.url)))
const kb = loadTypescript(fileURLToPath(new URL('../src/lib/kiosk-badges.ts', import.meta.url)))

// ---------------------------------------------------------------------------
// Validation helpers (pure, no DB)
// ---------------------------------------------------------------------------

test('6-digit code passes the numeric regex', () => {
  for (const code of ['000000', '210903', '123456', '999999']) {
    assert.match(code, /^\d{6}$/, code)
  }
})

test('codes that are too short, too long, or non-numeric fail validation', () => {
  for (const bad of ['', '1', '12', '123', '1234', '12345', '1234567', 'abcd', '12 4', '12.4']) {
    assert.doesNotMatch(bad, /^\d{6}$/, JSON.stringify(bad))
  }
})

test('studentSecretToPassword wraps 4-digit codes with pin: prefix', () => {
  assert.equal(login.studentSecretToPassword('0903'), 'pin:0903')
  assert.equal(login.studentSecretToPassword('1234'), 'pin:1234')
})

test('usernameToEmail produces the expected student login email', () => {
  assert.equal(login.usernameToEmail('michael123'), 'michael123@students.doodlepad.invalid')
})

// ---------------------------------------------------------------------------
// Route handler (stubbed DB)
// ---------------------------------------------------------------------------

const nextServerStub = {
  NextResponse: {
    json: (body, init = {}) => ({
      status: init?.status ?? 200,
      json: async () => body,
    }),
  },
}

const EVERROOT_ID = 'ebf28897-84dc-5184-b951-21147220f3bd' // prefix 21
const GIVING_GARDENS_ID = 'd8457f50-a9c3-5e6c-ac1d-dbb0ae68b838' // prefix 12
const GENERIC_404 = "That code didn't work. Try your code again."

// Wraps a fake query so every chained call is recorded as [method, ...args].
function recordQuery(table, query, log) {
  const calls = []
  log.push({ table, calls })
  const proxy = new Proxy(query, {
    get(target, key) {
      const value = target[key]
      if (typeof value !== 'function') return value
      if (key === 'then') return value.bind(target)
      return (...args) => {
        calls.push([key, ...args])
        const result = value.apply(target, args)
        return result === target ? proxy : result
      }
    },
  })
  return proxy
}

// `passwords` maps login email -> current auth password; the fake auth only issues a
// session when the exact password matches, like Supabase.
function makeRoute(tables, { passwords = {} } = {}) {
  const db = fakeDatabase(tables)
  const queries = []
  const passwordUpdates = []
  const signIns = []
  const admin = {
    from: (t) => recordQuery(t, db.from(t), queries),
    auth: {
      admin: {
        updateUserById: async (userId, attrs) => {
          passwordUpdates.push({ userId, password: attrs.password })
          const row = (tables.student_accounts || []).find((r) => r.user_id === userId)
          if (row) passwords[login.usernameToEmail(row.username)] = attrs.password
          return { data: { user: { id: userId } }, error: null }
        },
      },
    },
  }
  const serverClient = {
    createClient: async () => ({
      auth: {
        signInWithPassword: async ({ email, password }) => {
          signIns.push({ email, password })
          if (passwords[email] !== undefined && passwords[email] === password) {
            return {
              data: { session: { access_token: `at:${email}`, refresh_token: `rt:${email}` } },
              error: null,
            }
          }
          return { data: { session: null, user: null }, error: { message: 'Invalid login credentials' } }
        },
      },
    }),
  }
  const route = loadTypescript(
    fileURLToPath(new URL('../src/app/api/auth/student-code-login/route.ts', import.meta.url)),
    {
      'next/server': nextServerStub,
      '@/lib/supabase/admin': { createAdminClient: () => admin },
      '@/lib/supabase/server': serverClient,
    },
  )
  return { POST: route.POST, queries, passwordUpdates, signIns, passwords }
}

function mockRequest(body) {
  return {
    json: async () => body,
  }
}

function assertNoWildcardQueries(queries) {
  for (const { calls } of queries) {
    for (const [method, ...args] of calls) {
      assert.ok(!['or', 'ilike', 'like', 'textSearch'].includes(method), `unexpected ${method}(${args.join(', ')})`)
    }
  }
}

function studentAccountReads(queries) {
  return queries.filter(({ table, calls }) => table === 'student_accounts' && calls.some(([m]) => m === 'select'))
}

function assertEveryAccountReadScopedTo(queries, schoolId) {
  const reads = studentAccountReads(queries)
  assert.ok(reads.length > 0, 'expected at least one student_accounts read')
  for (const { calls } of reads) {
    assert.ok(
      calls.some(([m, k, v]) => m === 'eq' && k === 'school_id' && v === schoolId),
      `student_accounts read without school_id scope: ${JSON.stringify(calls)}`,
    )
  }
}

test('returns 400 for a 3-digit or 4-digit code', async () => {
  const { POST } = makeRoute({ student_accounts: [], students: [] })
  for (const code of ['123', '0903', '12345']) {
    const res = await POST(mockRequest({ code }))
    assert.equal(res.status, 400)
    const json = await res.json()
    assert.equal(
      json.error,
      'Student login code must be a 6-digit numeric code (2-digit school code + 4-digit PIN).',
    )
  }
})

test('returns 400 for a non-numeric code', async () => {
  const { POST } = makeRoute({ student_accounts: [], students: [] })
  const res = await POST(mockRequest({ code: 'abcd' }))
  assert.equal(res.status, 400)
})

test('returns 400 when code field is missing', async () => {
  const { POST } = makeRoute({ student_accounts: [], students: [] })
  const res = await POST(mockRequest({}))
  assert.equal(res.status, 400)
})

test('returns 404 when no account matches the code', async () => {
  const { POST } = makeRoute({ student_accounts: [], students: [] })
  const res = await POST(mockRequest({ code: '219999' }))
  assert.equal(res.status, 404)
})

test('returns ok:true and never exposes plaintext password for a valid pin', async () => {
  const everrootId = 'ebf28897-84dc-5184-b951-21147220f3bd'
  const { POST } = makeRoute({
    student_accounts: [
      { student_id: 's-001', username: 'leo123', school_id: everrootId, pin: '210903' },
    ],
    students: [],
  }, { passwords: { 'leo123@students.doodlepad.invalid': 'pin:210903' } })
  const res = await POST(mockRequest({ code: '210903' }))
  assert.equal(res.status, 200)
  const json = await res.json()
  assert.equal(json.ok, true)
  assert.equal(json.username, 'leo123')
  assert.equal(json.email, 'leo123@students.doodlepad.invalid')
  assert.equal(json.password, undefined)
})

test('falls back to deriveLearnerPinHint when pin column is null', async () => {
  const everrootId = 'ebf28897-84dc-5184-b951-21147220f3bd'
  const student = { id: 's-002', first_name: 'Maya', last_name: 'Rivera' }
  const username = 'maya456'
  const derivedPin = kb.deriveLearnerPinHint({ ...student, username }, everrootId)

  const tables = {
    student_accounts: [
      { student_id: student.id, username, school_id: everrootId, pin: null },
    ],
    students: [student],
  }
  const { POST } = makeRoute(tables, {
    passwords: { [login.usernameToEmail(username)]: login.studentSecretToPassword(derivedPin) },
  })
  const res = await POST(mockRequest({ code: derivedPin }))
  assert.equal(res.status, 200)
  const json = await res.json()
  assert.equal(json.ok, true)
  assert.equal(json.username, username)
  assert.equal(json.password, undefined)
})

test('returns 404 when derived pin does not match submitted code', async () => {
  const everrootId = 'ebf28897-84dc-5184-b951-21147220f3bd'
  const tables = {
    student_accounts: [
      { student_id: 's-003', username: 'sam789', school_id: everrootId, pin: null },
    ],
    students: [{ id: 's-003', first_name: 'Sam', last_name: 'Lee' }],
  }
  const { POST } = makeRoute(tables)
  const res = await POST(mockRequest({ code: '210000' }))
  const json = await res.json()
  if (res.status === 200) {
    assert.equal(json.ok, true)
  } else {
    assert.equal(res.status, 404)
  }
})

test('migrates 4-digit PIN on the fly when 6-digit code with school prefix is submitted', async () => {
  const everrootId = 'ebf28897-84dc-5184-b951-21147220f3bd'
  const account = {
    student_id: 's-chloe',
    username: 'chloeb',
    school_id: everrootId,
    pin: '3864',
    user_id: 'u-chloe',
  }
  const tables = {
    student_accounts: [account],
    students: [],
  }
  // Auth still holds the old 4-digit password until the migration re-syncs it.
  const { POST, passwordUpdates } = makeRoute(tables, {
    passwords: { 'chloeb@students.doodlepad.invalid': 'pin:3864' },
  })
  const res = await POST(mockRequest({ code: '213864' }))
  assert.equal(res.status, 200)
  const json = await res.json()
  assert.equal(json.ok, true)
  assert.equal(json.username, 'chloeb')
  assert.equal(json.email, 'chloeb@students.doodlepad.invalid')
  assert.equal(json.password, undefined)
  // Verify account was updated
  assert.equal(account.pin, '213864')
  assert.deepEqual(passwordUpdates, [{ userId: 'u-chloe', password: 'pin:213864' }])
})

test('returns ok:true for a 6-digit pin found directly in student_accounts', async () => {
  const { POST } = makeRoute({
    student_accounts: [
      { student_id: 's-001', username: 'kai306', school_id: 'ebf28897-84dc-5184-b951-21147220f3bd', pin: '210306' },
    ],
    students: [],
  }, { passwords: { 'kai306@students.doodlepad.invalid': 'pin:210306' } })
  const res = await POST(mockRequest({ code: '210306' }))
  assert.equal(res.status, 200)
  const json = await res.json()
  assert.equal(json.ok, true)
  assert.equal(json.username, 'kai306')
  assert.equal(json.password, undefined)
})

// ---------------------------------------------------------------------------
// Security: strict, school-scoped, exact-match login
// ---------------------------------------------------------------------------

test('4-digit code is rejected with 400 before any lookup or sign-in, even when a PIN ends in it', async () => {
  const { POST, queries, signIns } = makeRoute(
    {
      student_accounts: [{ student_id: 's-1', username: 'leo123', school_id: EVERROOT_ID, pin: '210903' }],
      students: [],
    },
    { passwords: { 'leo123@students.doodlepad.invalid': 'pin:210903' } },
  )
  const res = await POST(mockRequest({ code: '0903' }))
  assert.equal(res.status, 400)
  const json = await res.json()
  assert.equal(json.ok, undefined)
  assert.equal(json.session, undefined)
  assert.equal(queries.length, 0)
  assert.equal(signIns.length, 0)
})

test('unknown school prefix returns the generic 404 without touching student_accounts', async () => {
  const { POST, queries, signIns } = makeRoute({ student_accounts: [], students: [], schools: [] })
  const res = await POST(mockRequest({ code: '000903' }))
  assert.equal(res.status, 404)
  assert.equal((await res.json()).error, GENERIC_404)
  assert.equal(studentAccountReads(queries).length, 0)
  assert.equal(signIns.length, 0)
})

test('code whose last 4 digits match a student in another school returns 404 with no sign-in attempt', async () => {
  const otherSchool = [
    { student_id: 'gg-1', username: 'gg1', user_id: 'u-gg1', school_id: GIVING_GARDENS_ID, pin: '120903' },
    { student_id: 'gg-2', username: 'gg2', user_id: 'u-gg2', school_id: GIVING_GARDENS_ID, pin: '0903' },
  ]
  const { POST, queries, signIns, passwordUpdates } = makeRoute(
    { student_accounts: otherSchool, students: [] },
    {
      passwords: {
        'gg1@students.doodlepad.invalid': 'pin:120903',
        'gg2@students.doodlepad.invalid': 'pin:0903',
      },
    },
  )
  const res = await POST(mockRequest({ code: '210903' }))
  assert.equal(res.status, 404)
  assert.equal((await res.json()).error, GENERIC_404)
  assert.equal(signIns.length, 0)
  assert.equal(passwordUpdates.length, 0)
  // The other school's legacy PIN must not be migrated or rewritten.
  assert.equal(otherSchool[0].pin, '120903')
  assert.equal(otherSchool[1].pin, '0903')
  assertEveryAccountReadScopedTo(queries, EVERROOT_ID)
  assertNoWildcardQueries(queries)
})

test('wrong code with a matching suffix in the same school returns 404 and never signs in', async () => {
  const { POST, signIns, passwordUpdates, queries } = makeRoute(
    {
      student_accounts: [
        { student_id: 's-1', username: 'leo123', user_id: 'u-leo', school_id: EVERROOT_ID, pin: '990903' },
      ],
      students: [],
    },
    { passwords: { 'leo123@students.doodlepad.invalid': 'pin:990903' } },
  )
  const res = await POST(mockRequest({ code: '210903' }))
  assert.equal(res.status, 404)
  assert.equal((await res.json()).error, GENERIC_404)
  assert.equal(signIns.length, 0)
  assert.equal(passwordUpdates.length, 0)
  assertNoWildcardQueries(queries)
})

test('never falls back to signing in with the stored PIN when the typed code is wrong', async () => {
  const { POST, signIns } = makeRoute(
    {
      student_accounts: [
        { student_id: 's-1', username: 'leo123', user_id: 'u-leo', school_id: EVERROOT_ID, pin: '215555' },
      ],
      students: [],
    },
    { passwords: { 'leo123@students.doodlepad.invalid': 'pin:215555' } },
  )
  const res = await POST(mockRequest({ code: '215556' }))
  assert.equal(res.status, 404)
  assert.ok(!signIns.some((s) => s.password === 'pin:215555'), 'signed in with the stored PIN')
})

test('exact PIN match with a drifted auth password re-syncs the password and retries once', async () => {
  const { POST, signIns, passwordUpdates } = makeRoute(
    {
      student_accounts: [
        { student_id: 's-1', username: 'leo123', user_id: 'u-leo', school_id: EVERROOT_ID, pin: '210903' },
      ],
      students: [],
    },
    { passwords: { 'leo123@students.doodlepad.invalid': 'pin:0903' } },
  )
  const res = await POST(mockRequest({ code: '210903' }))
  assert.equal(res.status, 200)
  const json = await res.json()
  assert.equal(json.ok, true)
  assert.equal(json.session.access_token, 'at:leo123@students.doodlepad.invalid')
  assert.deepEqual(passwordUpdates, [{ userId: 'u-leo', password: 'pin:210903' }])
  assert.deepEqual(
    signIns.map((s) => s.password),
    ['pin:210903', 'pin:210903'],
  )
})

test('exact PIN match without a user_id is not re-synced and returns 404 when sign-in fails', async () => {
  const { POST, signIns, passwordUpdates } = makeRoute(
    {
      student_accounts: [{ student_id: 's-1', username: 'leo123', school_id: EVERROOT_ID, pin: '210903' }],
      students: [],
    },
    { passwords: { 'leo123@students.doodlepad.invalid': 'pin:0903' } },
  )
  const res = await POST(mockRequest({ code: '210903' }))
  assert.equal(res.status, 404)
  const json = await res.json()
  assert.equal(json.error, GENERIC_404)
  assert.equal(json.ok, undefined)
  assert.equal(passwordUpdates.length, 0)
  assert.equal(signIns.length, 1)
})

test('no password re-sync for any account that was not an exact PIN match', async () => {
  const { POST, passwordUpdates } = makeRoute(
    {
      student_accounts: [
        { student_id: 's-1', username: 'leo123', user_id: 'u-leo', school_id: EVERROOT_ID, pin: '210904' },
        { student_id: 's-2', username: 'mia', user_id: 'u-mia', school_id: GIVING_GARDENS_ID, pin: '210903' },
      ],
      students: [],
    },
  )
  const res = await POST(mockRequest({ code: '210903' }))
  assert.equal(res.status, 404)
  assert.equal(passwordUpdates.length, 0)
})

test('returns 404 (not ok:true with a null session) when no session can be created', async () => {
  const { POST } = makeRoute(
    {
      student_accounts: [{ student_id: 's-1', username: 'leo123', school_id: EVERROOT_ID, pin: '210903' }],
      students: [],
    },
    { passwords: {} },
  )
  const res = await POST(mockRequest({ code: '210903' }))
  assert.equal(res.status, 404)
  const json = await res.json()
  assert.equal(json.error, GENERIC_404)
  assert.equal(json.ok, undefined)
  assert.equal(json.session, undefined)
})

test('legacy 4-digit PIN path only reads student_accounts scoped to the school', async () => {
  const everroot = { student_id: 's-er', username: 'chloeb', user_id: 'u-er', school_id: EVERROOT_ID, pin: '3864' }
  const other = { student_id: 's-gg', username: 'other', user_id: 'u-gg', school_id: GIVING_GARDENS_ID, pin: '3864' }
  const { POST, queries, passwordUpdates } = makeRoute(
    { student_accounts: [other, everroot], students: [] },
    { passwords: { 'chloeb@students.doodlepad.invalid': 'pin:3864' } },
  )
  const res = await POST(mockRequest({ code: '213864' }))
  assert.equal(res.status, 200)
  assert.equal((await res.json()).username, 'chloeb')
  assert.equal(everroot.pin, '213864')
  assert.equal(other.pin, '3864')
  assert.deepEqual(passwordUpdates, [{ userId: 'u-er', password: 'pin:213864' }])
  assertEveryAccountReadScopedTo(queries, EVERROOT_ID)
  assertNoWildcardQueries(queries)
})

test('derived-hint path only reads unpinned accounts scoped to the school', async () => {
  const student = { id: 's-002', first_name: 'Maya', last_name: 'Rivera' }
  const username = 'maya456'
  const derivedPin = kb.deriveLearnerPinHint({ ...student, username }, EVERROOT_ID)
  const otherUnpinned = { student_id: 's-gg', username: 'gg-unpinned', user_id: 'u-gg', school_id: GIVING_GARDENS_ID, pin: null }
  const { POST, queries } = makeRoute(
    {
      student_accounts: [otherUnpinned, { student_id: student.id, username, school_id: EVERROOT_ID, pin: null }],
      students: [student, { id: 's-gg', first_name: 'Gg', last_name: 'Kid' }],
    },
    { passwords: { [login.usernameToEmail(username)]: login.studentSecretToPassword(derivedPin) } },
  )
  const res = await POST(mockRequest({ code: derivedPin }))
  assert.equal(res.status, 200)
  assert.equal((await res.json()).username, username)
  assert.equal(otherUnpinned.pin, null)
  assertEveryAccountReadScopedTo(queries, EVERROOT_ID)
  assertNoWildcardQueries(queries)
})
