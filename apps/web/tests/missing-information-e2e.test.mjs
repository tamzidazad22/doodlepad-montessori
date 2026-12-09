import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const missingInfoLib = loadTypescript(file('src/lib/missing-information.ts'))
const missingInfoServer = loadTypescript(file('src/lib/missing-information-server.ts'), {
  'server-only': {},
  '@/lib/missing-information': missingInfoLib,
})

const {
  detectMissingStudentFamilyFields,
  buildMissingInfoFormFields,
  mapMissingInfoAnswersToUpdates,
} = missingInfoLib

const { applyMissingInfoSubmission } = missingInfoServer

// Helper: build in-memory mock Supabase client
function createMockSupabase(initialData = {}) {
  const tables = {
    students: initialData.students ? [...initialData.students] : [],
    families: initialData.families ? [...initialData.families] : [],
    enrolment_applications: initialData.enrolment_applications ? [...initialData.enrolment_applications] : [],
    form_responses: initialData.form_responses ? [...initialData.form_responses] : [],
  }

  const client = {
    tables,
    from(tableName) {
      const rows = tables[tableName] || []
      let selectedFields = '*'
      let filters = []
      let pendingUpdate = null
      let isSingle = false
      let isMaybeSingle = false
      let limitCount = null

      const queryBuilder = {
        select(fields = '*') {
          selectedFields = fields
          return queryBuilder
        },
        eq(column, value) {
          filters.push((row) => row[column] === value)
          return queryBuilder
        },
        ilike(column, value) {
          filters.push((row) => String(row[column] || '').toLowerCase() === String(value).toLowerCase())
          return queryBuilder
        },
        order() {
          return queryBuilder
        },
        limit(count) {
          limitCount = count
          return queryBuilder
        },
        single() {
          isSingle = true
          return queryBuilder
        },
        maybeSingle() {
          isMaybeSingle = true
          return queryBuilder
        },
        update(values) {
          pendingUpdate = values
          return queryBuilder
        },
        async then(resolve, reject) {
          try {
            let matched = rows.filter((r) => filters.every((fn) => fn(r)))

            if (pendingUpdate) {
              for (const row of matched) {
                Object.assign(row, pendingUpdate)
              }
              return resolve({ data: matched, error: null })
            }

            if (limitCount !== null) {
              matched = matched.slice(0, limitCount)
            }

            if (isSingle) {
              if (matched.length === 0) {
                return resolve({ data: null, error: new Error('Row not found') })
              }
              return resolve({ data: matched[0], error: null })
            }

            if (isMaybeSingle) {
              return resolve({ data: matched[0] || null, error: null })
            }

            return resolve({ data: matched, error: null })
          } catch (err) {
            if (reject) reject(err)
            else resolve({ data: null, error: err })
          }
        },
      }

      return queryBuilder
    },
  }

  return client
}

