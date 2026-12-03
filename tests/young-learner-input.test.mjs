import { test } from 'node:test'
import assert from 'node:assert/strict'

// Contract tests for the YoungLearner direct code typing input behavior
const PIN_LENGTH = 6

function cleanInput(val) {
  return val.replace(/\D/g, '').slice(0, PIN_LENGTH)
}

function shouldAutoSubmit(cleaned) {
  return cleaned.length === PIN_LENGTH
}

function canSubmitOnEnter(pin) {
  return pin.length >= 4
}

test('cleanInput strips non-digit characters and spaces', () => {
  assert.equal(cleanInput('21-3864'), '213864')
  assert.equal(cleanInput(' 21 - 3864 '), '213864')
  assert.equal(cleanInput('abc213864xyz'), '213864')
  assert.equal(cleanInput('12 34 56'), '123456')
})

test('cleanInput truncates to exactly PIN_LENGTH (6 digits)', () => {
  assert.equal(cleanInput('123456789'), '123456')
  assert.equal(cleanInput('21-386400'), '213864')
})

test('cleanInput preserves partial typing correctly', () => {
  assert.equal(cleanInput('2'), '2')
  assert.equal(cleanInput('21'), '21')
  assert.equal(cleanInput('21-3'), '213')
})

test('auto-submit triggers at exactly 6 digits', () => {
  assert.equal(shouldAutoSubmit('21386'), false)
  assert.equal(shouldAutoSubmit('213864'), true)
  assert.equal(shouldAutoSubmit('1234'), false)
})

test('canSubmitOnEnter permits 4, 5, and 6 digit codes', () => {
  assert.equal(canSubmitOnEnter(''), false)
  assert.equal(canSubmitOnEnter('12'), false)
  assert.equal(canSubmitOnEnter('123'), false)
  assert.equal(canSubmitOnEnter('1234'), true)
  assert.equal(canSubmitOnEnter('12345'), true)
  assert.equal(canSubmitOnEnter('123456'), true)
})
