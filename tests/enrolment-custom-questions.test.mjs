import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const eq = loadTypescript(path('src/lib/enrolment-custom-questions.ts'))
const formTemplates = loadTypescript(path('src/lib/form-templates.ts'))
const postAdmission = loadTypescript(path('src/lib/post-admission.ts'), {
  '@/lib/form-templates': formTemplates,
})

test('STARTER_INTAKE_QUESTIONS provides standard intake presets', () => {
  const presets = eq.STARTER_INTAKE_QUESTIONS
  assert.ok(Array.isArray(presets))
  assert.equal(presets.length, 5)

  const ids = presets.map((q) => q.id)
  assert.ok(ids.includes('dietary-restrictions'))
  assert.ok(ids.includes('previous-schooling'))
  assert.ok(ids.includes('potty-training-status'))
  assert.ok(ids.includes('referral-source'))
  assert.ok(ids.includes('emergency-hospital-preference'))

  const potty = presets.find((q) => q.id === 'potty-training-status')
  assert.equal(potty.type, 'select')
  assert.ok(potty.options.length >= 2)
  assert.equal(potty.required, true)
})

test('validateEnrolmentQuestions validates types, sanitizes IDs, and parses options', () => {
  const rawQuestions = [
    {
      id: 'valid-text',
      label: 'Special Accommodations',
      description: 'Any accommodations needed',
      type: 'textarea',
      required: true,
    },
    {
      label: 'Preferred Session',
      type: 'select',
      options: ['Morning Pod', 'Afternoon Pod', 'Full Day'],
      required: false,
    },
    {
      label: 'Options as Newline String',
      type: 'select',
      options: 'Red\nBlue\nGreen',
      required: true,
    },
    {
      label: 'Invalid Type Falls Back to Text',
      type: 'radio-unsupported',
      required: false,
    },
    {
      // Missing label should be omitted
      id: 'no-label',
      type: 'text',
    },
  ]

  const cleaned = eq.validateEnrolmentQuestions(rawQuestions)
  assert.equal(cleaned.length, 4)

  assert.equal(cleaned[0].id, 'valid-text')
  assert.equal(cleaned[0].type, 'textarea')
  assert.equal(cleaned[0].required, true)

  assert.ok(cleaned[1].id.startsWith('preferred-session'))
  assert.equal(cleaned[1].type, 'select')
  assert.deepEqual(cleaned[1].options, ['Morning Pod', 'Afternoon Pod', 'Full Day'])
  assert.equal(cleaned[1].required, false)

  assert.deepEqual(cleaned[2].options, ['Red', 'Blue', 'Green'])

  assert.equal(cleaned[3].type, 'text')

  // Non-array input returns empty array
  assert.deepEqual(eq.validateEnrolmentQuestions(null), [])
  assert.deepEqual(eq.validateEnrolmentQuestions('not-an-array'), [])
})

test('validateCustomAnswers enforces required questions and validates select options', () => {
  const questions = [
    {
      id: 'q-required-text',
      label: 'Parent Goals',
      type: 'text',
      required: true,
    },
    {
      id: 'q-optional-text',
      label: 'Additional Notes',
      type: 'textarea',
      required: false,
    },
    {
      id: 'q-potty',
      label: 'Potty Trained',
      type: 'select',
      options: ['Yes', 'No', 'In Progress'],
      required: true,
    },
    {
      id: 'q-agree',
      label: 'Field Trip Consent Agreement',
      type: 'checkbox',
      required: true,
    },
  ]

  // Test missing all required
  const emptyRes = eq.validateCustomAnswers(questions, {})
  assert.equal(emptyRes.valid, false)
  assert.ok(emptyRes.errors['q-required-text'])
  assert.ok(emptyRes.errors['q-potty'])
  assert.ok(emptyRes.errors['q-agree'])
  assert.equal(emptyRes.errors['q-optional-text'], undefined)

  // Test invalid select option
  const invalidSelectRes = eq.validateCustomAnswers(questions, {
    'q-required-text': 'Our learning goals',
    'q-potty': 'Not an option in list',
    'q-agree': true,
  })
  assert.equal(invalidSelectRes.valid, false)
  assert.ok(invalidSelectRes.errors['q-potty'])

  // Test fully valid submission
  const validRes = eq.validateCustomAnswers(questions, {
    'q-required-text': 'Autonomous, self-directed learning',
    'q-potty': 'Yes',
    'q-agree': true,
  })
  assert.equal(validRes.valid, true)
  assert.deepEqual(validRes.errors, {})
})

test('formatCustomAnswersSummary formats text, select, array, and checkbox types', () => {
  const questions = [
    { id: 'q-text', label: 'Doctor Clinic', type: 'text', required: false },
    { id: 'q-check-yes', label: 'Emergency Care Consent', type: 'checkbox', required: true },
    { id: 'q-check-no', label: 'Opt In Newsletter', type: 'checkbox', required: false },
    { id: 'q-select', label: 'Schedule Tier', type: 'select', options: ['Full-Time', 'Part-Time'], required: true },
    { id: 'q-empty', label: 'Referral Details', type: 'textarea', required: false },
  ]

  const answers = {
    'q-text': 'Boston Children’s Hospital',
    'q-check-yes': true,
    'q-check-no': false,
    'q-select': 'Full-Time',
    'q-empty': '   ',
  }

  const summary = eq.formatCustomAnswersSummary(questions, answers)
  assert.equal(summary.length, 5)

  assert.deepEqual(summary[0], { label: 'Doctor Clinic', answer: 'Boston Children’s Hospital' })
  assert.deepEqual(summary[1], { label: 'Emergency Care Consent', answer: 'Yes' })
  assert.deepEqual(summary[2], { label: 'Opt In Newsletter', answer: 'No' })
  assert.deepEqual(summary[3], { label: 'Schedule Tier', answer: 'Full-Time' })
  assert.deepEqual(summary[4], { label: 'Referral Details', answer: 'Not answered' })
})

