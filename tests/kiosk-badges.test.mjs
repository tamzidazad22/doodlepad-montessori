import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const kb = loadTypescript(file('src/lib/kiosk-badges.ts'))

test('assignAvatar is deterministic and always one of the sign-in avatars', () => {
  const student = { id: 's-maya', first_name: 'Maya', last_name: 'Khan' }
  const first = kb.assignAvatar(student)
  const second = kb.assignAvatar(student)
  assert.equal(first, second)
  assert.ok(kb.KIOSK_AVATARS.includes(first))
  // Avatars match the young-learner login grid exactly.
  assert.deepEqual([...kb.KIOSK_AVATARS], ['🦊', '🐸', '🐥', '🦋', '🐙', '🦕', '🌟', '🌈'])
})

test('deriveLearnerPinHint returns a stable 4-digit code and never 0000', () => {
  const student = { id: 's-leo', first_name: 'Leo' }
  const pin = kb.deriveLearnerPinHint(student)
  assert.match(pin, /^\d{4}$/)
  assert.equal(pin, kb.deriveLearnerPinHint(student))
  assert.notEqual(pin, '0000')
  // Different learners should generally differ.
  assert.notEqual(pin, kb.deriveLearnerPinHint({ id: 's-sam', first_name: 'Sam' }))
})

test('kioskLoginIdentifier prefers username, else slugs the name', () => {
  assert.equal(kb.kioskLoginIdentifier({ id: 'x', username: 'Maya.K', first_name: 'Maya' }), 'maya.k')
  assert.equal(kb.kioskLoginIdentifier({ id: 'x', first_name: 'Leo', last_name: "O'Brien" }), 'leoobrien')
  assert.equal(kb.kioskLoginIdentifier({ id: 'x' }), 'learner')
})

test('buildKioskLoginUrl strips trailing slash and encodes the learner', () => {
  const url = kb.buildKioskLoginUrl('https://school.doodlepad.app/', {
    id: 'x',
    username: 'maya k',
  })
  assert.equal(url, 'https://school.doodlepad.app/login?kiosk=1&learner=maya%20k')
  assert.ok(!url.includes('.app//login'))
})

test('a kiosk URL round-trips to the learner identifier it was built from', () => {
  const student = { id: 'x', first_name: 'Maya', last_name: 'Khan' }
  const identifier = kb.kioskLoginIdentifier(student)
  const url = kb.buildKioskLoginUrl('https://school.doodlepad.app', student)
  const parsed = new URL(url)
  assert.equal(parsed.pathname, '/login')
  assert.equal(parsed.searchParams.get('kiosk'), '1')
  // The learner param decodes back to exactly the derived identifier the card prints.
  assert.equal(parsed.searchParams.get('learner'), identifier)
  assert.equal(identifier, 'mayakhan')
})

test('deriveLearnerPinHint is a deterministic 4-digit code that is never 0000', () => {
  for (const student of [
    { id: 'a', first_name: 'Ada' },
    { id: 'b', username: 'leo.k' },
    { id: 'c' },
    { id: 'd', first_name: 'Zoe', last_name: 'Ng' },
  ]) {
    const pin = kb.deriveLearnerPinHint(student)
    assert.match(pin, /^\d{4}$/)
    assert.notEqual(pin, '0000')
    assert.equal(pin, kb.deriveLearnerPinHint(student))
  }
})

test('buildQrMatrix is square with corner finder patterns and is deterministic', () => {
  const grid = kb.buildQrMatrix('https://example.test/login?kiosk=1&learner=maya')
  assert.equal(grid.length, 21)
  assert.ok(grid.every((row) => row.length === 21))
  // Finder pattern cores (top-left, top-right, bottom-left) are filled.
  assert.equal(grid[3][3], true)
  assert.equal(grid[3][17], true)
  assert.equal(grid[17][3], true)
  // Outer corner of each finder is filled, the quiet ring beside it is not.
  assert.equal(grid[0][0], true)
  assert.equal(grid[7][7], false)
  assert.deepEqual(grid, kb.buildQrMatrix('https://example.test/login?kiosk=1&learner=maya'))
})

test('renderQrSvg and qrDataUri produce usable inline markup', () => {
  const svg = kb.renderQrSvg('hello')
  assert.ok(svg.startsWith('<svg'))
  assert.ok(svg.includes('<rect'))
  const uri = kb.qrDataUri('hello')
  assert.ok(uri.startsWith('data:image/svg+xml;utf8,'))
})

test('buildKioskBadge assembles every printable field', () => {
  const badge = kb.buildKioskBadge('https://s.doodlepad.app', {
    id: 's-maya',
    first_name: 'Maya',
    last_name: 'Khan',
    username: 'mayak',
    grade_level: 'Grade 2',
  })
  assert.equal(badge.name, 'Maya Khan')
  assert.equal(badge.grade, 'Grade 2')
  assert.equal(badge.identifier, 'mayak')
  assert.match(badge.pinHint, /^\d{4}$/)
  assert.ok(badge.loginUrl.includes('learner=mayak'))
  assert.ok(badge.qrDataUri.startsWith('data:image/svg+xml'))
  assert.ok(kb.KIOSK_AVATARS.includes(badge.avatar))
})
