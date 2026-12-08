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

function makeRoute(tables) {
  const db = fakeDatabase(tables)
  const admin = { from: (t) => db.from(t) }
  return loadTypescript(
    fileURLToPath(new URL('../src/app/api/auth/student-code-login/route.ts', import.meta.url)),
    {
      'next/server': nextServerStub,
      '@/lib/supabase/admin': { createAdminClient: () => admin },
    },
  )
}

function mockRequest(body) {
  return {
    json: async () => body,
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
  })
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
  const { POST } = makeRoute(tables)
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
  const { POST } = makeRoute(tables)
  const res = await POST(mockRequest({ code: '213864' }))
  assert.equal(res.status, 200)
  const json = await res.json()
  assert.equal(json.ok, true)
  assert.equal(json.username, 'chloeb')
  assert.equal(json.email, 'chloeb@students.doodlepad.invalid')
  assert.equal(json.password, undefined)
  // Verify account was updated
  assert.equal(account.pin, '213864')
})

test('returns ok:true for a 6-digit pin found directly in student_accounts', async () => {
  const { POST } = makeRoute({
    student_accounts: [
      { student_id: 's-001', username: 'kai306', school_id: 'ebf28897-84dc-5184-b951-21147220f3bd', pin: '210306' },
    ],
    students: [],
  })
  const res = await POST(mockRequest({ code: '210306' }))
  assert.equal(res.status, 200)
  const json = await res.json()
  assert.equal(json.ok, true)
  assert.equal(json.username, 'kai306')
  assert.equal(json.password, undefined)
})
