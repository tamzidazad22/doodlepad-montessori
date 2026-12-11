import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))

const families = loadTypescript(path('src/lib/families.ts'))
const kb = loadTypescript(path('src/lib/kiosk-badges.ts'))
const login = loadTypescript(path('src/lib/auth/student-login.ts'))
const serverLogin = loadTypescript(path('src/lib/auth/student-login-server.ts'))

test('sanitizeCreatedBy sanitizes non-UUID inputs to null and preserves valid UUIDs', () => {
  const { sanitizeCreatedBy } = serverLogin
  assert.equal(sanitizeCreatedBy('system'), null)
  assert.equal(sanitizeCreatedBy(''), null)
  assert.equal(sanitizeCreatedBy(null), null)
  assert.equal(sanitizeCreatedBy(undefined), null)
  assert.equal(sanitizeCreatedBy('   '), null)
  assert.equal(sanitizeCreatedBy('invalid-uuid-string'), null)
  assert.equal(sanitizeCreatedBy('12345'), null)

  const validUuid = 'e03edadb-7fde-4a24-998a-685a739d457d'
  assert.equal(sanitizeCreatedBy(validUuid), validUuid)
  assert.equal(sanitizeCreatedBy(`  ${validUuid}  `), validUuid)
  assert.equal(sanitizeCreatedBy('E03EDADB-7FDE-4A24-998A-685A739D457D'), 'E03EDADB-7FDE-4A24-998A-685A739D457D')
})

test('autoProvisionStudentAccount sanitizes createdBy when inserting into student_accounts', async () => {
  let insertedRecord = null
  const fakeAdmin = {
    from: (table) => {
      assert.equal(table, 'student_accounts')
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null }),
          }),
        }),
        insert: async (record) => {
          insertedRecord = record
          return { error: null }
        },
      }
    },
    auth: {
      admin: {
        createUser: async () => ({
          data: { user: { id: 'auth-user-123' } },
          error: null,
        }),
        deleteUser: async () => ({ error: null }),
      },
    },
  }

  const result = await serverLogin.autoProvisionStudentAccount(fakeAdmin, {
    studentId: '11111111-2222-3333-4444-555555555555',
    schoolId: '66666666-7777-8888-9999-000000000000',
    firstName: 'Alice',
    lastName: 'Wonderland',
    createdBy: 'system',
  })

  assert.equal(result.ok, true)
  assert.ok(insertedRecord)
  assert.equal(insertedRecord.created_by, null, 'literal "system" must be sanitized to null')
})

test('buildFamilyViews includes pinHint for children with a username', () => {
  const result = families.buildFamilyViews({
    families: [{ id: 'f1', school_id: 's', name: 'Test Parent', email: 'p@test.com', phone: null, user_id: 'u1', status: 'active' }],
    children: [{ id: 'c1', family_id: 'f1', first_name: 'Maya', last_name: 'Smith', grade_level: 'K', date_of_birth: null, status: 'active' }],
    usernames: { c1: 'maya123' },
    invitedFamilyIds: new Set(),
  })
  const child = result[0].children[0]
  assert.equal(child.username, 'maya123')
  assert.ok(typeof child.pinHint === 'string', 'pinHint should be a string')
  assert.match(child.pinHint, /^\d{6}$/, 'pinHint should be a 6-digit string')
})

test('buildFamilyViews prefers stored pin over derived pinHint when pins are provided', () => {
  const result = families.buildFamilyViews({
    families: [{ id: 'f1', school_id: 's', name: 'Test Parent', email: 'p@test.com', phone: null, user_id: 'u1', status: 'active' }],
    children: [{ id: 'c1', family_id: 'f1', first_name: 'Maya', last_name: 'Smith', grade_level: 'K', date_of_birth: null, status: 'active' }],
    usernames: { c1: 'maya123' },
    pins: { c1: '214782' },
    invitedFamilyIds: new Set(),
  })
  const child = result[0].children[0]
  assert.equal(child.username, 'maya123')
  assert.equal(child.pinHint, '214782', 'should use the real stored PIN')
})

test('buildFamilyViews has null pinHint for children without a username', () => {
  const result = families.buildFamilyViews({
    families: [{ id: 'f1', school_id: 's', name: 'Test Parent', email: 'p@test.com', phone: null, user_id: null, status: 'active' }],
    children: [{ id: 'c2', family_id: 'f1', first_name: 'Leo', last_name: 'Brown', grade_level: null, date_of_birth: null, status: 'active' }],
    usernames: {},
    invitedFamilyIds: new Set(),
  })
  assert.equal(result[0].children[0].pinHint, null)
})

test('deriveLearnerPinHint is deterministic: same student always produces same PIN', () => {
  const student = { id: 's-abc', first_name: 'Maya', last_name: 'Smith', username: 'maya123' }
  const pin1 = kb.deriveLearnerPinHint(student)
  const pin2 = kb.deriveLearnerPinHint(student)
  assert.equal(pin1, pin2)
  assert.match(pin1, /^\d{6}$/)
})

test('studentSecretToPassword(pin) produces a password >= 6 chars for any 4-digit PIN', () => {
  for (const pin of ['0000', '1234', '5678', '9999']) {
    const pw = login.studentSecretToPassword(pin)
    assert.ok(pw.length >= 6, `${pin} -> ${pw} is too short`)
  }
})
