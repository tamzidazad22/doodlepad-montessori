import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const ap = loadTypescript(fileURLToPath(new URL('../src/lib/authorized-pickups.ts', import.meta.url)))

const makePickup = (overrides = {}) => ({
  id: overrides.id || 'pk_1',
  school_id: overrides.school_id || 'school_1',
  family_id: overrides.family_id || 'fam_1',
  student_ids: overrides.student_ids || ['child_maya'],
  name: overrides.name || 'Grandma Alice',
  relationship: overrides.relationship || 'grandparent',
  phone: overrides.phone || '555-0192',
  photo_url: overrides.photo_url ?? null,
  notes: overrides.notes || '',
  is_emergency_contact: overrides.is_emergency_contact ?? false,
  ...overrides,
})

test('PICKUP_RELATIONSHIPS exposes all required labels', () => {
  assert.equal(ap.PICKUP_RELATIONSHIPS.grandparent, 'Grandparent')
  assert.equal(ap.PICKUP_RELATIONSHIPS.babysitter_nanny, 'Babysitter / Nanny')
  assert.equal(ap.PICKUP_RELATIONSHIPS.aunt_uncle, 'Aunt / Uncle')
  assert.equal(ap.PICKUP_RELATIONSHIPS.carpool_parent, 'Carpool Parent')
  assert.equal(ap.PICKUP_RELATIONSHIPS.family_friend, 'Family Friend')
  assert.equal(ap.PICKUP_RELATIONSHIPS.sibling_adult, 'Sibling (Adult)')
  assert.equal(ap.PICKUP_RELATIONSHIPS.other, 'Other')
})

test('pickupRelationshipLabel falls back to Other for unknown values', () => {
  assert.equal(ap.pickupRelationshipLabel('grandparent'), 'Grandparent')
  assert.equal(ap.pickupRelationshipLabel('spaceship'), 'Other')
})

test('exportAuthorizedPickupsCsv writes a header and one row per pickup', () => {
  const csv = ap.exportAuthorizedPickupsCsv([
    makePickup({ name: 'Grandma Alice', relationship: 'grandparent', phone: '555-0192' }),
  ])
  const lines = csv.split('\n')
  assert.equal(lines[0], 'Name,Relationship,Phone,Linked Students,Emergency Contact,Notes')
  assert.equal(lines[1], 'Grandma Alice,Grandparent,555-0192,child_maya,No,')
})

test('exportAuthorizedPickupsCsv flags emergency contacts', () => {
  const csv = ap.exportAuthorizedPickupsCsv([
    makePickup({ name: 'Uncle Ben', relationship: 'aunt_uncle', is_emergency_contact: true }),
  ])
  const row = csv.split('\n')[1]
  assert.ok(row.includes('Aunt / Uncle'))
  assert.ok(row.endsWith(',Yes,'))
})

test('exportAuthorizedPickupsCsv quotes fields with commas, quotes and newlines', () => {
  const csv = ap.exportAuthorizedPickupsCsv([
    makePickup({
      name: 'Smith, Jr.',
      notes: 'Say "hi"\nthen call',
    }),
  ])
  const row = csv.split('\n').slice(1).join('\n')
  assert.ok(row.includes('"Smith, Jr."'), 'name with comma is quoted')
  assert.ok(row.includes('"Say ""hi""\nthen call"'), 'notes with quote + newline are escaped')
})

test('exportAuthorizedPickupsCsv resolves student ids to names via the map', () => {
  const map = new Map([
    ['child_maya', 'Maya Rivera'],
    ['child_leo', 'Leo Rivera'],
  ])
  const csv = ap.exportAuthorizedPickupsCsv(
    [makePickup({ student_ids: ['child_maya', 'child_leo'] })],
    map,
  )
  const row = csv.split('\n')[1]
  assert.ok(row.includes('Maya Rivera; Leo Rivera'))
})

test('exportAuthorizedPickupsCsv returns just the header for an empty list', () => {
  const csv = ap.exportAuthorizedPickupsCsv([])
  assert.equal(csv, 'Name,Relationship,Phone,Linked Students,Emergency Contact,Notes')
})

test('validatePickupPayload accepts a valid pickup', () => {
  const result = ap.validatePickupPayload({
    name: 'Grandma Alice',
    relationship: 'grandparent',
    phone: '555-0192',
    notes: 'Only on Fridays',
    is_emergency_contact: true,
    student_ids: ['child_maya'],
  })
  assert.equal(result.valid, true)
  assert.equal(result.value.name, 'Grandma Alice')
  assert.equal(result.value.relationship, 'grandparent')
  assert.equal(result.value.is_emergency_contact, true)
  assert.deepEqual(result.value.student_ids, ['child_maya'])
})

test('validatePickupPayload rejects a missing name', () => {
  const result = ap.validatePickupPayload({ relationship: 'grandparent' })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('name')))
})

test('validatePickupPayload coerces an unknown relationship to other', () => {
  const result = ap.validatePickupPayload({ name: 'Neighbor Pat', relationship: 'wizard' })
  assert.equal(result.valid, true)
  assert.equal(result.value.relationship, 'other')
})

test('validatePickupPayload defaults emergency contact to false', () => {
  const result = ap.validatePickupPayload({ name: 'Neighbor Pat' })
  assert.equal(result.valid, true)
  assert.equal(result.value.is_emergency_contact, false)
})

test('in-memory pickup store saves, filters by family, and deletes', () => {
  ap.__clearInMemoryPickups()
  ap.saveInMemoryPickup(makePickup({ id: 'p1', family_id: 'fam_1' }))
  ap.saveInMemoryPickup(makePickup({ id: 'p2', family_id: 'fam_2' }))

  assert.equal(ap.getInMemoryPickups().length, 2)
  assert.equal(ap.getInMemoryPickups({ familyId: 'fam_1' }).length, 1)
  assert.equal(ap.getInMemoryPickups({ familyIds: ['fam_2'] })[0].id, 'p2')

  // Update in place keeps the count stable.
  ap.saveInMemoryPickup(makePickup({ id: 'p1', family_id: 'fam_1', name: 'Renamed' }))
  assert.equal(ap.getInMemoryPickups({ familyId: 'fam_1' })[0].name, 'Renamed')

  assert.equal(ap.deleteInMemoryPickup('p1'), true)
  assert.equal(ap.deleteInMemoryPickup('nope'), false)
  assert.equal(ap.getInMemoryPickups().length, 1)
  ap.__clearInMemoryPickups()
})
