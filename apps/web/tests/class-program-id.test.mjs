import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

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
