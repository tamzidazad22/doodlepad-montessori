import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const f = loadTypescript(fileURLToPath(new URL('../src/lib/families.ts', import.meta.url)))
const student = (id, first, last, extra = {}) => ({
  id,
  first_name: first,
  last_name: last,
  grade_level: '3rd',
  parent_name: 'Dana Chen',
  parent_email: 'dana@example.com',
  parent_phone: '555-0100',
  status: 'active',
  ...extra,
})

test('siblings share one family, matched on email regardless of case or spacing', () => {
  const { families } = f.groupFamilies([
    student('1', 'Noah', 'Chen'),
    student('2', 'Ava', 'Chen', { parent_email: ' Dana@Example.com ', grade_level: '5th' }),
  ])
  assert.equal(families.length, 1)
  assert.equal(families[0].email, 'dana@example.com')
  assert.deepEqual(
    families[0].children.map((c) => c.name),
    ['Ava Chen', 'Noah Chen'],
  )
})

test('the first filled-in name and phone win when siblings were entered differently', () => {
  const { families } = f.groupFamilies([
    student('1', 'Ava', 'Chen', { parent_name: '', parent_phone: null }),
    student('2', 'Noah', 'Chen', { parent_name: 'Dana Chen', parent_phone: '555-0199' }),
  ])
  assert.equal(families[0].name, 'Dana Chen')
  assert.equal(families[0].phone, '555-0199')
})

test('inactive students are left out and students without a parent email are listed separately', () => {
  const { families, withoutEmail } = f.groupFamilies([
    student('1', 'Ava', 'Chen'),
    student('2', 'Old', 'Student', { status: 'inactive', parent_email: 'gone@example.com' }),
    student('3', 'Zoe', 'Martin', { parent_email: null }),
    student('4', 'Liam', 'Obi', { parent_email: '   ' }),
  ])
  assert.deepEqual(families.map((x) => x.email), ['dana@example.com'])
  assert.deepEqual(withoutEmail.map((s) => s.first_name), ['Liam', 'Zoe'])
})

test('families are sorted by parent name, falling back to email', () => {
  const { families } = f.groupFamilies([
    student('1', 'A', 'One', { parent_name: 'Zed Adams', parent_email: 'z@example.com' }),
    student('2', 'B', 'Two', { parent_name: '', parent_email: 'bob@example.com' }),
    student('3', 'C', 'Three', { parent_name: 'amy Lee', parent_email: 'a@example.com' }),
  ])
  assert.deepEqual(families.map((x) => x.email), ['a@example.com', 'bob@example.com', 'z@example.com'])
})

test('search matches parent, child, email and phone digits', () => {
  const { families } = f.groupFamilies([
    student('1', 'Ava', 'Chen'),
    student('2', 'Mia', 'Rossi', { parent_name: 'Luca Rossi', parent_email: 'luca@example.com', parent_phone: '(416) 555-0123' }),
  ])
  assert.equal(f.searchFamilies(families, '').length, 2)
  assert.deepEqual(f.searchFamilies(families, 'rossi').map((x) => x.name), ['Luca Rossi'])
  assert.deepEqual(f.searchFamilies(families, 'ava').map((x) => x.name), ['Dana Chen'])
  assert.deepEqual(f.searchFamilies(families, 'LUCA@').map((x) => x.email), ['luca@example.com'])
  assert.deepEqual(f.searchFamilies(families, '416 555').map((x) => x.name), ['Luca Rossi'])
  assert.equal(f.searchFamilies(families, 'nobody').length, 0)
})
