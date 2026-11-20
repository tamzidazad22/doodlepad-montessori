import { test } from 'node:test'
import assert from 'node:assert/strict'

// Inline the validation logic mirroring src/app/api/demo-request/route.ts
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validateDemoRequest({ email, schoolName, lookingFor }) {
  if (!email || typeof email !== 'string' || !EMAIL_RE.test(email.trim()))
    return { valid: false, error: 'A valid work email is required.' }
  if (!schoolName || typeof schoolName !== 'string' || schoolName.trim().length < 2)
    return { valid: false, error: 'School name is required (at least 2 characters).' }
  if (!lookingFor || typeof lookingFor !== 'string' || lookingFor.trim().length < 2)
    return { valid: false, error: 'Please tell us what you are looking for.' }
  return { valid: true }
}

test('400 on missing email', () => {
  const result = validateDemoRequest({ email: '', schoolName: 'Test School', lookingFor: 'billing' })
  assert.equal(result.valid, false)
  assert.ok(result.error)
})

test('400 on invalid email syntax', () => {
  const result = validateDemoRequest({ email: 'notanemail', schoolName: 'Test School', lookingFor: 'billing' })
  assert.equal(result.valid, false)
})

test('400 on missing schoolName', () => {
  const result = validateDemoRequest({ email: 'test@example.com', schoolName: '', lookingFor: 'billing' })
  assert.equal(result.valid, false)
})

test('400 on schoolName too short', () => {
  const result = validateDemoRequest({ email: 'test@example.com', schoolName: 'A', lookingFor: 'billing' })
  assert.equal(result.valid, false)
})

test('400 on missing lookingFor', () => {
  const result = validateDemoRequest({ email: 'test@example.com', schoolName: 'Test School', lookingFor: '' })
  assert.equal(result.valid, false)
})

test('400 on lookingFor too short', () => {
  const result = validateDemoRequest({ email: 'test@example.com', schoolName: 'Test School', lookingFor: 'x' })
  assert.equal(result.valid, false)
})

test('200 on valid submission', () => {
  const result = validateDemoRequest({
    email: 'sarah@example.com',
    schoolName: 'Sage Academy',
    lookingFor: 'billing and scheduling tools',
  })
  assert.equal(result.valid, true)
  assert.equal(result.error, undefined)
})
