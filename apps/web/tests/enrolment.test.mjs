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
  emergency_care_ok: true,
  ...over,
})
const contact = (over = {}) => ({ name: 'Rina Ali', relationship: 'Aunt', phone: '555 0101', ...over })
const valid = (over = {}) => ({
  parent_name: 'Sara Hossain',
  parent_email: ' Sara@Example.test ',
  parent_phone: '+1 555 010 2000',
  payment_method: 'debit',
  emergency_contacts: [contact()],
  children: [child()],
  ack_program_details: true,
  ack_waiver: true,
  ack_terms: true,
  ack_handbook: true,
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
  assert.ok(parse(valid({ payment_method: 'cash' })).application, 'cash should be accepted')
  assert.ok(parse(valid({ payment_method: 'cheque' })).application, 'cheque should be accepted')
  assert.ok(parse(valid({ payment_method: 'check' })).application, 'check alias should be accepted')
  assert.match(parse(valid({ payment_method: 'crypto' })).error, /payment/)
  assert.match(parse(valid({ payment_method: 'bitcoin' })).error, /payment/)
  assert.match(parse(valid({ children: [] })).error, /at least one child/)
  assert.match(parse(valid({ ack_waiver: false })).error, /waiver/)
  assert.match(parse(valid({ ack_terms: undefined })).error, /terms/)
  assert.match(parse(valid({ ack_program_details: false })).error, /program/)
  assert.match(parse(valid({ ack_handbook: false })).error, /handbook/)
  assert.match(parse(valid({ ack_handbook: undefined })).error, /handbook/)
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

test('an emergency contact is required and partial rows are rejected', () => {
  assert.match(parse(valid({ emergency_contacts: [] })).error, /emergency contact/)
  assert.match(parse(valid({ emergency_contacts: [contact({ name: '', relationship: '', phone: '' })] })).error, /emergency contact/)
  assert.match(parse(valid({ emergency_contacts: [contact({ phone: '' })] })).error, /name, relationship and phone/)
  const four = Array.from({ length: 4 }, () => contact())
  assert.match(parse(valid({ emergency_contacts: four })).error, /up to 3/)
  const r = parse(valid({ emergency_contacts: [contact(), contact({ name: '', relationship: '', phone: '' })] }))
  assert.equal(r.application.details.emergency_contacts.length, 1)
})

test('pick-up people are optional but must be complete', () => {
  assert.deepEqual(parse(valid()).application.details.pickup_people, [])
  assert.match(parse(valid({ pickup_people: [contact({ relationship: '' })] })).error, /collect/)
  const r = parse(valid({ pickup_people: [contact({ name: ' Omar ' })] }))
  assert.equal(r.application.details.pickup_people[0].name, 'Omar')
  assert.match(parse(valid({ pickup_people: Array.from({ length: 5 }, () => contact()) })).error, /up to 4/)
})

test('family details are trimmed and the subsidy reference needs a subsidy', () => {
  const r = parse(valid({ doctor_name: ' Dr Lee ', subsidy_reference: 'REF1', languages_at_home: 'Bangla' }))
  assert.equal(r.application.details.doctor_name, 'Dr Lee')
  assert.equal(r.application.details.subsidy, false)
  assert.equal(r.application.details.subsidy_reference, null)
  assert.equal(r.application.details.languages_at_home, 'Bangla')
  const s = parse(valid({ subsidy: true, subsidy_reference: ' REF1 ' }))
  assert.equal(s.application.details.subsidy_reference, 'REF1')
})

test('child health answers are kept and emergency care consent must be answered', () => {
  assert.match(parse(valid({ children: [child({ emergency_care_ok: undefined })] })).error, /Child 1.*emergency medical care/)
  const c = parse(valid({ children: [child({ carries_epipen: true, epipen_location: ' Bag ', dietary_needs: 'Halal' })] })).application.children[0]
  assert.equal(c.carries_epipen, true)
  assert.equal(c.epipen_location, 'Bag')
  assert.equal(c.dietary_needs, 'Halal')
  const d = parse(valid({ children: [child({ carries_epipen: false, epipen_location: 'Bag' })] })).application.children[0]
  assert.equal(d.epipen_location, null)
  assert.equal(d.emergency_care_ok, true)
  assert.match(parse(valid({ children: [child({ start_date: 'soon' })] })).error, /start date/)
  assert.equal(parse(valid({ children: [child({ start_date: '2027-01-11' })] })).application.children[0].start_date, '2027-01-11')
})

test('the second guardian keeps a relationship', () => {
  const g = { name: 'Omar', email: 'omar@example.test', phone: '', relationship: ' Father ' }
  assert.equal(parse(valid({ second_guardian: g })).application.second_guardian.relationship, 'Father')
})
