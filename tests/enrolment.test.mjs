import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const families = loadTypescript(path('src/lib/families.ts'))
const e = loadTypescript(path('src/lib/enrolment.ts'), { '@/lib/families': families })

const NOW = new Date('2026-11-11T12:00:00Z')
const ACTIVITIES = ['Field trips', 'Photos']
const child = (over = {}) => ({
  first_name: 'Maya',
  last_name: 'Hossain',
  date_of_birth: '2020-03-04',
  ...over,
})
const valid = (over = {}) => ({
  parent_name: 'Sara Hossain',
  parent_email: ' Sara@Example.test ',
  parent_phone: '+1 555 010 2000',
  payment_method: 'debit',
  children: [child()],
  ack_program_details: true,
  ack_waiver: true,
  ack_terms: true,
  signed_name: 'Sara Hossain',
  ...over,
})
const parse = (body) => e.parseApplication(body, ACTIVITIES, NOW)

test('age counts whole years and rejects impossible dates', () => {
  assert.equal(e.ageFromBirthday('2020-11-11', NOW), 6)
  assert.equal(e.ageFromBirthday('2020-11-12', NOW), 5)
  assert.equal(e.ageFromBirthday('2020-02-30', NOW), null)
  assert.equal(e.ageFromBirthday('2027-01-01', NOW), null)
  assert.equal(e.ageFromBirthday('not a date', NOW), null)
})

test('a complete application is cleaned and the email is normalised', () => {
  const r = parse(valid())
  assert.equal(r.application.parent_email, 'sara@example.test')
  assert.equal(r.application.children.length, 1)
  assert.equal(r.application.acknowledgements.signed_name, 'Sara Hossain')
  assert.equal(r.application.payment_split, false)
})

test('required fields, consent and signature are enforced', () => {
  assert.match(parse(valid({ parent_name: ' ' })).error, /name/)
  assert.match(parse(valid({ parent_email: 'nope' })).error, /email/)
  assert.match(parse(valid({ parent_phone: '' })).error, /phone/)
  assert.match(parse(valid({ payment_method: 'cash' })).error, /payment/)
  assert.match(parse(valid({ children: [] })).error, /at least one child/)
  assert.match(parse(valid({ ack_waiver: false })).error, /waiver/)
  assert.match(parse(valid({ ack_terms: undefined })).error, /terms/)
  assert.match(parse(valid({ ack_program_details: false })).error, /program/)
  assert.match(parse(valid({ signed_name: '' })).error, /sign/)
})

test('children are limited, need a real birthday and only keep offered consents', () => {
  const seven = Array.from({ length: 7 }, () => child())
  assert.match(parse(valid({ children: seven })).error, /up to 6/)
  assert.match(parse(valid({ children: [child({ date_of_birth: '2030-01-01' })] })).error, /Child 1.*birthday/)
  assert.match(parse(valid({ children: [child(), child({ date_of_birth: '1990-01-01' })] })).error, /Child 2.*over 18/)
  assert.match(parse(valid({ children: [child({ first_name: '' })] })).error, /Child 1/)
  const r = parse(valid({ children: [child({ consented_activities: ['Photos', 'Skydiving'] })] }))
  assert.deepEqual(r.application.children[0].consented_activities, ['Photos'])
})

test('second parent and payment splitting go together', () => {
  assert.match(parse(valid({ payment_split: true })).error, /second parent/)
  const guardian = { name: 'Omar Hossain', email: 'Omar@Example.test', phone: '' }
  const r = parse(valid({ second_guardian: guardian, payment_split: true, payment_split_notes: '50/50' }))
  assert.equal(r.application.second_guardian.email, 'omar@example.test')
  assert.equal(r.application.second_guardian.phone, null)
  assert.equal(r.application.payment_split_notes, '50/50')
  assert.match(parse(valid({ second_guardian: { name: 'Omar' } })).error, /valid email/)
  assert.match(parse(valid({ second_guardian: { name: 'Sara', email: 'sara@example.test' } })).error, /different email/)
  assert.equal(parse(valid({ second_guardian: { name: '', email: '', phone: '' } })).application.second_guardian, null)
  // Notes are dropped when payments are not split.
  assert.equal(parse(valid({ payment_split_notes: 'ignored' })).application.payment_split_notes, null)
})

test('form content falls back to defaults for blank school text', () => {
  const c = e.formContent({ intro: ' ', program_details: null, activities: [' ', ''], waiver_text: '' })
  assert.equal(c.programDetails, e.DEFAULT_PROGRAM_DETAILS)
  assert.deepEqual(c.activities, e.DEFAULT_ACTIVITIES)
  assert.equal(c.waiver, e.DEFAULT_WAIVER)
  assert.equal(e.formContent({ program_details: ' Bring lunch ' }).programDetails, 'Bring lunch')
})

test('existing-family notes mention the family and duplicate pending applications', () => {
  assert.deepEqual(e.describeExistingFamily(null, 0), [])
  const notes = e.describeExistingFamily({ name: 'Jones', childCount: 2 }, 1)
  assert.match(notes[0], /Jones, 2 children/)
  assert.match(notes[1], /1 other pending application uses/)
})

test('settings edits change only the fields sent and reject bad input', () => {
  assert.deepEqual(e.settingsFromBody({ is_open: true }).settings, { is_open: true })
  assert.match(e.settingsFromBody({ is_open: 'yes' }).error, /open/)
  const r = e.settingsFromBody({ intro: ' Welcome ', waiver_text: '  ', activities: [' Trips ', 'Trips', ''] })
  assert.deepEqual(r.settings, { intro: 'Welcome', waiver_text: null, activities: ['Trips'] })
  assert.match(e.settingsFromBody({ sibling_discount_note: 'x'.repeat(501) }).error, /too long/)
  assert.match(e.settingsFromBody({ intro: 5 }).error, /text/)
  assert.match(e.settingsFromBody({ activities: 'Trips' }).error, /list/)
  assert.match(e.settingsFromBody({ activities: Array.from({ length: 13 }, (_, i) => `a${i}`) }).error, /up to 12/)
})
