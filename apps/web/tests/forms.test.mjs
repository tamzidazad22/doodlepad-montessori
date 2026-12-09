import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const formsLib = loadTypescript(file('src/lib/forms.ts'))
const templatesLib = loadTypescript(file('src/lib/form-templates.ts'))

const { getFormFields, getStructuredFormFields, parseFormField, attachResponders, isInquiryForm, buildPublicFormLink } = formsLib
const { STARTER_FORM_TEMPLATES, getStarterTemplateById } = templatesLib

test('structured field types include text, textarea, signature, checkbox, date, and file', () => {
  const fields = [
    { id: 'f_name', label: 'Student Legal Name', type: 'text', required: true },
    { id: 'f_notes', label: 'Medical Notes & Dietary Needs', type: 'textarea', required: false },
    { id: 'f_sig', label: 'Parent Signature', type: 'signature', required: true },
    { id: 'f_consent', label: 'Walking Field Trip Consent', type: 'checkbox', required: true },
    { id: 'f_dob', label: 'Date of Birth', type: 'date', required: true },
    { id: 'f_file', label: 'Immunization Record Upload', type: 'file', required: false },
  ]

  const form = { fields }
  const structured = getStructuredFormFields(form)

  assert.equal(structured.length, 6)
  assert.equal(structured[0].type, 'text')
  assert.equal(structured[1].type, 'textarea')
  assert.equal(structured[1].required, false)
  assert.equal(structured[2].type, 'signature')
  assert.equal(structured[3].type, 'checkbox')
  assert.equal(structured[4].type, 'date')
  assert.equal(structured[5].type, 'file')

  const labels = getFormFields(form)
  assert.deepEqual(labels, [
    'Student Legal Name',
    'Medical Notes & Dietary Needs',
    'Parent Signature',
    'Walking Field Trip Consent',
    'Date of Birth',
    'Immunization Record Upload',
  ])
})

test('quick presets inference matches standard microschool fields', () => {
  const presets = [
    'Student full name',
    'Emergency contact name & phone',
    'Parent / guardian signature & date',
    'Student date of birth',
    'Known allergies, medical notes and dietary restrictions',
    'Authorized pickup persons',
    'Upload immunization form or doctor certificate',
  ]

  const parsed = presets.map((p, idx) => parseFormField(p, idx))

  assert.equal(parsed[0].type, 'text')
  assert.equal(parsed[1].type, 'text')
  assert.equal(parsed[2].type, 'signature')
  assert.equal(parsed[3].type, 'date')
  assert.equal(parsed[4].type, 'textarea')
  assert.equal(parsed[5].type, 'text')
  assert.equal(parsed[6].type, 'file')
})

test('attachResponders accurately matches families and identifies pending submissions', () => {
  const forms = [
    {
      id: 'form_1',
      school_id: 'sch_1',
      title: 'Emergency Medical Release',
      description: null,
      fields: ['Student Name', 'Emergency Contact'],
      audience: 'parents',
      status: 'published',
      created_by: 'op_1',
      created_at: new Date().toISOString(),
      updated_at: null,
      form_responses: [
        {
          id: 'resp_1',
          form_id: 'form_1',
          school_id: 'sch_1',
          student_id: null,
          parent_email: 'maria@example.com',
          answers: { 'Student Name': 'Leo Silva' },
          submitted_at: new Date().toISOString(),
        },
      ],
    },
  ]

  const families = [
    { name: 'Silva Family', email: 'maria@example.com' },
    { name: 'Chen Family', email: 'chen@example.com' },
  ]

  const attached = attachResponders(forms, families)
  assert.equal(attached[0].form_responses[0].responder_name, 'Silva Family')
  assert.deepEqual(attached[0].pending_families, ['Chen Family'])
})

test('buildPublicFormLink builds the no-account enrolment URL with the eoi mode query', () => {
  assert.equal(
    buildPublicFormLink('https://school.doodlepad.app', 'tok_abc123'),
    'https://school.doodlepad.app/enrol/tok_abc123?mode=eoi',
  )
  assert.equal(
    buildPublicFormLink('http://localhost:3000', 'tok_xyz'),
    'http://localhost:3000/enrol/tok_xyz?mode=eoi',
  )
})

test('isInquiryForm distinguishes inquiry/EOI forms from standard paperwork forms', () => {
  assert.equal(isInquiryForm({ title: 'Expression of Interest', description: null }), true)
  assert.equal(isInquiryForm({ title: 'Prospective family inquiry', description: null }), true)
  assert.equal(
    isInquiryForm({ title: 'New family form', description: 'Join our waitlist' }),
    true,
  )
  assert.equal(isInquiryForm({ title: 'Emergency Medical Release', description: null }), false)
  assert.equal(
    isInquiryForm({ title: 'Field Trip Consent', description: 'Walking trip permission' }),
    false,
  )
})

test('attachResponders leaves pending families empty for inquiry forms', () => {
  const form = {
    id: 'form_1',
    school_id: 'sch_1',
    title: 'Expression of Interest / Inquiry',
    description: null,
    fields: ['Family Name'],
    audience: 'parents',
    status: 'published',
    created_by: 'op_1',
    created_at: new Date().toISOString(),
    updated_at: null,
  }
  const families = [{ name: 'Chen Family', email: 'chen@example.com' }]

  const [attached] = attachResponders([form], families)
  assert.deepEqual(attached.pending_families, [])
})

test('STARTER_FORM_TEMPLATES field labels are present and cover expected medical-emergency fields', () => {
  const medicalTemplate = STARTER_FORM_TEMPLATES.find((t) => t.id === 'medical-emergency')
  assert.ok(medicalTemplate, 'medical-emergency template should exist')

  const fields = medicalTemplate.fields
  assert.ok(fields.some((f) => /allerg/i.test(f)), 'should have allergy field')
  assert.ok(fields.some((f) => /epipen/i.test(f)), 'should have epipen field')
  assert.ok(fields.some((f) => /pediatrician/i.test(f)), 'should have pediatrician field')
  assert.ok(fields.some((f) => /emergency.*contact.*1/i.test(f)), 'should have emergency contact 1 field')
  assert.ok(fields.some((f) => /emergency.*contact.*2/i.test(f)), 'should have emergency contact 2 field')
  assert.ok(fields.some((f) => /consent.*emergency.*medical|emergency.*treatment/i.test(f)), 'should have consent field')
})

test('field-trip-waiver template has mobility/considerations field matching resolveFieldFromRecord', () => {
  const waiver = STARTER_FORM_TEMPLATES.find((t) => t.id === 'field-trip-waiver')
  assert.ok(waiver, 'field-trip-waiver template should exist')
  const considerationsField = waiver.fields.find((f) => /consideration/i.test(f))
  assert.ok(considerationsField, 'should have considerations field')
})
