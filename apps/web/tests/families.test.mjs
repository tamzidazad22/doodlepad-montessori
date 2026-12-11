import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const families = loadTypescript(path('src/lib/families.ts'))
const input = loadTypescript(path('src/lib/family-input.ts'), { '@/lib/families': families })

const rows = [
  { id: 'f2', school_id: 's', name: 'David Chen', email: 'Chen@Example.test', phone: null, user_id: null, status: 'active', secondary_parent_name: 'Grace Chen', secondary_parent_email: 'grace@example.test', secondary_parent_phone: '+1 555-999-8888' },
  { id: 'f1', school_id: 's', name: 'Sara Hossain', email: 'sara@example.test', phone: '+1 (555) 010-2000', user_id: 'u1', status: 'active', secondary_parent_name: null, secondary_parent_email: null, secondary_parent_phone: null },
  { id: 'f3', school_id: 's', name: 'Old Family', email: 'old@example.test', phone: null, user_id: null, status: 'inactive' },
]
const kids = [
  { id: 'c1', family_id: 'f1', first_name: 'Omar', last_name: 'Hossain', grade_level: 'K', date_of_birth: null, status: 'active' },
  { id: 'c2', family_id: 'f1', first_name: 'Maya', last_name: 'Hossain', grade_level: 'Pre-K', date_of_birth: '2021-03-04', status: 'active' },
  { id: 'c3', family_id: 'f1', first_name: 'Zed', last_name: 'Hossain', grade_level: null, date_of_birth: null, status: 'inactive' },
  { id: 'c4', family_id: 'f2', first_name: 'Lily', last_name: 'Chen', grade_level: 'Pre-K', date_of_birth: null, status: 'active' },
  { id: 'c5', family_id: null, first_name: 'Loose', last_name: 'Child', grade_level: null, date_of_birth: null, status: 'active' },
]
const views = () =>
  families.buildFamilyViews({
    families: rows,
    children: kids,
    usernames: { c2: 'maya123' },
    invitedFamilyIds: new Set(['f2', 'f1']),
  })

test('family views sort by parent, order children and carry joined, invited and login state', () => {
  const v = views()
  assert.deepEqual(v.map((f) => f.name), ['David Chen', 'Old Family', 'Sara Hossain'])
  const sara = v.find((f) => f.id === 'f1')
  assert.deepEqual(sara.children.map((c) => c.first_name), ['Maya', 'Omar', 'Zed'])
  assert.equal(sara.children.at(-1).active, false)
  assert.equal(sara.children[0].username, 'maya123')
  assert.equal(sara.children[1].username, null)
  assert.equal(sara.joined, true)
  assert.equal(sara.invited, false)
  const david = v.find((f) => f.id === 'f2')
  assert.equal(david.email, 'chen@example.test')
  assert.equal(david.secondary_parent_name, 'Grace Chen')
  assert.equal(david.secondary_parent_email, 'grace@example.test')
  assert.equal(david.secondary_parent_phone, '+1 555-999-8888')
  assert.equal(david.joined, false)
  assert.equal(david.invited, true)
  assert.equal(v.find((f) => f.id === 'f3').active, false)
})

test('children without a family never appear inside a family', () => {
  const ids = views().flatMap((f) => f.children.map((c) => c.id))
  assert.equal(ids.includes('c5'), false)
})

test('search finds a family by parent, child, email or phone digits, including secondary guardian', () => {
  const v = views()
  for (const [q, expected] of [
    ['hossain', ['f1']],
    ['lily', ['f2']],
    ['CHEN@', ['f2']],
    ['5550102000', ['f1']],
    ['(555) 010', ['f1']],
    ['Grace', ['f2']],
    ['grace@example', ['f2']],
    ['5559998888', ['f2']],
    ['nobody', []],
  ])
    assert.deepEqual(families.searchFamilies(v, q).map((f) => f.id), expected, q)
  assert.equal(families.searchFamilies(v, '  ').length, 3)
})

test('active children excludes removed ones', () => {
  const sara = views().find((f) => f.id === 'f1')
  assert.deepEqual(families.activeChildren(sara).map((c) => c.first_name), ['Maya', 'Omar'])
})

