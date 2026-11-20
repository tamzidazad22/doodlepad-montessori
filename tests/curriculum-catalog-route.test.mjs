import { fileURLToPath } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as crypto from 'node:crypto'
import { fakeDatabase, loadTypescript } from './helpers/load-typescript.mjs'

const curriculum = loadTypescript(fileURLToPath(new URL('../src/lib/curriculum.ts', import.meta.url)))
const catalog = loadTypescript(fileURLToPath(new URL('../src/lib/curriculum-catalog.ts', import.meta.url)), {
  './curriculum': curriculum,
})
const classId = '00000000-0000-4000-8000-000000000011'
const planId = '00000000-0000-4000-8000-000000000012'
const subjectId = '00000000-0000-4000-8000-000000000013'

function harness(overrides = {}) {
  const row = {
    id: classId, school_id: 'school-1', name: 'First class', archived: false,
    grouping: 'mixed_age', guide_ids: ['teacher-1'], student_ids: [], assignments: [], version: 1,
    ...overrides,
  }
  const db = fakeDatabase({ school_classes: [row], curriculum_subjects: [{ id: subjectId, name: 'Maths', school_id: 'school-1' }] })
  db.auth = { getUser: async () => ({ data: { user: { id: 'operator-1' } } }) }
  const imports = []
  const route = loadTypescript(fileURLToPath(new URL('../src/app/api/curriculum/catalog/route.ts', import.meta.url)), {
    'node:crypto': crypto,
    'next/server': { NextResponse: { json: (body, options = {}) => ({ body, status: options.status || 200 }) } },
    '@/lib/curriculum-server': { getCurriculumContext: async () => ({ db, schoolId: 'school-1' }) },
    '@/lib/supabase/admin': { createAdminClient: () => ({ rpc: async (name, args) => {
      imports.push({ name, args })
      return { data: [{ id: planId, subject_id: subjectId }], error: null }
    } }) },
    '@/lib/curriculum-catalog-server': { catalogBundles: async () => [{ provenance: {}, plan: { units: [] } }] },
    '@/lib/curriculum-catalog': catalog,
    '@/lib/curriculum': curriculum,
  })
  return {
    row, imports,
    save: () => route.POST({ headers: new Headers(), json: async () => ({ classId, jurisdiction: 'CA-ON', grade: '1', selections: [{ id: 1, indices: [0] }] }) }),
  }
}

test('catalog POST assigns curriculum to a configured class before any students are imported', async () => {
  const h = harness()
  const response = await h.save()
  assert.equal(response.status, 200, JSON.stringify(response.body))
  assert.equal(h.imports.length, 1)
  assert.equal(h.imports[0].name, 'import_school_curriculum')
  assert.equal(h.imports[0].args.p_school, 'school-1')
  assert.equal(h.row.assignments[0].plan_id, planId)
  assert.deepEqual(response.body.assignedClass.student_ids, [])
})

for (const grouping of [null, 'unconfigured']) {
  test(`catalog POST rejects missing/invalid grouping (${grouping}) with an actionable error`, async () => {
    const h = harness({ grouping })
    const response = await h.save()
    assert.equal(response.status, 400)
    assert.equal(response.body.error, 'Choose same-age or mixed-age grouping for this class before assigning curriculum.')
    assert.equal(h.imports.length, 0)
    assert.deepEqual(h.row.assignments, [])
  })
}

test('catalog POST rejects a class without an assigned educator with an actionable error', async () => {
  const h = harness({ guide_ids: [] })
  const response = await h.save()
  assert.equal(response.status, 400)
  assert.equal(response.body.error, 'Assign a teacher or guide to this class before assigning curriculum.')
  assert.equal(h.imports.length, 0)
  assert.deepEqual(h.row.assignments, [])
})

test('catalog POST cannot assign to another school’s class', async () => {
  const h = harness({ school_id: 'school-2' })
  const response = await h.save()
  assert.equal(response.status, 400)
  assert.equal(response.body.error, 'Choose an active class in your school before assigning curriculum.')
  assert.equal(h.imports.length, 0)
})
