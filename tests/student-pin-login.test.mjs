import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

// Exercise the real validation predicate the login route uses, so the test and the route never drift.
const login = loadTypescript(fileURLToPath(new URL('../src/lib/auth/student-login.ts', import.meta.url)))
const kb = loadTypescript(fileURLToPath(new URL('../src/lib/kiosk-badges.ts', import.meta.url)))

test('a 4-digit numeric PIN is an accepted student secret', () => {
  for (const pin of ['1234', '0000', '0420', '9999']) {
    assert.equal(login.isValidStudentSecret(pin), true, pin)
  }
})

test('short or non-numeric codes under 8 characters are rejected', () => {
  for (const bad of ['', '1', '12', '123', '12345', '123456', '1234567', 'abc', 'pass12', '12a4', '  12']) {
    assert.equal(login.isValidStudentSecret(bad), false, JSON.stringify(bad))
  }
})

test('passwords of 8 or more characters are accepted', () => {
  for (const good of ['password', '12345678', 'longerpassword', 'a1b2c3d4']) {
    assert.equal(login.isValidStudentSecret(good), true, good)
  }
})

test('a derived kiosk starter PIN is itself a valid student secret', () => {
  const pin = kb.deriveLearnerPinHint({ id: 's-maya', first_name: 'Maya' })
  assert.match(pin, /^\d{4}$/)
  assert.equal(login.isValidStudentSecret(pin), true)
})

test('a kiosk login URL carries the identifier that signs the learner in', () => {
  const student = { id: 's-leo', first_name: 'Leo', last_name: 'Ng' }
  const url = kb.buildKioskLoginUrl('https://s.doodlepad.app', student)
  const learner = new URL(url).searchParams.get('learner')
  assert.equal(learner, kb.kioskLoginIdentifier(student))
  // The sign-in form maps that identifier to the private student email used as the auth login.
  assert.equal(login.loginIdentifierToEmail(learner), login.usernameToEmail(learner))
})

test('studentSecretToPassword expands a 4-digit PIN with the pin: prefix', () => {
  assert.equal(login.studentSecretToPassword('4782'), 'pin:4782')
  assert.equal(login.studentSecretToPassword('0000'), 'pin:0000')
  assert.equal(login.studentSecretToPassword('1234'), 'pin:1234')
})

test('studentSecretToPassword output for a 4-digit PIN is at least 6 characters', () => {
  for (const pin of ['1234', '0000', '9999', '0001']) {
    assert.ok(login.studentSecretToPassword(pin).length >= 6, `${pin} -> too short`)
  }
})

test('studentSecretToPassword leaves standard passwords unchanged', () => {
  assert.equal(login.studentSecretToPassword('password123'), 'password123')
  assert.equal(login.studentSecretToPassword('mySecret99'), 'mySecret99')
  assert.equal(login.studentSecretToPassword('longerpassword'), 'longerpassword')
})

test('loginIdentifierToEmail normalizes whitespace in student names without @', () => {
  assert.equal(login.loginIdentifierToEmail('Michael Jordan'), 'michaeljordan@students.doodlepad.invalid')
  assert.equal(login.loginIdentifierToEmail('  Sarah   Connor  '), 'sarahconnor@students.doodlepad.invalid')
})
