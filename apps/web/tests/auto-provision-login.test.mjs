import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))

const families = loadTypescript(path('src/lib/families.ts'))
const kb = loadTypescript(path('src/lib/kiosk-badges.ts'))
const login = loadTypescript(path('src/lib/auth/student-login.ts'))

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
