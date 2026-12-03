import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const kb = loadTypescript(fileURLToPath(new URL('../src/lib/kiosk-badges.ts', import.meta.url)))
const login = loadTypescript(fileURLToPath(new URL('../src/lib/auth/student-login.ts', import.meta.url)))

// ---------------------------------------------------------------------------
// 1. School Numeric Prefix Generation
// ---------------------------------------------------------------------------

test('getSchoolNumericCode returns 21 for Everroot Academy', () => {
  const everrootId = 'ebf28897-84dc-5184-b951-21147220f3bd'
  assert.equal(kb.getSchoolNumericCode(everrootId), '21')
})

test('getSchoolNumericCode returns 10 for Sage Montessori', () => {
  const sageId = 'dbe2b722-28d9-4591-b948-93badc967287'
  assert.equal(kb.getSchoolNumericCode(sageId), '10')
})

test('getSchoolNumericCode falls back to 21 when schoolId is omitted or null', () => {
  assert.equal(kb.getSchoolNumericCode(), '21')
  assert.equal(kb.getSchoolNumericCode(null), '21')
  assert.equal(kb.getSchoolNumericCode(''), '21')
})

test('getSchoolNumericCode returns a deterministic 2-digit code for arbitrary school IDs', () => {
  const sampleSchoolIds = [
    'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    '11111111-2222-3333-4444-555555555555',
    '99999999-8888-7777-6666-555555555555',
    'school-random-test-id-xyz',
  ]

  for (const id of sampleSchoolIds) {
    const code1 = kb.getSchoolNumericCode(id)
    const code2 = kb.getSchoolNumericCode(id)
    // Deterministic: same input yields identical code
    assert.equal(code1, code2, `Code must be deterministic for ${id}`)
    // Must be exactly 2 numeric digits in range [10, 99]
    assert.match(code1, /^\d{2}$/, `Code must be 2 digits for ${id}`)
    const num = parseInt(code1, 10)
    assert.ok(num >= 10 && num <= 99, `Code ${num} must be between 10 and 99`)
  }
})

// ---------------------------------------------------------------------------
// 2. deriveLearnerPinHint (6-digit code with school prefix)
// ---------------------------------------------------------------------------

test('deriveLearnerPinHint returns a 6-digit code starting with school prefix', () => {
  const student = {
    id: 's-101',
    first_name: 'Chloe',
    last_name: 'Bennett',
    username: 'chloe101',
  }

  // With Everroot Academy
  const everrootCode = kb.deriveLearnerPinHint(student, 'ebf28897-84dc-5184-b951-21147220f3bd')
  assert.equal(everrootCode.length, 6, 'Pin hint must be 6 digits')
  assert.match(everrootCode, /^\d{6}$/, 'Pin hint must be 6 numeric digits')
  assert.ok(everrootCode.startsWith('21'), 'Pin hint must start with Everroot prefix 21')

  // With Sage Montessori
  const sageCode = kb.deriveLearnerPinHint(student, 'dbe2b722-28d9-4591-b948-93badc967287')
  assert.equal(sageCode.length, 6)
  assert.match(sageCode, /^\d{6}$/)
  assert.ok(sageCode.startsWith('10'), 'Pin hint must start with Sage prefix 10')

  // Same student, same school always yields identical 6-digit code
  const repeated = kb.deriveLearnerPinHint(student, 'ebf28897-84dc-5184-b951-21147220f3bd')
  assert.equal(repeated, everrootCode, 'Repeated call must produce identical pin')
})

test('deriveLearnerPinHint respects student.school_id when schoolId argument is not passed', () => {
  const student = {
    id: 's-102',
    first_name: 'Maya',
    last_name: 'Rivera',
    school_id: 'dbe2b722-28d9-4591-b948-93badc967287',
  }
  const code = kb.deriveLearnerPinHint(student)
  assert.equal(code.length, 6)
  assert.ok(code.startsWith('10'), 'Should use student.school_id to prefix with 10')
})

// ---------------------------------------------------------------------------
// 3. formatStudentCode
// ---------------------------------------------------------------------------

test('formatStudentCode formats 6-digit codes as SS - NNNN', () => {
  assert.equal(kb.formatStudentCode('213864'), '21 - 3864')
  assert.equal(kb.formatStudentCode('100903'), '10 - 0903')
  assert.equal(kb.formatStudentCode('991234'), '99 - 1234')
})

test('formatStudentCode leaves non-6-digit codes unchanged', () => {
  assert.equal(kb.formatStudentCode('1234'), '1234')
  assert.equal(kb.formatStudentCode('12345'), '12345')
  assert.equal(kb.formatStudentCode('1234567'), '1234567')
  assert.equal(kb.formatStudentCode(''), '')
})

// ---------------------------------------------------------------------------
// 4. studentSecretToPassword & isValidStudentSecret
// ---------------------------------------------------------------------------

test('studentSecretToPassword wraps 6-digit codes with pin: prefix', () => {
  assert.equal(login.studentSecretToPassword('213864'), 'pin:213864')
  assert.equal(login.studentSecretToPassword('100903'), 'pin:100903')
})

test('studentSecretToPassword continues to support 4-digit codes for backwards compatibility', () => {
  assert.equal(login.studentSecretToPassword('3864'), 'pin:3864')
  assert.equal(login.studentSecretToPassword('1234'), 'pin:1234')
})

test('studentSecretToPassword leaves standard >=8 char user passwords untouched', () => {
  assert.equal(login.studentSecretToPassword('SecretPassword123!'), 'SecretPassword123!')
})

test('isValidStudentSecret accepts 4-, 5-, and 6-digit PINs as well as long passwords', () => {
  assert.ok(login.isValidStudentSecret('213864'), '6-digit PIN is valid')
  assert.ok(login.isValidStudentSecret('3864'), '4-digit PIN is valid')
  assert.ok(login.isValidStudentSecret('12345'), '5-digit PIN is valid')
  assert.ok(login.isValidStudentSecret('MySecurePassword123'), 'Long password is valid')
  assert.ok(!login.isValidStudentSecret('123'), '3-digit code is invalid')
  assert.ok(!login.isValidStudentSecret('abc'), 'Short string is invalid')
})

// ---------------------------------------------------------------------------
// 5. buildKioskBadge with School Prefix
// ---------------------------------------------------------------------------

test('buildKioskBadge includes 6-digit pinHint with school prefix', () => {
  const student = {
    id: 's-201',
    first_name: 'Kai',
    last_name: 'Chen',
    school_id: 'ebf28897-84dc-5184-b951-21147220f3bd',
  }
  const badge = kb.buildKioskBadge('https://everroot.doodlepad.com', student)
  assert.equal(badge.pinHint.length, 6)
  assert.ok(badge.pinHint.startsWith('21'))
  assert.equal(kb.formatStudentCode(badge.pinHint), `21 - ${badge.pinHint.slice(2)}`)
})