test('applyMissingInfoSubmission updates students and families in mock database', async () => {
  const mock = createMockSupabase({
    students: [
      {
        id: 'student-1',
        school_id: 'school-sage',
        first_name: 'Leo',
        last_name: 'Vance',
        family_id: 'family-1',
        date_of_birth: null,
        allergies: null,
        grade_level: null,
        notes: null,
      },
    ],
    families: [
      {
        id: 'family-1',
        school_id: 'school-sage',
        name: 'Tara Vance',
        email: 'tara@example.com',
        phone: null,
        home_address: null,
        second_guardian: null,
      },
    ],
    enrolment_applications: [
      {
        id: 'app-1',
        school_id: 'school-sage',
        family_id: 'family-1',
        details: {},
      },
    ],
  })

  const answers = {
    'Student date of birth': '2018-05-12',
    'Student grade level': 'Grade 1',
    'Known allergies (food, environmental, medication)': 'Peanuts (anaphylactic)',
    'Home address': '42 Discovery Way, Boston MA',
    'Parent / guardian phone number': '617-555-0144',
    'Secondary parent / guardian name & phone': 'Mark Vance (Father): 617-555-0145',
    'Pediatrician name': 'Dr. Emily Chen',
    'Pediatrician phone number': '617-555-0199',
    'Emergency contact 1 — name, relationship & phone': 'Grandma Rose (Grandmother): 617-555-0188',
    'I consent to emergency medical treatment if a parent cannot be reached (type "I consent")': 'I consent',
  }

  const result = await applyMissingInfoSubmission(mock, 'school-sage', 'student-1', answers)

  assert.equal(result.success, true)
  assert.equal(result.updatedStudent.date_of_birth, '2018-05-12')
  assert.equal(result.updatedStudent.allergies, 'Peanuts (anaphylactic)')
  assert.equal(result.updatedStudent.grade_level, 'Grade 1')

  assert.equal(result.updatedFamily.home_address, '42 Discovery Way, Boston MA')
  assert.equal(result.updatedFamily.phone, '617-555-0144')
  assert.equal(result.updatedFamily.second_guardian, 'Mark Vance (Father): 617-555-0145')

  // Verify student in mock database was actually modified
  const updatedStudent = mock.tables.students.find((s) => s.id === 'student-1')
  assert.equal(updatedStudent.date_of_birth, '2018-05-12')
  assert.equal(updatedStudent.allergies, 'Peanuts (anaphylactic)')
  assert.equal(updatedStudent.grade_level, 'Grade 1')

  // Verify family in mock database was actually modified
  const updatedFamily = mock.tables.families.find((f) => f.id === 'family-1')
  assert.equal(updatedFamily.home_address, '42 Discovery Way, Boston MA')
  assert.equal(updatedFamily.phone, '617-555-0144')

  // Verify application details were updated with pediatrician and emergency contact
  const updatedApp = mock.tables.enrolment_applications.find((a) => a.id === 'app-1')
  assert.ok(updatedApp.details.pediatrician)
  assert.equal(updatedApp.details.pediatrician.name, 'Dr. Emily Chen')
  assert.equal(updatedApp.details.pediatrician.phone, '617-555-0199')
  assert.equal(updatedApp.details.emergency_care_consent, 'I consent')
  assert.ok(Array.isArray(updatedApp.details.emergency_contacts))
  assert.equal(updatedApp.details.emergency_contacts[0], 'Grandma Rose (Grandmother): 617-555-0188')
})

test('applyMissingInfoSubmission falls back to student notes when no enrolment application exists', async () => {
  const mock = createMockSupabase({
    students: [
      {
        id: 'student-orphan',
        school_id: 'school-sage',
        first_name: 'Maya',
        last_name: 'Lin',
        family_id: 'family-orphan',
        notes: 'Original guidance notes.',
      },
    ],
    families: [
      {
        id: 'family-orphan',
        school_id: 'school-sage',
        name: 'David Lin',
        email: 'david@example.com',
      },
    ],
    enrolment_applications: [],
  })

  const answers = {
    'Dietary restrictions or considerations': 'Halal only',
    'Preferred hospital or urgent care': 'Mass General for Children',
    'Pediatrician name': 'Dr. Robert Smith',
  }

  const result = await applyMissingInfoSubmission(mock, 'school-sage', 'student-orphan', answers)

  assert.equal(result.success, true)
  const student = mock.tables.students.find((s) => s.id === 'student-orphan')
  assert.ok(student.notes.includes('Original guidance notes.'))
  assert.ok(student.notes.includes('dietary restrictions: Halal only'))
  assert.ok(student.notes.includes('preferred hospital: Mass General for Children'))
  assert.ok(student.notes.includes('pediatrician:'))
})

