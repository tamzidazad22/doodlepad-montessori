import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const loadLibrary = (name, dependencies) =>
  loadTypescript(fileURLToPath(new URL(`../src/lib/${name}.ts`, import.meta.url)), dependencies)
const builder = loadLibrary('enrolment-form-builder')
const custom = loadLibrary('enrolment-custom-questions')
const { parseApplication } = loadLibrary('enrolment', {
  '@/lib/families': { EMAIL_PATTERN: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
  '@/lib/enrolment-form-builder': builder,
})

test('field and section exclusions preserve required overrides and individually locked fields', () => {
  const settings = builder.normalizeFormBuilder({
    core_fields: {
      parent_email: { enabled: false, required: false },
      parent_phone: { enabled: false },
      doctor_name: { required: true },
      child_allergies: { enabled: false, required: true },
    },
    excluded_sections: ['health', 'contacts', 'contacts', 'activities', 'guardian', 'unknown'],
  })
  assert.deepEqual(settings.excluded_sections, ['health', 'contacts', 'activities'])
  const fields = builder.resolveCoreFields(settings)
  assert.equal(fields.parent_name.enabled, true)
  assert.equal(fields.parent_email.enabled, true)
  assert.equal(fields.parent_email.required, true)
  assert.equal(fields.parent_phone.enabled, false)
  assert.equal(fields.emergency_contacts.enabled, false)
  assert.equal(fields.child_consented_activities.enabled, false)
  assert.equal(fields.doctor_name.enabled, false)

  const restored = builder.resolveCoreFields(builder.mergeFormBuilder(settings, { excluded_sections: [] }))
  assert.equal(restored.doctor_name.enabled, true)
  assert.equal(restored.doctor_name.required, true)
  assert.equal(restored.child_allergies.enabled, false)
  assert.equal(restored.child_allergies.required, true)
  assert.equal(builder.resolveCoreFields({
    core_fields: { parent_phone: { enabled: true } },
  }).parent_phone.enabled, true)
})

test('custom questions keep their core or custom section across storage and validate only when visible', () => {
  const settings = builder.normalizeFormBuilder({
    excluded_sections: ['health'],
    custom_sections: [
      { id: ' Family-Goals ', title: ' Family goals ', description: ' Tell us about your goals. ' },
      { id: 'scheduling', title: 'Scheduling', enabled: false },
      { id: 'guardian', title: 'Conflicts with a core section' },
      { id: 'family-goals', title: 'Duplicate' },
    ],
    question_sets: [{ id: 'legacy', title: 'Legacy question set' }],
  })
  assert.deepEqual(settings.custom_sections, [
    { id: 'family-goals', title: 'Family goals', description: 'Tell us about your goals.' },
    { id: 'scheduling', title: 'Scheduling', enabled: false },
  ])
  const assignments = {
    referral: { section_id: 'guardian' },
    health: { section_id: 'health' },
    goals: { section_id: ' Family-Goals ' },
    schedule: { section_id: 'scheduling' },
    legacy: { set_id: 'legacy' },
    original: {},
  }
  const rawQuestions = Object.entries(assignments).map(([id, assignment]) => ({
    id, label: id, required: true, ...assignment,
  }))
  const stored = builder.unpackStoredQuestions(builder.packStoredQuestions(rawQuestions, settings))
  assert.deepEqual(stored.formBuilder, settings)
  const questions = custom.validateEnrolmentQuestions(stored.questions)
  assert.equal(questions.find(({ id }) => id === 'goals').section_id, 'family-goals')
  assert.equal(questions.find(({ id }) => id === 'legacy').set_id, 'legacy')
  const visible = builder.getVisibleCustomQuestions(questions, stored.formBuilder)
  assert.deepEqual(visible.map(({ id }) => id), ['referral', 'goals', 'legacy', 'original'])
  assert.equal(custom.validateCustomAnswers(visible, {
    referral: 'A friend', goals: 'Independence', legacy: 'Morning', original: 'Nearby',
  }).valid, true)
  assert.deepEqual(Object.keys(custom.validateCustomAnswers(visible).errors),
    ['referral', 'goals', 'legacy', 'original'])
  const restored = builder.mergeFormBuilder(stored.formBuilder, {
    custom_sections: stored.formBuilder.custom_sections.map((section) =>
      section.id === 'scheduling' ? { ...section, enabled: true } : section),
  })
  assert.deepEqual(builder.getVisibleCustomQuestions(questions, restored).map(({ id }) => id),
    ['referral', 'goals', 'schedule', 'legacy', 'original'])
  const unknownAssignment = { section_id: 'removed-section', set_id: 'legacy' }
  assert.deepEqual(builder.getVisibleCustomQuestions([unknownAssignment], restored), [unknownAssignment])
  assert.equal(builder.groupQuestionsBySet([unknownAssignment], restored.question_sets)[0].id, 'legacy')
  assert.deepEqual(builder.unpackStoredQuestions(rawQuestions).formBuilder.excluded_sections, [])
  assert.deepEqual(builder.unpackStoredQuestions(rawQuestions).formBuilder.custom_sections, [])
})

test('submission ignores excluded values and checks visible required questions', () => {
  const fields = builder.resolveCoreFields({
    excluded_sections: ['health', 'contacts', 'activities'],
    core_fields: {
      parent_phone: { enabled: false },
      home_address: { required: true, enabled: false },
      doctor_name: { required: true },
      child_start_date: { enabled: false },
    },
  })
  const input = {
    parent_name: 'Sara Hossain',
    parent_email: 'sara@example.test',
    home_address: 'Hidden address',
    emergency_contacts: [{ name: 'Incomplete contact' }],
    payment_method: 'debit',
    ack_program_details: true,
    ack_waiver: true,
    ack_terms: true,
    ack_handbook: true,
    signed_name: 'Sara Hossain',
    children: [{
      first_name: 'Maya',
      last_name: 'Hossain',
      date_of_birth: '2020-03-04',
      start_date: 'Invalid date',
      emergency_care_ok: 'Invalid selection',
      consented_activities: ['Field trips'],
    }],
  }
  const { application, error } = parseApplication(input, ['Field trips'], new Date('2026-11-11T12:00:00Z'), {
    coreFields: fields,
  })
  assert.equal(error, undefined)
  assert.equal(application.parent_phone, null)
  assert.equal(application.home_address, null)
  assert.deepEqual(application.details.emergency_contacts, [])
  assert.equal(application.children[0].start_date, null)
  assert.deepEqual(application.children[0].consented_activities, [])
  assert.equal(builder.checkRequiredCoreFields(application, fields), null)
  assert.match(builder.checkRequiredCoreFields(application, {
    ...fields,
    home_address: { ...fields.home_address, enabled: true },
  }), /Home address/)
})