test('in-memory settings store handles persistence, defaults, and isolation', () => {
  eq.resetInMemoryEnrolmentStore()

  const schoolId = 'school-alpha-123'
  const defaults = eq.getInMemoryEnrolmentSettings(schoolId)

  assert.equal(defaults.school_id, schoolId)
  assert.deepEqual(defaults.custom_questions, [])
  assert.equal(defaults.auto_assign_packet_on_approval, true)
  assert.ok(defaults.auto_packet_templates.includes('medical-emergency'))
  assert.ok(defaults.auto_packet_templates.includes('field-trip-waiver'))
  assert.ok(defaults.auto_packet_templates.includes('media-release'))

  // Save customized settings
  const updated = eq.saveInMemoryEnrolmentSettings(schoolId, {
    custom_questions: [
      { id: 'q1', label: 'Dietary Needs', type: 'text', required: true },
    ],
    auto_packet_templates: ['medical-emergency', 'state-voucher-consent'],
    auto_assign_packet_on_approval: false,
  })

  assert.equal(updated.school_id, schoolId)
  assert.equal(updated.custom_questions.length, 1)
  assert.equal(updated.auto_assign_packet_on_approval, false)
  assert.deepEqual(updated.auto_packet_templates, ['medical-emergency', 'state-voucher-consent'])

  // Read back
  const readBack = eq.getInMemoryEnrolmentSettings(schoolId)
  assert.equal(readBack.custom_questions.length, 1)
  assert.equal(readBack.custom_questions[0].label, 'Dietary Needs')
  assert.equal(readBack.auto_assign_packet_on_approval, false)

  // Another school still gets default
  const otherSchool = eq.getInMemoryEnrolmentSettings('school-beta-456')
  assert.equal(otherSchool.custom_questions.length, 0)
  assert.equal(otherSchool.auto_assign_packet_on_approval, true)

  // In-memory custom answers store
  const appId = 'app-789'
  assert.deepEqual(eq.getInMemoryCustomAnswers(appId), {})

  const savedAnswers = eq.saveInMemoryCustomAnswers(appId, { q1: 'Gluten-free' })
  assert.deepEqual(savedAnswers, { q1: 'Gluten-free' })
  assert.deepEqual(eq.getInMemoryCustomAnswers(appId), { q1: 'Gluten-free' })
})

test('post-admission plan filters starter form templates based on auto_packet_templates configuration', () => {
  const allTemplatesPlan = postAdmission.planPostAdmissionOnboarding({
    applicantName: 'Leo Vance',
    parentEmail: 'vance@example.com',
  })
  assert.equal(allTemplatesPlan.missingForms.length, 4)

  const customTemplatesPlan = postAdmission.planPostAdmissionOnboarding({
    applicantName: 'Leo Vance',
    parentEmail: 'vance@example.com',
    templateIds: ['medical-emergency', 'media-release'],
  })
  assert.equal(customTemplatesPlan.missingForms.length, 2)
  assert.deepEqual(
    customTemplatesPlan.missingForms.map((f) => f.id),
    ['medical-emergency', 'media-release'],
  )
})

test('UI code in EnrolmentClient and EnrolmentForm contains question builder and custom answers display', () => {
  const clientContent = [
    fs.readFileSync(path('src/app/(dashboard)/enrolment/EnrolmentClient.tsx'), 'utf8'),
    fs.readFileSync(path('src/app/(dashboard)/enrolment/FormQuestions.tsx'), 'utf8'),
  ].join('\n')
  const formContent = fs.readFileSync(path('src/app/enrol/[token]/EnrolmentForm.tsx'), 'utf8')

  // UI verification: Question builder
  assert.ok(clientContent.includes('Custom Intake Questions'), 'Has Custom Intake Questions section')
  assert.ok(clientContent.includes('Quick Preset Library'), 'Has Quick Preset Library')
  assert.ok(clientContent.includes('addPresetQuestion'), 'Has preset question handler')
  assert.ok(clientContent.includes('Auto-Packet Onboarding'), 'Has Auto-Packet Onboarding section')
  assert.ok(clientContent.includes('Intake Answers'), 'Has Intake Answers badge section on ApplicationCard')
  assert.ok(clientContent.includes('Auto-packet active'), 'Has auto-packet indicator on pending application')

  // Rule verification: NO pill filters (must use select for question type)
  assert.ok(clientContent.includes('<select'), 'Uses standard select element')
  assert.ok(clientContent.includes('id="new-q-type"'), 'Question type selector uses standard select')

  // Form verification: Dynamic custom questions
  assert.ok(formContent.includes('customQuestions'), 'EnrolmentForm accepts customQuestions prop')
  assert.ok(formContent.includes('custom_answers'), 'EnrolmentForm submits custom_answers')
})
