import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const formTemplates = loadTypescript(file('src/lib/form-templates.ts'))
const postAdmission = loadTypescript(file('src/lib/post-admission.ts'), {
  '@/lib/form-templates': formTemplates,
})

const {
  planPostAdmissionOnboarding,
  validatePostAdmissionParams,
  executePostAdmissionOnboarding,
} = postAdmission

function createMockSupabase(initialTables = {}) {
  const tables = {
    forms: initialTables.forms ? [...initialTables.forms] : [],
    announcements: initialTables.announcements ? [...initialTables.announcements] : [],
  }

  return {
    tables,
    from(table) {
      let filtered = tables[table] ? [...tables[table]] : []
      let selectCols = '*'

      const builder = {
        select(cols = '*') {
          selectCols = cols
          return builder
        },
        eq(col, val) {
          filtered = filtered.filter((row) => row[col] === val)
          return builder
        },
        insert(rows) {
          const toInsert = Array.isArray(rows) ? rows : [rows]
          const inserted = toInsert.map((r, i) => ({ id: `${table}-${tables[table].length + i + 1}`, ...r }))
          tables[table].push(...inserted)
          return {
            select() {
              return Promise.resolve({ data: inserted, error: null })
            },
            then(resolve) {
              return resolve({ data: inserted, error: null })
            },
          }
        },
        then(resolve) {
          return resolve({ data: filtered, error: null })
        },
      }

      return builder
    },
  }
}

test('validatePostAdmissionParams flags missing required fields', () => {
  assert.equal(
    validatePostAdmissionParams({}),
    'School ID is required for post-admission onboarding.',
  )
  assert.equal(
    validatePostAdmissionParams({ schoolId: 'sch-1' }),
    'Applicant name is required for post-admission onboarding.',
  )
  assert.equal(
    validatePostAdmissionParams({ schoolId: 'sch-1', applicantName: 'Maya Lin' }),
    null,
  )
})

test('planPostAdmissionOnboarding identifies all 5 starter forms when school has none', () => {
  const plan = planPostAdmissionOnboarding(
    {
      schoolId: 'sch-sage',
      applicantName: 'Leo Stanford',
      familyName: 'Stanford',
      gradeLabel: 'Primary Casa',
    },
    [],
  )

  assert.equal(plan.missingForms.length, 5)
  assert.deepEqual(
    plan.missingForms.map((f) => f.id),
    [
      'medical-emergency',
      'field-trip-waiver',
      'media-release',
      'state-voucher-consent',
      'missing-information',
    ],
  )
  assert.ok(plan.welcomeAnnouncement.title.includes('Leo Stanford'))
  assert.ok(plan.welcomeAnnouncement.body.includes('welcome Leo Stanford'))
  assert.ok(!plan.welcomeAnnouncement.body.includes('/parents'))
})

test('planPostAdmissionOnboarding excludes starter forms that already exist', () => {
  const existing = [
    { title: 'Medical, Allergy & Emergency Contact Form' },
    { title: 'Photo, Portfolio & Media Release Consent' },
  ]

  const plan = planPostAdmissionOnboarding(
    {
      schoolId: 'sch-sage',
      applicantName: 'Aria Vekaria',
    },
    existing,
  )

  assert.equal(plan.missingForms.length, 3)
  const missingIds = plan.missingForms.map((f) => f.id)
  assert.ok(missingIds.includes('field-trip-waiver'))
  assert.ok(missingIds.includes('state-voucher-consent'))
  assert.ok(missingIds.includes('missing-information'))
  assert.ok(!missingIds.includes('medical-emergency'))
  assert.ok(!missingIds.includes('media-release'))
})

test('executePostAdmissionOnboarding inserts missing forms and announcement in mock Supabase', async () => {
  const mock = createMockSupabase()

  const summary = await executePostAdmissionOnboarding(mock, {
    schoolId: 'sch-everroot',
    applicantName: 'Soren Stone',
    familyName: 'Stone',
    parentEmail: 'katelynn@everroot.com',
    gradeLabel: 'Elementary Studio',
  })

  assert.equal(summary.formsProvisioned, 5)
  assert.equal(summary.totalStarterForms, 5)
  assert.equal(summary.welcomePosted, true)
  assert.equal(mock.tables.forms.length, 5)
  assert.equal(mock.tables.announcements.length, 1)

  const welcome = mock.tables.announcements[0]
  assert.ok(welcome.title.includes('Soren Stone'))
  assert.equal(welcome.audience, 'parents')
  assert.equal(welcome.is_pinned, true)
})

test('executePostAdmissionOnboarding is strictly idempotent on repeated executions', async () => {
  const mock = createMockSupabase()

  // First run: provisions 5 forms and 1 welcome announcement
  const summary1 = await executePostAdmissionOnboarding(mock, {
    schoolId: 'sch-everroot',
    applicantName: 'Soren Stone',
    familyName: 'Stone',
    parentEmail: 'katelynn@everroot.com',
  })

  assert.equal(summary1.formsProvisioned, 5)
  assert.equal(mock.tables.forms.length, 5)
  assert.equal(mock.tables.announcements.length, 1)

  // Second run: no new forms or duplicate announcements should be added
  const summary2 = await executePostAdmissionOnboarding(mock, {
    schoolId: 'sch-everroot',
    applicantName: 'Soren Stone',
    familyName: 'Stone',
    parentEmail: 'katelynn@everroot.com',
  })

  assert.equal(summary2.formsProvisioned, 0)
  assert.equal(summary2.welcomePosted, true)
  assert.equal(mock.tables.forms.length, 5, 'Forms table length must not increase')
  assert.equal(mock.tables.announcements.length, 1, 'Announcements table length must not increase')
  assert.ok(summary2.stepsCompleted.some((s) => s.includes('already present')))
})
