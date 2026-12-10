import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript, fakeDatabase } from './helpers/load-typescript.mjs'

const read = (p) => fs.readFileSync(fileURLToPath(new URL(`../${p}`, import.meta.url)), 'utf8')

const SCHOOL = 'sch-1111-1111-1111'
const S1 = 'stu-1111-1111-1111'
const S2 = 'stu-2222-2222-2222'
const ACTIVITY = 'Pouring Water'

function makeServer(tables) {
  const db = fakeDatabase(tables)
  return loadTypescript(fileURLToPath(new URL('../src/lib/montessori-server.ts', import.meta.url)), {
    '@/lib/supabase/admin': { createAdminClient: () => db },
  })
}

test('batchAssignMontessoriActivity: inserts new records for all students (plan)', async () => {
  const tables = { montessori_lesson_records: [] }
  const server = makeServer(tables)
  const result = await server.batchAssignMontessoriActivity({
    schoolId: SCHOOL,
    studentIds: [S1, S2],
    area: 'practical_life',
    activityName: ACTIVITY,
    action: 'plan',
  })
  assert.equal(result.count, 2)
  assert.deepEqual(result.studentIds, [S1, S2])
  const rows = tables.montessori_lesson_records
  assert.equal(rows.length, 2)
  assert.ok(rows.every((r) => r.status === 'planned'))
  assert.ok(rows.every((r) => r.school_id === SCHOOL))
  assert.ok(rows.every((r) => r.area === 'practical_life'))
  assert.ok(rows.every((r) => r.presented_at === null))
})

test('batchAssignMontessoriActivity: inserts with presented status when action=present', async () => {
  const tables = { montessori_lesson_records: [] }
  const server = makeServer(tables)
  await server.batchAssignMontessoriActivity({
    schoolId: SCHOOL,
    studentIds: [S1],
    area: 'sensorial',
    activityName: 'Color Tablets',
    action: 'present',
  })
  const row = tables.montessori_lesson_records[0]
  assert.equal(row.status, 'presented')
  assert.ok(typeof row.presented_at === 'string' && row.presented_at.length > 0)
})

test('batchAssignMontessoriActivity: updates existing record to presented', async () => {
  const tables = {
    montessori_lesson_records: [
      {
        id: 'rec-001',
        school_id: SCHOOL,
        student_id: S1,
        activity_name: ACTIVITY,
        area: 'practical_life',
        sub_area: '',
        status: 'planned',
        presented_at: null,
        updated_at: '2026-01-01T00:00:00Z',
      },
    ],
  }
  const server = makeServer(tables)
  const result = await server.batchAssignMontessoriActivity({
    schoolId: SCHOOL,
    studentIds: [S1],
    area: 'practical_life',
    activityName: ACTIVITY,
    action: 'present',
  })
  assert.equal(result.count, 1)
  assert.equal(tables.montessori_lesson_records.length, 1, 'no new row inserted')
  const row = tables.montessori_lesson_records[0]
  assert.equal(row.status, 'presented')
  assert.ok(typeof row.presented_at === 'string' && row.presented_at.length > 0)
})

test('batchAssignMontessoriActivity: updates existing record status on plan action', async () => {
  const tables = {
    montessori_lesson_records: [
      {
        id: 'rec-002',
        school_id: SCHOOL,
        student_id: S1,
        activity_name: 'Sandpaper Letters',
        area: 'language',
        sub_area: '',
        status: 'presented',
        presented_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
    ],
  }
  const server = makeServer(tables)
  await server.batchAssignMontessoriActivity({
    schoolId: SCHOOL,
    studentIds: [S1],
    area: 'language',
    activityName: 'Sandpaper Letters',
    action: 'plan',
  })
  assert.equal(tables.montessori_lesson_records.length, 1, 'no new row inserted')
  assert.equal(tables.montessori_lesson_records[0].status, 'planned')
})

test('batchAssignMontessoriActivity: mixed - updates existing, inserts new', async () => {
  const tables = {
    montessori_lesson_records: [
      {
        id: 'rec-003',
        school_id: SCHOOL,
        student_id: S1,
        activity_name: 'Bead Chain',
        area: 'mathematics',
        sub_area: '',
        status: 'planned',
        presented_at: null,
        updated_at: '2026-01-01T00:00:00Z',
      },
    ],
  }
  const server = makeServer(tables)
  const result = await server.batchAssignMontessoriActivity({
    schoolId: SCHOOL,
    studentIds: [S1, S2],
    area: 'mathematics',
    activityName: 'Bead Chain',
    action: 'present',
  })
  assert.equal(result.count, 2)
  assert.equal(tables.montessori_lesson_records.length, 2, 'one updated + one inserted')
  const s1Row = tables.montessori_lesson_records.find((r) => r.student_id === S1)
  const s2Row = tables.montessori_lesson_records.find((r) => r.student_id === S2)
  assert.ok(s1Row, 'S1 row exists')
  assert.ok(s2Row, 'S2 row exists')
  assert.equal(s1Row.status, 'presented')
  assert.equal(s2Row.status, 'presented')
})

test('batchAssignMontessoriActivity: custom status is respected for plan action', async () => {
  const tables = { montessori_lesson_records: [] }
  const server = makeServer(tables)
  await server.batchAssignMontessoriActivity({
    schoolId: SCHOOL,
    studentIds: [S1],
    area: 'cultural',
    activityName: 'Globe',
    action: 'plan',
    status: 'practicing',
  })
  assert.equal(tables.montessori_lesson_records[0].status, 'practicing')
})

test('source wiring: POST route validates required fields and calls batchAssignMontessoriActivity', () => {
  const route = read('src/app/api/montessori/cohort/route.ts')
  assert.match(route, /batchAssignMontessoriActivity/)
  assert.match(route, /studentIds/)
  assert.match(route, /activityName/)
  assert.match(route, /area/)
  assert.match(route, /ctx\.ok/)
  assert.match(route, /success: true/)
  assert.match(route, /MONTESSORI_AREAS/)
})

test('source wiring: server helper is server-only and uses admin client', () => {
  const src = read('src/lib/montessori-server.ts')
  assert.match(src, /import 'server-only'/)
  assert.match(src, /createAdminClient/)
  assert.match(src, /batchAssignMontessoriActivity/)
})
