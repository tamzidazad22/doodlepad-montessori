import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import pg from 'pg'
import { loadTypescript } from './helpers/load-typescript.mjs'

// Live-database gate: these tests write to the REAL Supabase project, so they run
// only when RUN_LIVE_E2E=1 is set explicitly. Evaluated before any secrets load.
const LIVE = process.env.RUN_LIVE_E2E === '1'
const LIVE_SKIP = LIVE ? false : 'live database test: set RUN_LIVE_E2E=1 to run'

// Load environment variables from .env.local if present (live runs only)
if (LIVE && fs.existsSync('.env.local')) {
  process.loadEnvFile('.env.local')
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const SUPABASE_DB_URL = process.env.SUPABASE_DB_URL
const SAGE_SCHOOL_ID = 'dbe2b722-28d9-4591-b948-93badc967287'

if (LIVE) {
  assert.ok(SUPABASE_URL, 'NEXT_PUBLIC_SUPABASE_URL must be defined')
  assert.ok(SUPABASE_KEY, 'SUPABASE_SERVICE_ROLE_KEY must be defined')
}

const supabase = LIVE
  ? createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
  : null

test('Test A: Live Supabase Operator Invite & Membership', { skip: LIVE_SKIP }, async () => {
  const testEmail = 'verify-op@doodlepad.test'

  // Pre-cleanup in case of prior interrupted run
  await supabase.from('invitations').delete().eq('school_id', SAGE_SCHOOL_ID).eq('email', testEmail)
  await supabase.from('school_operators').delete().eq('school_id', SAGE_SCHOOL_ID).eq('email', testEmail)

  try {
    // 1. Create a test operator in school_operators
    const { data: operator, error: opError } = await supabase
      .from('school_operators')
      .insert({
        school_id: SAGE_SCHOOL_ID,
        user_id: null,
        email: testEmail,
        name: 'Verification Operator',
        role: 'operator',
        status: 'invited',
      })
      .select('id, school_id, email, role, status')
      .single()

    assert.equal(opError, null, `Failed to insert school_operator: ${opError?.message}`)
    assert.ok(operator?.id, 'Operator ID must be returned')
    assert.equal(operator.status, 'invited')
    assert.equal(operator.role, 'operator')

    // 2. Create test operator invitation in invitations
    const inviteId = crypto.randomUUID()
    const token = crypto.randomBytes(24).toString('base64url')
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex')

    const { data: invite, error: invError } = await supabase
      .from('invitations')
      .insert({
        id: inviteId,
        school_id: SAGE_SCHOOL_ID,
        role: 'operator',
        email: testEmail,
        school_operator_id: operator.id,
        token_hash: tokenHash,
        expires_at: new Date(Date.now() + 7 * 86400 * 1000).toISOString(),
      })
      .select('id, school_id, role, email, school_operator_id')
      .single()

    assert.equal(invError, null, `Failed to insert invitation: ${invError?.message}`)
    assert.ok(invite?.id, 'Invitation ID must be returned')

    // 3. Verify that an entry exists in school_operators with status 'invited'
    const { data: queriedOperator, error: qOpError } = await supabase
      .from('school_operators')
      .select('id, school_id, email, role, status')
      .eq('school_id', SAGE_SCHOOL_ID)
      .eq('email', testEmail)
      .maybeSingle()

    assert.equal(qOpError, null)
    assert.ok(queriedOperator, 'Entry in school_operators must exist')
    assert.equal(queriedOperator.status, 'invited')
    assert.equal(queriedOperator.role, 'operator')

    // 4. Verify that an entry exists in invitations with role 'operator'
    const { data: queriedInvite, error: qInvError } = await supabase
      .from('invitations')
      .select('id, school_id, email, role, school_operator_id')
      .eq('school_id', SAGE_SCHOOL_ID)
      .eq('email', testEmail)
      .maybeSingle()

    assert.equal(qInvError, null)
    assert.ok(queriedInvite, 'Entry in invitations must exist')
    assert.equal(queriedInvite.role, 'operator')
    assert.equal(queriedInvite.school_operator_id, operator.id)

    // 5. Test invitation URL format `${origin}/join?token=${token}`
    const origin = 'https://sage.doodlepad.test'
    const inviteUrl = `${origin}/join?token=${token}`
    assert.equal(inviteUrl, `https://sage.doodlepad.test/join?token=${token}`)
    assert.match(inviteUrl, /^https:\/\/sage\.doodlepad\.test\/join\?token=[A-Za-z0-9_-]+$/)
  } finally {
    // 6. Delete test invitation and test operator record so database remains clean
    const { error: delInvErr } = await supabase
      .from('invitations')
      .delete()
      .eq('school_id', SAGE_SCHOOL_ID)
      .eq('email', testEmail)
    assert.equal(delInvErr, null, `Failed to cleanup invitation: ${delInvErr?.message}`)

    const { error: delOpErr } = await supabase
      .from('school_operators')
      .delete()
      .eq('school_id', SAGE_SCHOOL_ID)
      .eq('email', testEmail)
    assert.equal(delOpErr, null, `Failed to cleanup operator: ${delOpErr?.message}`)

    // Final verification that test records are purged
    const { data: leftoverOp } = await supabase
      .from('school_operators')
      .select('id')
      .eq('school_id', SAGE_SCHOOL_ID)
      .eq('email', testEmail)
    assert.equal(leftoverOp?.length ?? 0, 0, 'No leftover operator should exist')

    const { data: leftoverInv } = await supabase
      .from('invitations')
      .select('id')
      .eq('school_id', SAGE_SCHOOL_ID)
      .eq('email', testEmail)
    assert.equal(leftoverInv?.length ?? 0, 0, 'No leftover invitation should exist')
  }
})

test('Test B: Student Database & Reports Custom CSV Extraction', { skip: LIVE_SKIP }, async () => {
  // 1. Query students for Sage Montessori
  const { data: students, error: studentErr } = await supabase
    .from('students')
    .select('id, school_id, first_name, last_name, date_of_birth, grade_level, allergies, status, family_id')
    .eq('school_id', SAGE_SCHOOL_ID)
    .order('last_name')

  assert.equal(studentErr, null, `Error fetching students: ${studentErr?.message}`)
  assert.ok(students && students.length >= 2, 'Should find at least 2 students')

  // 2. Confirm both Michael Jordan and Michael Keagan exist
  const jordan = students.find((s) => s.first_name === 'Michael' && s.last_name === 'Jordan')
  const keagan = students.find((s) => s.first_name === 'Michael' && s.last_name === 'Keagan')

  assert.ok(jordan, 'Michael Jordan must exist in Sage Montessori')
  assert.ok(keagan, 'Michael Keagan must exist in Sage Montessori')

  assert.equal(jordan.first_name, 'Michael')
  assert.equal(jordan.last_name, 'Jordan')
  assert.equal(jordan.date_of_birth, '2017-06-08')

  assert.equal(keagan.first_name, 'Michael')
  assert.equal(keagan.last_name, 'Keagan')
  assert.equal(keagan.date_of_birth, '2020-02-13')

  // Query enrolment applications to resolve emergency contacts by family
  const { data: apps } = await supabase
    .from('enrolment_applications')
    .select('family_id, details')
    .eq('school_id', SAGE_SCHOOL_ID)

  const emergencyContactsByFamily = new Map()
  for (const app of apps || []) {
    if (app.family_id && Array.isArray(app.details?.emergency_contacts)) {
      const formatted = app.details.emergency_contacts
        .map((c) => `${c.name} (${c.relationship}): ${c.phone}`)
        .join('; ')
      emergencyContactsByFamily.set(app.family_id, formatted)
    }
  }

  // 3. Project fields: First Name, Last Name, DOB, Grade, Allergies, Status, Emergency Contacts
  const projectedRows = [jordan, keagan].map((s) => ({
    firstName: s.first_name || '',
    lastName: s.last_name || '',
    dob: s.date_of_birth || '',
    grade: s.grade_level || '',
    allergies: s.allergies || 'None reported',
    status: s.status || '',
    emergencyContacts: (s.family_id ? emergencyContactsByFamily.get(s.family_id) : '') || '',
  }))

  assert.equal(projectedRows[0].firstName, 'Michael')
  assert.equal(projectedRows[0].lastName, 'Jordan')
  assert.equal(projectedRows[0].dob, '2017-06-08')
  assert.equal(projectedRows[0].allergies, 'None')
  assert.equal(projectedRows[0].status, 'active')
  assert.ok(projectedRows[0].emergencyContacts.includes('Fareheen Chowdhury'))

  // 4. Format into CSV rows and verify CSV headers and escaped string values
  const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`
  const headers = ['First Name', 'Last Name', 'DOB', 'Grade', 'Allergies', 'Status', 'Emergency Contacts']
  const headerRow = headers.map(escapeCsv).join(',')

  const csvDataRows = projectedRows.map((r) =>
    [
      escapeCsv(r.firstName),
      escapeCsv(r.lastName),
      escapeCsv(r.dob),
      escapeCsv(r.grade),
      escapeCsv(r.allergies),
      escapeCsv(r.status),
      escapeCsv(r.emergencyContacts),
    ].join(','),
  )

  const fullCsv = [headerRow, ...csvDataRows].join('\r\n')

  // Verify CSV headers
  assert.equal(headerRow, '"First Name","Last Name","DOB","Grade","Allergies","Status","Emergency Contacts"')

  // Verify escaped string values
  assert.ok(fullCsv.includes('"Michael","Jordan","2017-06-08"'))
  assert.ok(fullCsv.includes('"Michael","Keagan","2020-02-13"'))
  assert.ok(fullCsv.includes('"Fareheen Chowdhury (Aunt): 123445677"'))
  assert.ok(fullCsv.includes('"active"'))
})

test('Test C: Learner Profile Verification', { skip: LIVE_SKIP }, async () => {
  // 1. Fetch learner record for '432a8b71-ac20-40e1-a83d-9d0491385c0c' (Michael Jordan)
  const { data: jordan, error: jordanErr } = await supabase
    .from('students')
    .select('id, first_name, last_name, date_of_birth, allergies, status, school_id')
    .eq('id', '432a8b71-ac20-40e1-a83d-9d0491385c0c')
    .maybeSingle()

  assert.equal(jordanErr, null)
  assert.ok(jordan, 'Michael Jordan record must be returned')

  // 2. Verify name is 'Michael Jordan', DOB is '2017-06-08', allergies is 'None'
  assert.equal(`${jordan.first_name} ${jordan.last_name}`, 'Michael Jordan')
  assert.equal(jordan.date_of_birth, '2017-06-08')
  assert.equal(jordan.allergies, 'None')
  assert.equal(jordan.school_id, SAGE_SCHOOL_ID)

  // 3. Fetch learner record for '93bc856c-c1ad-49bc-86e8-47c5035693de' (Michael Keagan)
  const { data: keagan, error: keaganErr } = await supabase
    .from('students')
    .select('id, first_name, last_name, date_of_birth, allergies, status, school_id')
    .eq('id', '93bc856c-c1ad-49bc-86e8-47c5035693de')
    .maybeSingle()

  assert.equal(keaganErr, null)
  assert.ok(keagan, 'Michael Keagan record must be returned')
  assert.equal(`${keagan.first_name} ${keagan.last_name}`, 'Michael Keagan')
  assert.equal(keagan.date_of_birth, '2020-02-13')

  // 4. Verify non-existent UUID returns null
  const nonExistentId = '00000000-0000-0000-0000-000000000000'
  const { data: nonExistent, error: nonExistentErr } = await supabase
    .from('students')
    .select('id, first_name, last_name')
    .eq('id', nonExistentId)
    .maybeSingle()

  assert.equal(nonExistentErr, null)
  assert.equal(nonExistent, null, 'Non-existent UUID must return null')
})

test('Test D: Cash & Cheque Payment Constraints & Receipt Generation', { skip: LIVE_SKIP }, async () => {
  // 1. Verify that `enrolment_applications` payment_method check constraint allows 'cash' and 'cheque'
  if (SUPABASE_DB_URL) {
    const pgClient = new pg.Client({ connectionString: SUPABASE_DB_URL })
    await pgClient.connect()
    try {
      const res = await pgClient.query(`
        SELECT pg_get_constraintdef(c.oid) as condef
        FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        WHERE t.relname = 'enrolment_applications' AND c.conname = 'enrolment_applications_payment_method_check'
      `)
      assert.ok(res.rows.length > 0, 'Constraint enrolment_applications_payment_method_check must exist')
      const condef = res.rows[0].condef
      assert.ok(condef.includes("'cash'"), "Constraint definition must include 'cash'")
      assert.ok(condef.includes("'cheque'"), "Constraint definition must include 'cheque'")
    } finally {
      await pgClient.end()
    }
  }

  // Also verify live update of payment_method to 'cash' and 'cheque'
  const { data: sampleApp } = await supabase
    .from('enrolment_applications')
    .select('id, payment_method')
    .eq('school_id', SAGE_SCHOOL_ID)
    .limit(1)
    .single()

  if (sampleApp) {
    const originalMethod = sampleApp.payment_method
    try {
      const { error: cashErr } = await supabase
        .from('enrolment_applications')
        .update({ payment_method: 'cash' })
        .eq('id', sampleApp.id)
      assert.equal(cashErr, null, `Updating payment_method to cash should succeed: ${cashErr?.message}`)

      const { error: chequeErr } = await supabase
        .from('enrolment_applications')
        .update({ payment_method: 'cheque' })
        .eq('id', sampleApp.id)
      assert.equal(chequeErr, null, `Updating payment_method to cheque should succeed: ${chequeErr?.message}`)
    } finally {
      await supabase
        .from('enrolment_applications')
        .update({ payment_method: originalMethod })
        .eq('id', sampleApp.id)
    }
  }

  // 2. Verify paymentReceiptEmail in `src/lib/email-templates.ts` generates branded receipt subject, text, and html
  const emailMod = loadTypescript(new URL('../src/lib/email-templates.ts', import.meta.url).pathname)
  assert.equal(typeof emailMod.paymentReceiptEmail, 'function')

  const receipt = emailMod.paymentReceiptEmail({
    schoolName: 'Sage Montessori Test',
    title: 'Tuition Deposit',
    amount: 500,
    currency: 'USD',
    url: 'https://sage.doodlepad.test/invoices/inv-sage-01/receipt',
  })

  // Verify subject
  assert.equal(receipt.subject, 'Payment receipt from Sage Montessori Test')

  // Verify text contains school name, formatted currency amount, and URL
  assert.ok(receipt.text.includes('Sage Montessori Test'))
  assert.ok(receipt.text.includes('$500.00'))
  assert.ok(receipt.text.includes('Tuition Deposit'))
  assert.ok(receipt.text.includes('https://sage.doodlepad.test/invoices/inv-sage-01/receipt'))

  // Verify html contains school name, formatted currency amount, and clickable URL
  assert.ok(receipt.html.includes('Sage Montessori Test'))
  assert.ok(receipt.html.includes('$500.00'))
  assert.ok(receipt.html.includes('href="https://sage.doodlepad.test/invoices/inv-sage-01/receipt"'))
})

test('Test E: Paperwork Auto-Fill Engine', { skip: LIVE_SKIP }, async () => {
  // Load emergency-sheet and central-student-record modules
  const esMod = loadTypescript(new URL('../src/lib/emergency-sheet.ts', import.meta.url).pathname)
  const csrMod = loadTypescript(new URL('../src/lib/central-student-record.ts', import.meta.url).pathname, {
    '@/lib/emergency-sheet': esMod,
  })

  // Fetch live student and application data from Sage Montessori
  const { data: jordan } = await supabase
    .from('students')
    .select('*')
    .eq('id', '432a8b71-ac20-40e1-a83d-9d0491385c0c')
    .single()

  const { data: app } = await supabase
    .from('enrolment_applications')
    .select('*')
    .eq('family_id', jordan.family_id)
    .single()

  const child = (app.children || [])[0] || {}

  // Construct EmergencySheetSource matching the live application record
  const source = {
    id: jordan.id,
    firstName: jordan.first_name,
    lastName: jordan.last_name,
    preferredName: child.preferred_name || jordan.preferred_name,
    birthDate: jordan.date_of_birth,
    grade: jordan.grade_level,
    allergies: child.allergies || jordan.allergies,
    dietaryRestrictions: child.dietary_needs,
    dailyMedications: child.daytime_medication,
    medicalConditions: child.medical_conditions,
    carriesEpipen: Boolean(child.carries_epipen),
    epipenLocation: child.epipen_location,
    pediatricianName: app.details?.doctor_name,
    pediatricianPhone: app.details?.doctor_phone,
    hospitalPreference: null,
    emergencyCareOk: Boolean(child.emergency_care_ok),
    consentSignedBy: app.acknowledgements?.signed_name,
    consentSignedAt: app.reviewed_at || app.created_at,
    guardians: [
      {
        name: app.parent_name,
        relationship: app.details?.parent_relationship || 'Mother',
        phone: app.parent_phone,
        email: app.parent_email,
        address: app.home_address,
      },
    ],
    emergencyContacts: (app.details?.emergency_contacts || []).map((c) => ({
      name: c.name,
      relationship: c.relationship,
      phone: c.phone,
    })),
    pickupPeople: (app.details?.pickup_people || []).map((p) => ({
      name: p.name,
      relationship: p.relationship,
      phone: p.phone,
    })),
  }

  const centralRecord = csrMod.buildCentralRecord(source, '2026-11-20', SAGE_SCHOOL_ID)

  // Verify resolveFieldFromRecord correctly resolves known allergies, emergency contacts, medical consent
  assert.equal(csrMod.resolveFieldFromRecord('Allergies', centralRecord), 'None')
  assert.equal(csrMod.resolveFieldFromRecord('Known Allergies', centralRecord), 'None')
  assert.equal(csrMod.resolveFieldFromRecord('Emergency Contact', centralRecord), 'Fareheen Chowdhury')
  assert.equal(csrMod.resolveFieldFromRecord('Emergency Phone', centralRecord), '123445677')
  assert.equal(
    csrMod.resolveFieldFromRecord('Emergency contact 1 — name, relationship & phone', centralRecord),
    'Fareheen Chowdhury (Aunt) — 123445677',
  )
  assert.equal(
    csrMod.resolveFieldFromRecord('I consent to emergency medical treatment', centralRecord),
    'I consent',
  )

  // Verify autoFillFields populates form fields from the central student record
  const formLabels = [
    'Student Name',
    'Date of Birth',
    'Allergies',
    'Emergency contact 1 — name, relationship & phone',
    'I consent to emergency medical treatment if a parent cannot be reached (type "I consent")',
    'Parent / guardian signature & date',
  ]

  const prefilled = csrMod.autoFillFields(formLabels, centralRecord)

  assert.equal(prefilled['Student Name'], 'Michael Jordan')
  assert.equal(prefilled['Date of Birth'], '2017-06-08')
  assert.equal(prefilled['Allergies'], 'None')
  assert.equal(
    prefilled['Emergency contact 1 — name, relationship & phone'],
    'Fareheen Chowdhury (Aunt) — 123445677',
  )
  assert.equal(
    prefilled['I consent to emergency medical treatment if a parent cannot be reached (type "I consent")'],
    'I consent',
  )
  assert.ok(prefilled['Parent / guardian signature & date'].includes('Salwa Bakht'))
})