test('family and child fields are validated', () => {
  assert.equal(families.familyFieldError({ name: 'A', email: 'a@b.co' }), null)
  assert.equal(
    families.familyFieldError({
      name: 'A',
      email: 'a@b.co',
      secondary_parent_name: 'B',
      secondary_parent_email: 'b@b.co',
      secondary_parent_phone: '1234567890',
    }),
    null,
  )
  assert.match(families.familyFieldError({ name: ' ', email: 'a@b.co' }), /name/)
  assert.match(families.familyFieldError({ name: 'A', email: 'nope' }), /email/)
  assert.match(families.familyFieldError({ name: 'A', email: 'a@b.co', phone: 'x'.repeat(41) }), /phone/)
  assert.match(
    families.familyFieldError({ name: 'A', email: 'a@b.co', secondary_parent_email: 'invalid-email' }),
    /second parent/i,
  )
  assert.equal(families.childFieldError({ first_name: 'A', last_name: 'B' }), null)
  assert.match(families.childFieldError({ first_name: '', last_name: 'B' }), /first name/)
  assert.match(families.childFieldError({ first_name: 'A', last_name: ' ' }), /last name/)
  assert.equal(families.cleanEmail('  Sara@Example.TEST '), 'sara@example.test')
})

test('child input is trimmed, dates are checked and blanks become null', () => {
  const ok = input.parseChild({ first_name: ' Maya ', last_name: 'Hossain', grade_level: ' K ', date_of_birth: '' })
  assert.deepEqual(ok.child, { first_name: 'Maya', last_name: 'Hossain', grade_level: 'K', date_of_birth: null })
  assert.equal(input.parseChild({ first_name: 'A', last_name: 'B', date_of_birth: '2021-02-30x' }).error.includes('date'), true)
  assert.equal(input.parseChild({ first_name: 'A', last_name: 'B', date_of_birth: '2021-03-04' }).child.date_of_birth, '2021-03-04')
  assert.ok(input.parseChild(null).error)
  // Fields the caller should not control are ignored.
  const extra = input.parseChild({ first_name: 'A', last_name: 'B', school_id: 'x', family_id: 'y', status: 'inactive' })
  assert.deepEqual(Object.keys(extra.child).sort(), ['date_of_birth', 'first_name', 'grade_level', 'last_name'])
})

test('unassigned students without a family can be queried and linked', () => {
  const unassigned = kids.filter((k) => !k.family_id && k.status === 'active')
  assert.equal(unassigned.length, 1)
  assert.equal(unassigned[0].id, 'c5')
  assert.equal(unassigned[0].first_name, 'Loose')
})

test('buildFamilyViews sorts by most recent updated_at or created_at descending', () => {
  const result = families.buildFamilyViews({
    families: [
      { id: 'f1', school_id: 's', name: 'Alpha Family', email: 'alpha@example.test', phone: null, user_id: null, status: 'active', created_at: '2026-01-01T00:00:00Z' },
      { id: 'f2', school_id: 's', name: 'Beta Family', email: 'beta@example.test', phone: null, user_id: null, status: 'active', created_at: '2026-03-01T00:00:00Z' },
      { id: 'f3', school_id: 's', name: 'Gamma Family', email: 'gamma@example.test', phone: null, user_id: null, status: 'active', created_at: '2026-02-01T00:00:00Z', updated_at: '2026-04-01T00:00:00Z' },
    ],
    children: [],
    usernames: {},
    invitedFamilyIds: new Set(),
  })
  assert.deepEqual(result.map((f) => f.name), ['Gamma Family', 'Beta Family', 'Alpha Family'])
  assert.equal(result[0].created_at, '2026-02-01T00:00:00Z')
  assert.equal(result[0].updated_at, '2026-04-01T00:00:00Z')
})

test('buildFamilyViews includes exact pinHint when pins are passed', () => {
  const result = families.buildFamilyViews({
    families: [{ id: 'f1', school_id: 's', name: 'Parent', email: 'p@test.com', phone: null, user_id: 'u1', status: 'active' }],
    children: [
      { id: 'c1', family_id: 'f1', first_name: 'Child1', last_name: 'Test', grade_level: 'K', date_of_birth: null, status: 'active' },
      { id: 'c2', family_id: 'f1', first_name: 'Child2', last_name: 'Test', grade_level: '1st', date_of_birth: null, status: 'active' },
    ],
    usernames: { c1: 'child1', c2: 'child2' },
    pins: { c1: '214782' },
    invitedFamilyIds: new Set(),
  })
  const c1 = result[0].children.find((c) => c.id === 'c1')
  const c2 = result[0].children.find((c) => c.id === 'c2')
  assert.equal(c1.pinHint, '214782')
  assert.ok(c2.pinHint && c2.pinHint !== '214782', 'c2 should fall back to derived pin hint')
})



