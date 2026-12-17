import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const load = (path, dependencies) =>
  loadTypescript(fileURLToPath(new URL('../src/' + path, import.meta.url)), dependencies)

const {
  CAREGIVER_RELATIONSHIPS,
  hasCaregiverAttendanceCapability,
  isCaregiverRelationship,
  requiresCaregiverAttendance,
} = load('lib/program-caregiver.ts', {
  '@/lib/modules': {
    normalizeModuleVisibility: (value) => value ?? {},
  },
})

test('caregiver attendance stays tenant-gated and only targets parent-child cohorts', () => {
  assert.equal(requiresCaregiverAttendance('Little Willows', 'Ages 1-3', false), false)
  assert.equal(requiresCaregiverAttendance('Little Willows', 'Ages 1-3', true), true)
  assert.equal(requiresCaregiverAttendance('Nature Play', 'Toddler', true), true)
  assert.equal(requiresCaregiverAttendance('Nature Play', 'Ages 1–3', true), true)
  assert.equal(requiresCaregiverAttendance('Farm & Forest', 'Ages 6-11', true), false)

  assert.equal(
    hasCaregiverAttendanceCapability({ 'multi_program.caregiver_attendance': true }),
    true,
  )
  assert.equal(hasCaregiverAttendanceCapability({}), false)
})

test('caregiver relationships use the approved registration choices', () => {
  assert.deepEqual(CAREGIVER_RELATIONSHIPS, [
    'Mother',
    'Father',
    'Legal Guardian',
    'Grandparent',
    'Nanny / Authorized Caregiver',
  ])
  assert.equal(isCaregiverRelationship('Legal Guardian'), true)
  assert.equal(isCaregiverRelationship('Other'), false)
})

test('form, API, dashboard, and migration include waiver capture', () => {
  const form = readFileSync(
    new URL('../src/app/(public)/programs/apply/[id]/ProgramApplyForm.tsx', import.meta.url),
    'utf8',
  )
  const route = readFileSync(
    new URL('../src/app/api/programs/apply/route.ts', import.meta.url),
    'utf8',
  )
  const dashboard = readFileSync(
    new URL(
      '../src/app/(dashboard)/programs/applications/ProgramsApplicationsClient.tsx',
      import.meta.url,
    ),
    'utf8',
  )
  const migration = readFileSync(
    new URL(
      '../../../supabase/migrations/20261221_program_application_caregiver_waiver.sql',
      import.meta.url,
    ),
    'utf8',
  )

  assert.match(form, /Attending Adult \/ Caregiver Details/)
  assert.match(form, /Caregiver Attendance &amp; Liability Waiver/)
  assert.match(form, /waiver_signed:/)
  assert.match(route, /program\.school_id/)
  assert.match(route, /new Date\(\)\.toISOString\(\)/)
  assert.match(dashboard, /Caregiver Waiver Signed/)
  assert.match(dashboard, /Independent \/ N\/A/)
  assert.match(migration, /caregiver_relationship text/)
  assert.match(migration, /waiver_signed boolean NOT NULL DEFAULT false/)
  assert.match(migration, /waiver_signed_at timestamptz/)
})
