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

test('deriveLearnerPinHint returns a stable 6-digit code prefixed by school code', () => {
  const student = { id: 's-leo', first_name: 'Leo' }
  const pin = kb.deriveLearnerPinHint(student)
  assert.match(pin, /^\d{6}$/)
  assert.equal(pin, kb.deriveLearnerPinHint(student))
  assert.notEqual(pin.slice(2), '0000')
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

test('deriveLearnerPinHint is a deterministic 6-digit code that is never 0000', () => {
  for (const student of [
    { id: 'a', first_name: 'Ada' },
    { id: 'b', username: 'leo.k' },
    { id: 'c' },
    { id: 'd', first_name: 'Zoe', last_name: 'Ng' },
  ]) {
    const pin = kb.deriveLearnerPinHint(student)
    assert.match(pin, /^\d{6}$/)
    assert.notEqual(pin.slice(2), '0000')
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
  assert.match(badge.pinHint, /^\d{6}$/)
  assert.ok(badge.loginUrl.includes('learner=mayak'))
  assert.ok(badge.qrDataUri.startsWith('data:image/svg+xml'))
  assert.ok(kb.KIOSK_AVATARS.includes(badge.avatar))
})

test('school numeric code and student code formatting works as expected', () => {
  assert.equal(kb.getSchoolNumericCode('ebf28897-84dc-5184-b951-21147220f3bd'), '21')
  assert.equal(kb.getSchoolNumericCode('dbe2b722-28d9-4591-b948-93badc967287'), '10')
  assert.equal(kb.getSchoolNumericCode('d8457f50-a9c3-5e6c-ac1d-dbb0ae68b838'), '12')
  assert.equal(kb.getSchoolNumericCode('654815ad-1788-5370-8bfd-51bec5214b83'), '14')
  assert.equal(kb.getSchoolNumericCode('7128131a-5a4a-422a-b07f-0aca6b7b92fe'), '16')
  assert.equal(kb.getSchoolNumericCode(null), '21')

  assert.equal(kb.getSchoolIdFromNumericCode('21'), 'ebf28897-84dc-5184-b951-21147220f3bd')
  assert.equal(kb.getSchoolIdFromNumericCode('10'), 'dbe2b722-28d9-4591-b948-93badc967287')
  assert.equal(kb.getSchoolIdFromNumericCode('99'), null)

  assert.equal(kb.formatStudentCode('213864'), '21 - 3864')
  assert.equal(kb.formatStudentCode('1234'), '1234')
})
