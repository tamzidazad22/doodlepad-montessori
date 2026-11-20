import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const templates = loadTypescript(file('src/lib/form-templates.ts'))

const {
  STARTER_FORM_TEMPLATES,
  getStarterTemplateById,
  computeMissingFormsSummary,
  buildPostAdmissionOnboardingPlan,
} = templates

test('STARTER_FORM_TEMPLATES covers the microschool essentials with fields', () => {
  const ids = STARTER_FORM_TEMPLATES.map((t) => t.id)
  assert.deepEqual(ids, [
    'medical-emergency',
    'field-trip-waiver',
    'media-release',
    'state-voucher-consent',
    'missing-information',
  ])
  for (const template of STARTER_FORM_TEMPLATES) {
    assert.ok(template.title.length > 0, `${template.id} has a title`)
    assert.ok(template.fields.length >= 5, `${template.id} has enough fields`)
  }
  const voucher = getStarterTemplateById('state-voucher-consent')
  assert.ok(voucher.fields.some((f) => /MA EEC|Step Up/.test(f)), 'voucher form references programs')
  const missingInformation = getStarterTemplateById('missing-information')
  assert.equal(missingInformation.category, 'health')
  assert.ok(missingInformation.fields.some((f) => /home address/i.test(f)))
})

test('getStarterTemplateById returns the template or undefined', () => {
  assert.equal(getStarterTemplateById('media-release').category, 'consent')
  assert.equal(getStarterTemplateById('does-not-exist'), undefined)
})

test('computeMissingFormsSummary tallies missing forms across the roster', () => {
  const students = [
    { id: 's1', name: 'Aria Vekaria' },
    { id: 's2', name: 'Maya Lin' },
  ]
  const required = ['medical-emergency', 'field-trip-waiver', 'media-release', 'state-voucher-consent']
  const submissions = [
    { studentId: 's1', templateKey: 'medical-emergency' },
    { studentId: 's1', templateKey: 'field-trip-waiver' },
    // Maya has nothing submitted.
  ]

  const summary = computeMissingFormsSummary(students, submissions, required)

  assert.equal(summary.totalStudents, 2)
  assert.equal(summary.totalRequired, 8)
  assert.equal(summary.totalSubmitted, 2)
  assert.equal(summary.totalMissing, 6)
  assert.equal(summary.completionPercent, 25)
  assert.equal(summary.outstandingStudents.length, 2)
  assert.equal(summary.missingByTemplate['media-release'], 2)
  assert.equal(summary.missingByTemplate['medical-emergency'], 1)
})

test('computeMissingFormsSummary reports 100% when nothing is required', () => {
  const summary = computeMissingFormsSummary([{ id: 's1' }], [], [])
  assert.equal(summary.completionPercent, 100)
  assert.equal(summary.totalMissing, 0)
  assert.equal(summary.byStudent[0].studentName, 'Unnamed student')
})

test('buildPostAdmissionOnboardingPlan returns the three onboarding steps', () => {
  const plan = buildPostAdmissionOnboardingPlan({
    applicantName: 'Aria Vekaria',
    parentEmail: 'Raj@ABCmontessori.com',
    gradeLabel: 'Grade 1',
    startDate: '2026-11-01',
  })

  assert.equal(plan.parentEmail, 'raj@abcmontessori.com')
  assert.match(plan.headline, /Aria Vekaria/)
  assert.deepEqual(
    plan.items.map((i) => i.target),
    ['forms', 'families', 'billing'],
  )
  assert.match(plan.items[0].title, /5 starter/i)
  // First-of-month start → plain monthly invoice, not prorated.
  assert.match(plan.items[2].title, /monthly tuition invoice/i)
  assert.ok(!/prorated/i.test(plan.items[2].title))
})

test('buildPostAdmissionOnboardingPlan prorates a mid-month start date', () => {
  const plan = buildPostAdmissionOnboardingPlan({
    applicantName: 'Maya Lin',
    parentEmail: 'parent@example.com',
    startDate: '2026-11-17',
  })
  assert.match(plan.items[2].title, /prorated/i)
  assert.match(plan.items[2].description, /November 17, 2026/)
  assert.equal(plan.gradeLabel, 'Multi-age studio')
})
