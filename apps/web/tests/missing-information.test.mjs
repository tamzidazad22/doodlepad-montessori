import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const missingInformation = loadTypescript(file('src/lib/missing-information.ts'))

const {
  detectMissingStudentFamilyFields,
  buildMissingInfoFormFields,
  mapMissingInfoAnswersToUpdates,
} = missingInformation

test('detectMissingStudentFamilyFields reports every audited field for empty records', () => {
  const missing = detectMissingStudentFamilyFields({}, {}, {})

  assert.deepEqual(
    missing.map((field) => field.key),
    [
      'date_of_birth',
      'grade_level',
      'allergies',
      'dietary_restrictions',
      'medications',
      'medical_conditions',
      'pediatrician_name',
      'pediatrician_phone',
      'preferred_hospital',
      'emergency_contact_1',
      'emergency_contact_2',
      'parent_name',
      'parent_phone',
      'parent_email',
      'home_address',
      'second_guardian',
      'emergency_care_consent',
    ],
  )
  assert.ok(missing.every((field) => field.required === true))
  assert.ok(missing.every((field) => field.label && field.type && field.category))
  assert.ok(missing.every((field) => field.targetTable && field.targetColumn))
})

test('detectMissingStudentFamilyFields trims strings, treats None as an allergy answer, and uses record fallbacks', () => {
  const student = {
    date_of_birth: '2018-04-10',
    grade_level: 'Grade 2',
    allergies: 'None',
    dietary_restrictions: 'Vegetarian',
    medications: 'None',
    medical_conditions: 'None',
    preferred_hospital: 'General Hospital',
    parent_name: 'Student Parent',
    parent_phone: '555-0100',
    parent_email: 'parent@example.test',
  }
  const family = {
    home_address: '   ',
    second_guardian: { name: 'Sam Parent', phone: '555-0101' },
  }
  const app = {
    home_address: '12 Main Street',
    details: {
      pediatrician: { name: 'Dr. Chen', phone: '555-0199' },
      emergency_contacts: [
        { name: 'Aunt Lee', relationship: 'Aunt', phone: '555-0111' },
        { name: 'Uncle Mo', relationship: 'Uncle', phone: '555-0122' },
      ],
      emergency_care_consent: 'I consent',
    },
  }

  assert.deepEqual(detectMissingStudentFamilyFields(student, family, app), [])

  const blankAllergies = detectMissingStudentFamilyFields(
    { ...student, allergies: '   ' },
    family,
    app,
  )
  assert.ok(blankAllergies.some((field) => field.key === 'allergies'))
})

test('detectMissingStudentFamilyFields marks only the absent emergency-contact slot', () => {
  const missing = detectMissingStudentFamilyFields(
    { notes: 'Pediatrician: Dr. Singh, 555-0198' },
    null,
    {
      emergency_contacts: [
        { name: 'Taylor', relationship: 'Grandparent', phone: '555-0133' },
      ],
    },
  )

  assert.ok(!missing.some((field) => field.key === 'emergency_contact_1'))
  assert.ok(missing.some((field) => field.key === 'emergency_contact_2'))
  assert.ok(!missing.some((field) => field.key === 'pediatrician_name'))
  assert.ok(!missing.some((field) => field.key === 'pediatrician_phone'))
})

test('buildMissingInfoFormFields projects only fields accepted by the forms schema', () => {
  const missing = detectMissingStudentFamilyFields({}, {}, {}).slice(0, 2)

  assert.deepEqual(
    buildMissingInfoFormFields(missing),
    missing.map(({ label, type, required }) => ({ label, type, required })),
  )
})

test('mapMissingInfoAnswersToUpdates matches labels and keys case-insensitively and trims values', () => {
  const updates = mapMissingInfoAnswersToUpdates({
    'Date of Birth': ' 2018-04-10 ',
    GRADE_LEVEL: ' Grade 2 ',
    'Known ALLERGIES': ' None ',
    'Dietary Restrictions': ' Vegetarian ',
    Medications: ' None ',
    'Medical Conditions': ' Asthma ',
    'Preferred Hospital': ' General Hospital ',
    'Parent name': ' Alex Parent ',
    'Parent phone': ' 555-0100 ',
    'Parent email': ' Alex@Example.test ',
    Address: ' 12 Main Street ',
    'Secondary guardian': ' Sam Parent — 555-0101 ',
    'Pediatrician name & phone': ' Dr. Chen — 555-0199 ',
    emergency_contact_1: ' Aunt Lee — Aunt — 555-0111 ',
    'Emergency Contact 2': ' Uncle Mo — Uncle — 555-0122 ',
    'Emergency medical treatment consent': ' I consent ',
    'Unrelated answer': 'ignore me',
    'Empty known value': '   ',
  })

  assert.deepEqual(updates.studentUpdate, {
    date_of_birth: '2018-04-10',
    grade_level: 'Grade 2',
    allergies: 'None',
    parent_name: 'Alex Parent',
    parent_phone: '555-0100',
    parent_email: 'Alex@Example.test',
  })
  assert.deepEqual(updates.familyUpdate, {
    name: 'Alex Parent',
    phone: '555-0100',
    email: 'Alex@Example.test',
    home_address: '12 Main Street',
    second_guardian: 'Sam Parent — 555-0101',
  })
  assert.deepEqual(updates.detailsUpdate, {
    dietary_restrictions: 'Vegetarian',
    medications: 'None',
    medical_conditions: 'Asthma',
    preferred_hospital: 'General Hospital',
    pediatrician: 'Dr. Chen — 555-0199',
    emergency_contacts: [
      'Aunt Lee — Aunt — 555-0111',
      'Uncle Mo — Uncle — 555-0122',
    ],
    emergency_care_consent: 'I consent',
  })
})

test('mapMissingInfoAnswersToUpdates preserves clean non-string structured answers', () => {
  const contacts = [{ name: 'Aunt Lee', relationship: 'Aunt', phone: '555-0111' }]
  const guardian = { name: 'Sam Parent', phone: '555-0101' }
  const updates = mapMissingInfoAnswersToUpdates({
    emergency_contacts: contacts,
    second_guardian: guardian,
  })

  assert.deepEqual(updates.detailsUpdate.emergency_contacts, contacts)
  assert.deepEqual(updates.familyUpdate.second_guardian, guardian)
})
