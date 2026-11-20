/**
 * Central Student Record + State Licensing Report Generator
 *
 * Tests:
 *   (1) Central record aggregation — buildCentralRecord shape, legalName, formFields merge
 *   (2) Form auto-fill mapping — resolveFieldFromRecord / autoFillFields label matching
 *   (3) MA EEC template generation — buildMaEecPacket fields, age-group ratios, alert flag
 *   (4) MA DESE template generation — buildMaDesePacket fields, regulation refs
 *   (5) selectAgency — age-based agency selection
 *   (6) mergeAutoFill (forms.ts helper) — existing answers take precedence
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))

// ── Load libraries ────────────────────────────────────────────────────────────

const es = loadTypescript(file('src/lib/emergency-sheet.ts'))

const csr = loadTypescript(file('src/lib/central-student-record.ts'), {
  '@/lib/emergency-sheet': es,
})

const lr = loadTypescript(file('src/lib/licensing-report.ts'), {
  '@/lib/central-student-record': csr,
  '@/lib/emergency-sheet': es,
})

const forms = loadTypescript(file('src/lib/forms.ts'))

// ── Shared fixtures ───────────────────────────────────────────────────────────

const SCHOOL_TODAY = '2026-11-19'

const makeSource = (overrides = {}) => ({
  id: 'stu_test',
  firstName: 'Lena',
  lastName: 'Park',
  preferredName: 'Leni',
  birthDate: '2022-03-15',  // age 4 on 2026-11-19 → MA EEC
  grade: 'Pre-K',
  classroom: 'Sunflower room',
  photoUrl: null,
  guardians: [
    { name: 'Ji-ho Park', relationship: 'Mother', phone: '555-1001', email: 'jiho@test.test', address: '8 Oak Ave' },
    { name: 'Min Park', relationship: 'Father', phone: '555-1002', email: 'min@test.test', address: '8 Oak Ave' },
  ],
  emergencyContacts: [{ name: 'Grandpa Lou', relationship: 'Grandparent', phone: '555-9000' }],
  pickupPeople: [{ name: 'Aunt Sara', relationship: 'Aunt', phone: '555-9001' }],
  allergies: 'Tree nuts',
  dietaryRestrictions: 'Vegan',
  dailyMedications: null,
  medicalConditions: null,
  carriesEpipen: false,
  epipenLocation: null,
  pediatricianName: 'Dr. Chen',
  pediatricianPhone: '555-7777',
  hospitalPreference: 'Metro Children\'s',
  consentSignedBy: 'Ji-ho Park',
  consentSignedAt: '2026-08-01T10:00:00.000Z',
  emergencyCareOk: true,
  ...overrides,
})

const makeOlderSource = (overrides = {}) =>
  makeSource({ birthDate: '2016-05-10', grade: '4th grade', ...overrides })  // age 10 → MA DESE

// ============================================================================
// (1) Central Record aggregation
// ============================================================================

test('central record: buildCentralRecord includes all EmergencySheetData fields', () => {
  const rec = csr.buildCentralRecord(makeSource(), SCHOOL_TODAY)

  assert.equal(rec.id, 'stu_test')
  assert.equal(rec.legalName, 'Lena Park')
  assert.equal(rec.preferredName, 'Leni')
  assert.equal(rec.birthDate, '2022-03-15')
  assert.equal(rec.age, 4)
  assert.equal(rec.grade, 'Pre-K')
  assert.equal(rec.classroom, 'Sunflower room')

  // Guardians
  assert.equal(rec.primaryGuardian.name, 'Ji-ho Park')
  assert.equal(rec.primaryGuardian.phone, '555-1001')
  assert.equal(rec.secondaryGuardian.name, 'Min Park')
  assert.equal(rec.guardians.length, 2)

  // Emergency contacts
  assert.equal(rec.emergencyContacts.length, 1)
  assert.equal(rec.emergencyContacts[0].name, 'Grandpa Lou')

  // Medical
  assert.equal(rec.medical.allergies, 'Tree nuts')
  assert.equal(rec.medical.dietaryRestrictions, 'Vegan')
  assert.equal(rec.medical.pediatricianName, 'Dr. Chen')
  assert.equal(rec.medical.hospitalPreference, 'Metro Children\'s')

  // Consent
  assert.equal(rec.consent.emergencyCareAuthorized, true)
  assert.equal(rec.consent.signedBy, 'Ji-ho Park')
})

test('central record: legalName matches fullName', () => {
  const rec = csr.buildCentralRecord(makeSource(), SCHOOL_TODAY)
  assert.equal(rec.legalName, rec.fullName)
})

test('central record: schoolId and formFields are attached', () => {
  const rec = csr.buildCentralRecord(
    makeSource(),
    SCHOOL_TODAY,
    'school_abc',
    { enrollment_date: '2026-09-01', developmental_notes: 'Curious learner' },
  )
  assert.equal(rec.schoolId, 'school_abc')
  assert.equal(rec.formFields.enrollment_date, '2026-09-01')
  assert.equal(rec.formFields.developmental_notes, 'Curious learner')
})

test('central record: defaults to empty formFields and null schoolId when not provided', () => {
  const rec = csr.buildCentralRecord(makeSource(), SCHOOL_TODAY)
  assert.equal(rec.schoolId, null)
  assert.deepEqual(rec.formFields, {})
})

test('central record: is defensive about minimal source', () => {
  const rec = csr.buildCentralRecord({ id: 'bare' }, SCHOOL_TODAY)
  assert.equal(rec.legalName, 'Learner')
  assert.equal(rec.age, null)
  assert.equal(rec.primaryGuardian, null)
  assert.deepEqual(rec.guardians, [])
  assert.deepEqual(rec.formFields, {})
})

// ============================================================================
// (2) Form auto-fill mapping
// ============================================================================

const baseRecord = csr.buildCentralRecord(makeSource(), SCHOOL_TODAY)

test('auto-fill: resolveFieldFromRecord maps legal name labels', () => {
  assert.equal(csr.resolveFieldFromRecord('Legal Name', baseRecord), 'Lena Park')
  assert.equal(csr.resolveFieldFromRecord("Child's Name", baseRecord), 'Lena Park')
  assert.equal(csr.resolveFieldFromRecord('Full Name', baseRecord), 'Lena Park')
  assert.equal(csr.resolveFieldFromRecord('Student Name', baseRecord), 'Lena Park')
})

test('auto-fill: resolveFieldFromRecord maps preferred name', () => {
  assert.equal(csr.resolveFieldFromRecord('Preferred Name', baseRecord), 'Leni')
  assert.equal(csr.resolveFieldFromRecord('Goes by', baseRecord), 'Leni')
})

test('auto-fill: resolveFieldFromRecord maps date of birth', () => {
  assert.equal(csr.resolveFieldFromRecord('Date of Birth', baseRecord), '2022-03-15')
  assert.equal(csr.resolveFieldFromRecord('DOB', baseRecord), '2022-03-15')
  assert.equal(csr.resolveFieldFromRecord('Birthday', baseRecord), '2022-03-15')
})

test('auto-fill: resolveFieldFromRecord maps medical fields', () => {
  assert.equal(csr.resolveFieldFromRecord('Allergies', baseRecord), 'Tree nuts')
  assert.equal(csr.resolveFieldFromRecord('Dietary Restrictions', baseRecord), 'Vegan')
  assert.equal(csr.resolveFieldFromRecord('Pediatrician', baseRecord), 'Dr. Chen')
  assert.equal(csr.resolveFieldFromRecord('Hospital Preference', baseRecord), "Metro Children's")
})

test('auto-fill: resolveFieldFromRecord maps guardian fields', () => {
  assert.equal(csr.resolveFieldFromRecord('Primary Guardian Name', baseRecord), 'Ji-ho Park')
  assert.equal(csr.resolveFieldFromRecord('Guardian Phone', baseRecord), '555-1001')
  assert.equal(csr.resolveFieldFromRecord('Guardian Email', baseRecord), 'jiho@test.test')
})

test('auto-fill: resolveFieldFromRecord maps emergency contact fields', () => {
  assert.equal(csr.resolveFieldFromRecord('Emergency Contact', baseRecord), 'Grandpa Lou')
  assert.equal(csr.resolveFieldFromRecord('Emergency Phone', baseRecord), '555-9000')
})

test('auto-fill: resolveFieldFromRecord returns null for unrecognized labels', () => {
  assert.equal(csr.resolveFieldFromRecord('Favourite colour', baseRecord), null)
  assert.equal(csr.resolveFieldFromRecord('', baseRecord), null)
})

test('auto-fill: resolveFieldFromRecord falls back to formFields for passthrough keys', () => {
  const rec = csr.buildCentralRecord(makeSource(), SCHOOL_TODAY, null, { 'previous school': 'Sunrise Academy' })
  assert.equal(csr.resolveFieldFromRecord('previous school', rec), 'Sunrise Academy')
})

test('auto-fill: autoFillFields builds map omitting empty values', () => {
  const labels = ['Legal Name', 'Preferred Name', 'Date of Birth', 'Allergies', 'Daily Medications']
  const filled = csr.autoFillFields(labels, baseRecord)
  assert.equal(filled['Legal Name'], 'Lena Park')
  assert.equal(filled['Preferred Name'], 'Leni')
  assert.equal(filled['Date of Birth'], '2022-03-15')
  assert.equal(filled['Allergies'], 'Tree nuts')
  // dailyMedications is null — should not appear in map
  assert.ok(!Object.hasOwn(filled, 'Daily Medications'))
})

test('auto-fill: resolveFieldFromRecord maps EpiPen field (no epipen)', () => {
  assert.equal(csr.resolveFieldFromRecord('EpiPen / rescue medication carried? If yes, where is it kept?', baseRecord), 'No')
})

test('auto-fill: resolveFieldFromRecord maps EpiPen field (with epipen and location)', () => {
  const rec = csr.buildCentralRecord(
    makeSource({ carriesEpipen: true, epipenLocation: 'Red backpack' }),
    SCHOOL_TODAY,
  )
  assert.equal(csr.resolveFieldFromRecord('EpiPen / rescue medication carried? If yes, where is it kept?', rec), 'Yes — Red backpack')
})

test('auto-fill: resolveFieldFromRecord maps combined pediatrician name & phone', () => {
  assert.equal(
    csr.resolveFieldFromRecord('Pediatrician name & phone number', baseRecord),
    'Dr. Chen — 555-7777',
  )
})

test('auto-fill: resolveFieldFromRecord maps emergency contact 1 with relationship and phone', () => {
  const val = csr.resolveFieldFromRecord('Emergency contact 1 — name, relationship & phone', baseRecord)
  assert.equal(val, 'Grandpa Lou (Grandparent) — 555-9000')
})

test('auto-fill: resolveFieldFromRecord maps emergency contact & phone reachable during trips', () => {
  const val = csr.resolveFieldFromRecord('Emergency contact & phone reachable during trips', baseRecord)
  assert.equal(val, 'Grandpa Lou (Grandparent) — 555-9000')
})

test('auto-fill: resolveFieldFromRecord maps emergency contact 2 when it exists', () => {
  const rec = csr.buildCentralRecord(
    makeSource({
      emergencyContacts: [
        { name: 'Grandpa Lou', relationship: 'Grandparent', phone: '555-9000' },
        { name: 'Aunt Sara', relationship: 'Aunt', phone: '555-9001' },
      ],
    }),
    SCHOOL_TODAY,
  )
  const val = csr.resolveFieldFromRecord('Emergency contact 2 — name, relationship & phone', rec)
  assert.equal(val, 'Aunt Sara (Aunt) — 555-9001')
})

test('auto-fill: resolveFieldFromRecord maps emergency contact 2 returns null when missing', () => {
  assert.equal(csr.resolveFieldFromRecord('Emergency contact 2 — name, relationship & phone', baseRecord), null)
})

test('auto-fill: resolveFieldFromRecord maps emergency medical treatment consent (I consent)', () => {
  assert.equal(
    csr.resolveFieldFromRecord('I consent to emergency medical treatment if a parent cannot be reached (type "I consent")', baseRecord),
    'I consent',
  )
})

test('auto-fill: resolveFieldFromRecord maps signature field', () => {
  const val = csr.resolveFieldFromRecord('Parent / guardian signature & date', baseRecord)
  // Should contain the signer's name
  assert.ok(val && val.includes('Ji-ho Park'), `Expected signature to include Ji-ho Park, got: ${val}`)
})

test('auto-fill: resolveFieldFromRecord maps subsidy reference from formFields', () => {
  const rec = csr.buildCentralRecord(makeSource(), SCHOOL_TODAY, null, { subsidy_reference: 'MA-2026-XYZ' })
  assert.equal(csr.resolveFieldFromRecord('Case or authorization reference number', rec), 'MA-2026-XYZ')
})

test('auto-fill: autoFillFields pre-fills all STARTER_FORM_TEMPLATES medical-emergency fields', () => {
  const rec = csr.buildCentralRecord(
    makeSource({ carriesEpipen: true, epipenLocation: 'Red backpack' }),
    SCHOOL_TODAY,
  )
  const labels = [
    'Student full name',
    'Student date of birth',
    'Known allergies (food, environmental, medication)',
    'EpiPen / rescue medication carried? If yes, where is it kept?',
    'Daily medications & dosage administered during school hours',
    'Pediatrician name & phone number',
    'Preferred hospital / urgent care',
    'Emergency contact 1 — name, relationship & phone',
    'Emergency contact 2 — name, relationship & phone',
    'I consent to emergency medical treatment if a parent cannot be reached (type "I consent")',
    'Parent / guardian signature & date',
  ]
  const filled = csr.autoFillFields(labels, rec)
  assert.equal(filled['Student full name'], 'Lena Park')
  assert.equal(filled['Student date of birth'], '2022-03-15')
  assert.equal(filled['Known allergies (food, environmental, medication)'], 'Tree nuts')
  assert.equal(filled['EpiPen / rescue medication carried? If yes, where is it kept?'], 'Yes — Red backpack')
  assert.equal(filled['Pediatrician name & phone number'], 'Dr. Chen — 555-7777')
  assert.equal(filled['Emergency contact 1 — name, relationship & phone'], 'Grandpa Lou (Grandparent) — 555-9000')
  assert.equal(filled['I consent to emergency medical treatment if a parent cannot be reached (type "I consent")'], 'I consent')
})

// ============================================================================
// (3) MA EEC template generation
// ============================================================================

const eecRec = csr.buildCentralRecord(makeSource(), SCHOOL_TODAY, 'school_eec', {
  enrollment_date: '2026-09-02',
})
const eecPacket = lr.buildMaEecPacket(eecRec, '2026-11-19T08:00:00.000Z')

test('MA EEC: packet agency is MA_EEC', () => {
  assert.equal(eecPacket.agency, 'MA_EEC')
})

test('MA EEC: student fields are populated', () => {
  assert.equal(eecPacket.student.legalName, 'Lena Park')
  assert.equal(eecPacket.student.preferredName, 'Leni')
  assert.equal(eecPacket.student.birthDate, '2022-03-15')
  assert.equal(eecPacket.student.age, 4)
  assert.equal(eecPacket.student.grade, 'Pre-K')
})

test('MA EEC: staff-child ratio is correct for preschool age (4-5)', () => {
  assert.equal(eecPacket.staffChildRatio.ageGroupLabel, 'Preschool (4-5)')
  assert.equal(eecPacket.staffChildRatio.requiredRatio, '1:10')
  assert.match(eecPacket.staffChildRatio.regulationRef, /606 CMR/)
})

test('MA EEC: age group ratios by age', () => {
  const infant = csr.buildCentralRecord(makeSource({ birthDate: '2026-01-01' }), SCHOOL_TODAY)
  const infPkt = lr.buildMaEecPacket(infant)
  assert.equal(infPkt.staffChildRatio.requiredRatio, '1:3')

  const toddler2 = csr.buildCentralRecord(makeSource({ birthDate: '2024-01-01' }), SCHOOL_TODAY)
  const t2Pkt = lr.buildMaEecPacket(toddler2)
  assert.equal(t2Pkt.staffChildRatio.requiredRatio, '1:4')

  const toddler3 = csr.buildCentralRecord(makeSource({ birthDate: '2023-06-01' }), SCHOOL_TODAY)
  const t3Pkt = lr.buildMaEecPacket(toddler3)
  assert.equal(t3Pkt.staffChildRatio.requiredRatio, '1:7')
})

test('MA EEC: emergency medical consent is populated', () => {
  assert.equal(eecPacket.emergencyMedicalConsent.authorized, true)
  assert.equal(eecPacket.emergencyMedicalConsent.signedBy, 'Ji-ho Park')
  assert.equal(eecPacket.emergencyMedicalConsent.pediatricianName, 'Dr. Chen')
  assert.equal(eecPacket.emergencyMedicalConsent.pediatricianPhone, '555-7777')
  assert.equal(eecPacket.emergencyMedicalConsent.hospitalPreference, "Metro Children's")
})

test('MA EEC: allergy medical alert is flagged when allergies exist', () => {
  assert.equal(eecPacket.allergyMedicalAlert.hasAlert, true)
  assert.equal(eecPacket.allergyMedicalAlert.allergies, 'Tree nuts')
  assert.equal(eecPacket.allergyMedicalAlert.dietaryRestrictions, 'Vegan')
  assert.equal(eecPacket.allergyMedicalAlert.carriesEpipen, false)
})

test('MA EEC: allergy alert is false when no medical data', () => {
  const cleanRec = csr.buildCentralRecord(
    makeSource({ allergies: null, dietaryRestrictions: null, dailyMedications: null, medicalConditions: null, carriesEpipen: false }),
    SCHOOL_TODAY,
  )
  const pkt = lr.buildMaEecPacket(cleanRec)
  assert.equal(pkt.allergyMedicalAlert.hasAlert, false)
})

test('MA EEC: authorized pickup list includes guardians and pickup people', () => {
  // 2 guardians + 1 pickup person = 3 total
  assert.equal(eecPacket.authorizedPickupList.length, 3)
  const names = eecPacket.authorizedPickupList.map((p) => p.name)
  assert.ok(names.includes('Ji-ho Park'))
  assert.ok(names.includes('Min Park'))
  assert.ok(names.includes('Aunt Sara'))
})

test('MA EEC: developmental record uses formFields for enrollment date', () => {
  assert.equal(eecPacket.developmentalRecord.enrollmentDate, '2026-09-02')
  assert.equal(eecPacket.developmentalRecord.primaryGuardianName, 'Ji-ho Park')
  assert.equal(eecPacket.developmentalRecord.primaryGuardianPhone, '555-1001')
  assert.equal(eecPacket.developmentalRecord.primaryGuardianEmail, 'jiho@test.test')
  assert.equal(eecPacket.developmentalRecord.secondaryGuardianName, 'Min Park')
})

// ============================================================================
// (4) MA DESE template generation
// ============================================================================

const deseRec = csr.buildCentralRecord(makeOlderSource(), SCHOOL_TODAY, 'school_dese', {
  enrollment_date: '2026-09-02',
  academic_notes: 'On grade level in all subjects',
})
const desePacket = lr.buildMaDesePacket(deseRec, '2026-11-19T08:00:00.000Z')

test('MA DESE: packet agency is MA_DESE', () => {
  assert.equal(desePacket.agency, 'MA_DESE')
})

test('MA DESE: student fields are populated', () => {
  assert.equal(desePacket.student.legalName, 'Lena Park')
  assert.equal(desePacket.student.grade, '4th grade')
  assert.equal(desePacket.student.age, 10)
})

test('MA DESE: attendance enrollment section has regulation ref 603 CMR 10.00', () => {
  assert.equal(desePacket.attendanceEnrollment.regulationRef, '603 CMR 10.00')
  assert.equal(desePacket.attendanceEnrollment.grade, '4th grade')
  assert.equal(desePacket.attendanceEnrollment.enrollmentDate, '2026-09-02')
  assert.equal(desePacket.attendanceEnrollment.primaryGuardianName, 'Ji-ho Park')
})

test('MA DESE: academic progress baseline has regulation ref 603 CMR 23.00', () => {
  assert.equal(desePacket.academicProgressBaseline.regulationRef, '603 CMR 23.00')
  assert.equal(desePacket.academicProgressBaseline.notes, 'On grade level in all subjects')
})

test('MA DESE: immunization health verification section has regulation ref 603 CMR 49.00', () => {
  assert.equal(desePacket.immunizationHealthVerification.regulationRef, '603 CMR 49.00')
  assert.equal(desePacket.immunizationHealthVerification.allergies, 'Tree nuts')
  assert.equal(desePacket.immunizationHealthVerification.consentAuthorized, true)
  assert.equal(desePacket.immunizationHealthVerification.consentSignedBy, 'Ji-ho Park')
})

test('MA DESE: hasAlert is true when allergies present', () => {
  assert.equal(desePacket.immunizationHealthVerification.hasAlert, true)
})

test('MA DESE: hasAlert is false when no health data', () => {
  const clearRec = csr.buildCentralRecord(
    makeOlderSource({ allergies: null, medicalConditions: null, dailyMedications: null }),
    SCHOOL_TODAY,
  )
  const pkt = lr.buildMaDesePacket(clearRec)
  assert.equal(pkt.immunizationHealthVerification.hasAlert, false)
})

// ============================================================================
// (5) selectAgency — age-based selection
// ============================================================================

test('selectAgency: children under 6 get MA_EEC', () => {
  assert.equal(lr.selectAgency('2022-03-15', SCHOOL_TODAY), 'MA_EEC')  // age 4
  assert.equal(lr.selectAgency('2021-11-19', SCHOOL_TODAY), 'MA_EEC')  // age 5 (birthday today)
})

test('selectAgency: children 6+ get MA_DESE', () => {
  assert.equal(lr.selectAgency('2016-05-10', SCHOOL_TODAY), 'MA_DESE')  // age 10
  assert.equal(lr.selectAgency('2020-11-18', SCHOOL_TODAY), 'MA_DESE')  // age 6 (birthday yesterday)
})

test('selectAgency: accepts numeric age directly', () => {
  assert.equal(lr.selectAgency(0, SCHOOL_TODAY), 'MA_EEC')
  assert.equal(lr.selectAgency(5, SCHOOL_TODAY), 'MA_EEC')
  assert.equal(lr.selectAgency(6, SCHOOL_TODAY), 'MA_DESE')
  assert.equal(lr.selectAgency(12, SCHOOL_TODAY), 'MA_DESE')
})

test('selectAgency: defaults to MA_EEC when age is unknown', () => {
  assert.equal(lr.selectAgency(null, SCHOOL_TODAY), 'MA_EEC')
  assert.equal(lr.selectAgency('invalid', SCHOOL_TODAY), 'MA_EEC')
})

test('selectAgency: buildLicensingPacket returns EEC for under-6', () => {
  const rec = csr.buildCentralRecord(makeSource(), SCHOOL_TODAY)
  const pkt = lr.buildLicensingPacket(rec, SCHOOL_TODAY)
  assert.equal(pkt.agency, 'MA_EEC')
})

test('selectAgency: buildLicensingPacket returns DESE for 6+', () => {
  const rec = csr.buildCentralRecord(makeOlderSource(), SCHOOL_TODAY)
  const pkt = lr.buildLicensingPacket(rec, SCHOOL_TODAY)
  assert.equal(pkt.agency, 'MA_DESE')
})

// ============================================================================
// (6) mergeAutoFill (forms.ts helper)
// ============================================================================

test('forms mergeAutoFill: existing answers take precedence over prefilled', () => {
  const prefilled = { 'Legal Name': 'Lena Park', Allergies: 'Tree nuts' }
  const existing = { 'Legal Name': 'Lena P. Park' }
  const result = forms.mergeAutoFill(existing, prefilled)
  assert.equal(result['Legal Name'], 'Lena P. Park')
  assert.equal(result['Allergies'], 'Tree nuts')
})

test('forms mergeAutoFill: returns all prefilled fields when existing is empty', () => {
  const prefilled = { 'Legal Name': 'Lena Park', Allergies: 'Tree nuts' }
  const result = forms.mergeAutoFill({}, prefilled)
  assert.equal(result['Legal Name'], 'Lena Park')
  assert.equal(result['Allergies'], 'Tree nuts')
})

test('forms mergeAutoFill: returns empty object when both inputs are empty', () => {
  assert.deepEqual(forms.mergeAutoFill({}, {}), {})
})
