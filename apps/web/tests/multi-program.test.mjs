import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { fakeDatabase, loadTypescript } from './helpers/load-typescript.mjs'

const load = (path, dependencies) => loadTypescript(fileURLToPath(new URL('../src/' + path, import.meta.url)), dependencies)
const { schoolConfigVisibility, buildSchoolConfigPayload, toggleSubmodule } = load('lib/module-config.ts')
const { isMultiProgramEnabled } = load('lib/programs-server.ts')
const catalog = 'multi_program.programs_catalog'
const cohorts = 'multi_program.cohort_scoping'
const payloadFor = (visibility) => buildSchoolConfigPayload({ schoolId: 'school-a', name: 'Oak', philosophy: 'classical', visibility })

test('Classes and configuration payloads recognize both structural flags independently', () => {
  assert.equal(isMultiProgramEnabled(null), false)
  assert.equal(isMultiProgramEnabled({ multi_program: true }), true)
  for (const [visibility, enabled] of [
    [{}, false],
    [{ [catalog]: true }, true],
    [{ [cohorts]: true }, true],
    [{ [catalog]: false, [cohorts]: false }, false],
  ]) {
    assert.equal(isMultiProgramEnabled({ multi_program: false, module_visibility: visibility }), enabled)
    assert.equal(payloadFor(visibility).multi_program, enabled)
  }
  assert.equal(isMultiProgramEnabled({ 'multi_program.camp_deposits': true }), true)
})

test('legacy opt-ins survive unrelated admin saves and can be intentionally disabled', () => {
  const visibility = schoolConfigVisibility({ multi_program: true, module_visibility: { billing: false } })
  assert.equal(visibility[catalog], true)
  assert.equal(visibility.billing, false)
  assert.equal(payloadFor(visibility).multi_program, true)
  assert.equal(payloadFor(toggleSubmodule(visibility, catalog, false).visibility).multi_program, false)
  for (const key of [catalog, cohorts]) {
    const explicit = schoolConfigVisibility({ multi_program: true, module_visibility: { [key]: false } })
    assert.equal(explicit[catalog], false)
  }
})

function schoolApi({ missingColumn = false } = {}) {
  const school = { id: 'school-a', name: 'Oak', module_visibility: {}, ...(!missingColumn && { multi_program: false }) }
  const other = { id: 'school-b', name: 'Pine', module_visibility: {} }
  const db = fakeDatabase({ schools: [school, other] })
  db.auth = { admin: { listUsers: async () => ({ data: { users: [] } }) } }
  if (missingColumn) {
    const from = db.from
    db.from = (table) => {
      const query = from(table)
      if (table === 'schools') {
        query.select = (columns) => {
          if (columns.includes('multi_program')) {
            query.then = (resolve) => resolve({ data: null, error: { code: '42703' } })
          }
          return query
        }
      }
      return query
    }
  }
  const route = load('app/api/admin/schools/route.ts', {
    'next/server': { NextResponse: Response },
    '@/lib/admin-access': { requirePlatformAdmin: async () => ({ user: { id: 'admin' } }) },
    '@/lib/supabase/admin': { createAdminClient: () => db },
  })
  return {
    school, other,
    patch: (body) => route.PATCH({ json: async () => ({ schoolId: school.id, ...body }) }),
    get: () => route.GET(),
  }
}

test('admin PATCH respects explicit flags, structural overrides, and school boundaries', async () => {
  const { school, other, patch, get } = schoolApi()
  assert.equal((await patch({ multi_program: true })).status, 200)
  assert.equal(school.multi_program, true)
  await patch({ name: 'Updated' })
  assert.equal(school.multi_program, true)
  await patch({ multi_program: false })
  assert.equal(school.multi_program, false)
  for (const key of [catalog, cohorts]) {
    await patch({ multi_program: false, module_visibility: { [key]: true } })
    assert.equal(school.multi_program, true)
    await patch(payloadFor({ [key]: false }))
    assert.equal(school.multi_program, false)
  }
  await patch({ moduleVisibility: { [catalog]: true } })
  const { schools } = await (await get()).json()
  assert.equal(schools.find((row) => row.id === school.id).multi_program, true)
  assert.deepEqual(other, { id: 'school-b', name: 'Pine', module_visibility: {} })
})

test('older schemas still load schools and save the feature using visibility alone', async () => {
  const { school, patch, get } = schoolApi({ missingColumn: true })
  // A standalone column write cannot be persisted here. Don't claim success or partially save.
  assert.equal((await patch({ name: 'Uncommitted', multi_program: true })).status, 503)
  assert.equal(school.name, 'Oak')
  const response = await patch(payloadFor({ [catalog]: true }))
  assert.equal(response.status, 200)
  assert.equal((await response.json()).school.multi_program, true)
  assert.equal('multi_program' in school, false)
  assert.equal(school.module_visibility[catalog], true)
  const { schools } = await (await get()).json()
  assert.equal(schools.find((row) => row.id === school.id).multi_program, true)
  assert.equal((await patch(payloadFor({ [catalog]: false }))).status, 200)
  assert.equal(school.module_visibility[catalog], false)
})

const asModule = (source) =>
  'data:text/javascript;base64,' +
  Buffer.from(
    ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  ).toString('base64')

const curriculum = asModule(
  readFileSync(new URL('../src/lib/curriculum.ts', import.meta.url), 'utf8'),
)

const { sanitizeClassDraft, cleanClassRoster } = await import(
  asModule(
    readFileSync(new URL('../src/lib/classes.ts', import.meta.url), 'utf8').replace(
      "'./curriculum'",
      JSON.stringify(curriculum),
    ),
  )
)

test('sanitizeClassDraft supports optional program_id', () => {
  const base = {
    name: 'Outdoor Explorers',
    grouping: 'mixed_age',
    grade_notes: 'Primary',
    archived: false,
    student_ids: [],
    guide_ids: ['a0000000-0000-0000-0000-000000000001'],
    assignments: [],
  }

  // Without program_id
  const draftWithout = sanitizeClassDraft(base)
  assert.equal(draftWithout.program_id, undefined)

  // With null program_id
  const draftNull = sanitizeClassDraft({ ...base, program_id: null })
  assert.equal(draftNull.program_id, null)

  // With empty string program_id (treated as null)
  const draftEmpty = sanitizeClassDraft({ ...base, program_id: '' })
  assert.equal(draftEmpty.program_id, null)

  // With valid UUID program_id
  const programUuid = 'b0000000-0000-0000-0000-000000000002'
  const draftWith = sanitizeClassDraft({ ...base, program_id: programUuid })
  assert.equal(draftWith.program_id, programUuid)

  // Rejects invalid program_id
  assert.throws(() => {
    sanitizeClassDraft({ ...base, program_id: 'invalid-id' })
  }, /valid program/)
})

test('cleanClassRoster preserves program_id', () => {
  const programUuid = 'c0000000-0000-0000-0000-000000000003'
  const schoolClass = {
    id: 'd0000000-0000-0000-0000-000000000004',
    name: 'Nature Studio',
    grouping: 'same_age',
    grade_notes: 'Kindergarten',
    archived: false,
    student_ids: [],
    guide_ids: [],
    assignments: [],
    custom_subjects: [],
    materials: [],
    program_id: programUuid,
    version: 1,
    updated_at: new Date().toISOString(),
  }

  const cleaned = cleanClassRoster(schoolClass, [], [])
  assert.equal(cleaned.program_id, programUuid)
})
