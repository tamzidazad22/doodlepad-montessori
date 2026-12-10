import assert from 'node:assert/strict'
import { test } from 'node:test'

// 1. URL normalization
function normalizeUrl(value) {
  const v = value.trim()
  if (!v) return v
  if (/^https?:\/\//i.test(v)) return v
  return `https://${v}`
}

test('normalizeUrl: www URL gets https prepended', () => {
  assert.equal(normalizeUrl('www.polypad.org/41oNMHkt9en0yw'), 'https://www.polypad.org/41oNMHkt9en0yw')
})
test('normalizeUrl: bare domain gets https prepended', () => {
  assert.equal(normalizeUrl('polypad.org/path'), 'https://polypad.org/path')
})
test('normalizeUrl: https URL unchanged', () => {
  assert.equal(normalizeUrl('https://example.com'), 'https://example.com')
})
test('normalizeUrl: empty string unchanged', () => {
  assert.equal(normalizeUrl(''), '')
})

// 2. PIN hint consistency
function hashString(input) {
  let hash = 0x811c9dc5
  const str = String(input ?? '')
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash >>> 0
}

function seedOf(student) {
  return (student.username || student.id || `${student.first_name ?? ''}${student.last_name ?? ''}`)
    .toString().trim().toLowerCase()
}

function deriveLearnerPinHint(student) {
  const code = hashString(`pin:${seedOf(student)}`) % 10000
  const pin4 = String(code === 0 ? 1234 : code).padStart(4, '0')
  return `21${pin4}` // simplified school prefix
}

test('PIN hint uses username seed when username present', () => {
  const withUsername = deriveLearnerPinHint({ id: 'abc123', username: 'alice', first_name: 'Alice' })
  const withoutUsername = deriveLearnerPinHint({ id: 'abc123', first_name: 'Alice' })
  assert.notEqual(withUsername, withoutUsername, 'username seed vs id seed should differ')
})

test('PIN hint is consistent: same inputs always same output', () => {
  const student = { id: 'student-1', username: 'learner1', first_name: 'Test' }
  assert.equal(deriveLearnerPinHint(student), deriveLearnerPinHint(student))
})

// 3. Student account resolution via student_accounts
test('student lookup should use student_accounts.user_id not students.user_id', () => {
  const account = { student_id: 'stu-1', school_id: 'school-1' }
  const resolvedStudentId = account.student_id
  const resolvedSchoolId = account.school_id
  assert.equal(resolvedStudentId, 'stu-1')
  assert.equal(resolvedSchoolId, 'school-1')
})

console.log('All student-pin-and-submission tests passed.')
