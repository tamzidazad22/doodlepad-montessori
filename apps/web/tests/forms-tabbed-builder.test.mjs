import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const formsLib = loadTypescript(file('src/lib/forms.ts'))

const { getFormFields, getStructuredFormFields, parseFormField } = formsLib

test('parseFormField parses legacy strings with sensible type inference', () => {
  const textField = parseFormField('Student legal name', 0)
  assert.equal(textField.label, 'Student legal name')
  assert.equal(textField.type, 'text')
  assert.equal(textField.required, true)

  const dateField = parseFormField('Student date of birth', 1)
  assert.equal(dateField.type, 'date')

  const textareaField = parseFormField('Known allergies and medical considerations', 2)
  assert.equal(textareaField.type, 'textarea')

  const consentField = parseFormField('I consent to emergency medical care', 3)
  assert.equal(consentField.type, 'checkbox')

  const signatureField = parseFormField('Parent / guardian signature & date', 4)
  assert.equal(signatureField.type, 'signature')

  const fileField = parseFormField('Upload immunization records or medical form', 5)
  assert.equal(fileField.type, 'file')
  assert.equal(fileField.required, true)
})

test('parseFormField preserves structured field definitions', () => {
  const structured = parseFormField({
    id: 'f_custom_1',
    label: 'Primary Pickup Method',
    type: 'select',
    required: false,
    options: ['Parent Carpool', 'School Bus', 'Walking Escort'],
  })

  assert.equal(structured.id, 'f_custom_1')
  assert.equal(structured.label, 'Primary Pickup Method')
  assert.equal(structured.type, 'select')
  assert.equal(structured.required, false)
  assert.deepEqual(structured.options, ['Parent Carpool', 'School Bus', 'Walking Escort'])
})

test('getStructuredFormFields converts mixed legacy and modern forms', () => {
  const form = {
    fields: [
      'Student full name',
      {
        id: 'f_waiver',
        label: 'Field Trip Waiver Consent',
        type: 'checkbox',
        required: true,
      },
    ],
  }

  const structured = getStructuredFormFields(form)
  assert.equal(structured.length, 2)
  assert.equal(structured[0].label, 'Student full name')
  assert.equal(structured[0].type, 'text')
  assert.equal(structured[1].label, 'Field Trip Waiver Consent')
  assert.equal(structured[1].type, 'checkbox')

  // Backwards compatibility with getFormFields (returns string labels)
  const stringLabels = getFormFields(form)
  assert.deepEqual(stringLabels, ['Student full name', 'Field Trip Waiver Consent'])
})
