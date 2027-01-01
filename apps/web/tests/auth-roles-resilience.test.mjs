import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const path = (file) => fileURLToPath(new URL(`../src/lib/${file}`, import.meta.url))
const roles = loadTypescript(path('auth/roles.ts'))
const { getUserRole, getRoleHomePath } = roles

test('role only in user_metadata resolves correctly', () => {
  assert.equal(getUserRole({ user_metadata: { role: 'teacher_guide' } }), 'teacher_guide')
  assert.equal(getUserRole({ user_metadata: { role: 'parent' } }), 'parent')
})

test("'teacher' alias in user_metadata maps to 'teacher_guide'", () => {
  assert.equal(getUserRole({ user_metadata: { role: 'teacher' } }), 'teacher_guide')
})

test('role in app_metadata resolves correctly', () => {
  assert.equal(getUserRole({ app_metadata: { role: 'parent' } }), 'parent')
  assert.equal(getUserRole({ app_metadata: { role: 'teacher_guide' } }), 'teacher_guide')
})

test('retired student accounts never fall through to operator', () => {
  for (const user of [
    { app_metadata: { role: 'student' } },
    { user_metadata: { role: 'student' } },
    { email: 'maya123@students.doodlepad.invalid', app_metadata: {} },
  ]) {
    assert.equal(roles.isRetiredStudentAccount(user), true)
    assert.equal(getUserRole(user), 'parent')
  }
  assert.equal(roles.isRetiredStudentAccount({ app_metadata: { role: 'parent' } }), false)
  assert.equal(roles.isRetiredStudentAccount(null), false)
  assert.match(roles.STUDENT_ACCOUNTS_RETIRED_MESSAGE, /Student accounts are no longer supported/)
  assert.equal(roles.STUDENT_ACCOUNTS_RETIRED_PATH, '/login?notice=student-accounts-retired')
})

test('app_metadata.role takes precedence over user_metadata.role when both exist', () => {
  assert.equal(
    getUserRole({ app_metadata: { role: 'parent' }, user_metadata: { role: 'student' } }),
    'parent',
  )
})

test("fallback to least-privileged 'parent' when neither app_metadata nor user_metadata has a role", () => {
  assert.equal(getUserRole({ app_metadata: {}, user_metadata: {} }), 'parent')
})

test("fallback to least-privileged 'parent' for null/undefined user", () => {
  assert.equal(getUserRole(null), 'parent')
  assert.equal(getUserRole(undefined), 'parent')
})

test('getRoleHomePath maps each role to its home path', () => {
  assert.equal(getRoleHomePath('teacher_guide'), '/teacher-home')
  assert.equal(getRoleHomePath('parent'), '/parents')
  assert.equal(getRoleHomePath('operator'), '/dashboard')
})