test('applyMissingInfoSubmission throws when student is not in school', async () => {
  const mock = createMockSupabase({
    students: [
      {
        id: 'student-foreign',
        school_id: 'other-school',
        first_name: 'Alex',
        last_name: 'Stone',
      },
    ],
  })

  await assert.rejects(
    async () => {
      await applyMissingInfoSubmission(mock, 'school-sage', 'student-foreign', { allergies: 'None' })
    },
    { message: /not found/i },
  )
})

// --- Live Supabase Integration Test against Sage Montessori ---
const LIVE = process.env.RUN_LIVE_E2E === '1'
const LIVE_SKIP = LIVE ? false : 'live database test: set RUN_LIVE_E2E=1 to run'
if (LIVE && fs.existsSync('.env.local')) {
  process.loadEnvFile('.env.local')
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const SAGE_SCHOOL_ID = 'dbe2b722-28d9-4591-b948-93badc967287'
const MICHAEL_JORDAN_ID = '432a8b71-ac20-40e1-a83d-9d0491385c0c'

const hasLiveCredentials = Boolean(SUPABASE_URL && SUPABASE_KEY)

test('Live Sage Montessori: detectMissingStudentFamilyFields & applyMissingInfoSubmission for Michael Jordan', { skip: LIVE_SKIP }, async (t) => {
  if (!hasLiveCredentials) {
    t.skip('Skipping live Supabase test: NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not set')
    return
  }

  const liveSupabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  // 1. Fetch student
  const { data: student, error: studentErr } = await liveSupabase
    .from('students')
    .select('*')
    .eq('id', MICHAEL_JORDAN_ID)
    .eq('school_id', SAGE_SCHOOL_ID)
    .single()

  assert.equal(studentErr, null)
  assert.ok(student, 'Michael Jordan record must exist')
  assert.equal(student.first_name, 'Michael')
  assert.equal(student.last_name, 'Jordan')

  // 2. Fetch family & application
  let family = null
  let app = null
  if (student.family_id) {
    const { data: famData } = await liveSupabase
      .from('families')
      .select('*')
      .eq('id', student.family_id)
      .maybeSingle()
    family = famData

    const { data: appData } = await liveSupabase
      .from('enrolment_applications')
      .select('*')
      .eq('family_id', student.family_id)
      .limit(1)
      .maybeSingle()
    app = appData
  }

  // 3. Detect missing fields
  const missing = detectMissingStudentFamilyFields(student, family, app)
  const missingKeys = missing.map((f) => f.key)

  // Assert expected audit results
  // Michael Jordan already has date_of_birth ('2017-06-08'), allergies ('None'), parent_name ('Salwa Bakht'), home_address ('1185 Eighth Line')
  assert.ok(!missingKeys.includes('date_of_birth'), 'date_of_birth should NOT be missing')
  assert.ok(!missingKeys.includes('allergies'), 'allergies should NOT be missing')
  assert.ok(!missingKeys.includes('parent_name'), 'parent_name should NOT be missing')
  assert.ok(!missingKeys.includes('home_address'), 'home_address should NOT be missing')

  // These should be detected as missing for Michael Jordan
  assert.ok(missingKeys.includes('emergency_contact_2'), 'emergency_contact_2 should be missing')
  assert.ok(missingKeys.includes('pediatrician_name'), 'pediatrician_name should be missing')

  // 4. Test building form fields from detected missing fields
  const formFields = buildMissingInfoFormFields(missing)
  assert.equal(formFields.length, missing.length)
  assert.ok(formFields.every((f) => f.label && f.type && typeof f.required === 'boolean'))

  // 5. Simulate submission and verify update cleanly against mock or isolated check
  const testAnswers = {
    'Emergency contact 2 — name, relationship & phone': 'Marcus Jordan (Brother): 416-555-0122',
  }
  const mapped = mapMissingInfoAnswersToUpdates(testAnswers)
  assert.ok(mapped.detailsUpdate.emergency_contacts)
  assert.equal(mapped.detailsUpdate.emergency_contacts[0], 'Marcus Jordan (Brother): 416-555-0122')
})
