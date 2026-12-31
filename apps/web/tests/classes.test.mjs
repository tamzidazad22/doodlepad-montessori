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
const uuid = asModule(readFileSync(new URL('../src/lib/uuid.ts', import.meta.url), 'utf8'))
const {
  cleanClassRoster,
  currentPersonIds,
  validateClass,
  sanitizeClassDraft,
  parseGradeAndSection,
  formatClassSectionName,
  groupClassesByGrade,
  STANDARD_COHORT_GROUPS,
  ALL_COHORT_PRESETS,
} = await import(
  asModule(
    readFileSync(new URL('../src/lib/classes.ts', import.meta.url), 'utf8').replace(
      "'./uuid'",
      JSON.stringify(uuid),
    ),
  )
)
const student = '77777777-7777-4777-8777-777777777777',
  teacher = '99999999-9999-4999-8999-999999999999'
const draft = () => ({
  name: ' Explorers ',
  grouping: 'mixed_age',
  grade_notes: '',
  archived: false,
  student_ids: [student],
  guide_ids: [teacher],
})
test('custom mixed-age class saves without grade requirements', () => {
  const r = validateClass(draft())
  assert.equal(r.name, 'Explorers')
  assert.equal(r.grouping, 'mixed_age')
})
test('ownership, version and removed curriculum fields cannot be supplied through validated payload', () => {
  const r = validateClass({
    ...draft(),
    school_id: 'attacker',
    version: 88,
    assignments: [{ plan_id: '55555555-5555-4555-8555-555555555555', approach: 'together', overrides: [] }],
    custom_subjects: [{ id: 'math', name: 'Math' }],
    materials: [{ id: 'm1', type: 'text', title: 'Notes' }],
  })
  for (const key of ['school_id', 'version', 'assignments', 'custom_subjects', 'materials']) assert.equal(key in r, false, key)
})
test('active classes require teachers; archive may preserve empty group', () => {
  assert.throws(() => validateClass({ ...draft(), guide_ids: [] }))
  assert.deepEqual(validateClass({ ...draft(), archived: true, guide_ids: [] }).guide_ids, [])
})
test('active classes require a same-age or mixed-age composition', () => {
  assert.throws(
    () => validateClass({ ...draft(), grouping: 'unspecified' }),
    /same-age or mixed-age/,
  )
  assert.equal(
    validateClass({ ...draft(), archived: true, grouping: 'unspecified' }).grouping,
    'unspecified',
  )
})
test('reject duplicate people', () => {
  assert.throws(() => validateClass({ ...draft(), student_ids: [student, student] }))
  assert.throws(() => validateClass({ ...draft(), guide_ids: [teacher, teacher] }))
})
test('reject malformed bodies and unknown groupings', () => {
  for (const b of [null, [], {}, { ...draft(), grouping: 'grade' }]) assert.throws(() => validateClass(b))
})
test('bound text and roster sizes', () => {
  assert.throws(() => validateClass({ ...draft(), name: 'x'.repeat(101) }))
  assert.throws(() => validateClass({ ...draft(), student_ids: Array(501).fill(student) }))
})
test('removed people do not count as a ready class and are cleaned from its draft', () => {
  const removedStudent = '11111111-1111-4111-8111-111111111111'
  const schoolClass = {
    ...draft(),
    student_ids: [removedStudent, student],
  }
  const students = [{ id: student, name: 'Current learner', status: 'active' }]
  const teachers = [{ id: teacher, name: 'Current teacher', status: 'active' }]
  assert.deepEqual(currentPersonIds(schoolClass.student_ids, students, true), [student])
  const cleaned = cleanClassRoster(schoolClass, students, teachers)
  assert.deepEqual(cleaned.student_ids, [student])
})

test('parseGradeAndSection extracts grade and section name cleanly', () => {
  assert.deepEqual(
    parseGradeAndSection({ name: 'Grade 1 - Section A', grade_notes: 'Grade 1' }),
    {
      grade: 'Grade 1',
      section: 'Section A',
      className: 'Section A',
      fullName: 'Grade 1 - Section A',
    },
  )

  assert.deepEqual(
    parseGradeAndSection({ name: 'Kindergarten : Morning Cohort', grade_notes: 'Kindergarten' }),
    {
      grade: 'Kindergarten',
      section: 'Morning Cohort',
      className: 'Morning Cohort',
      fullName: 'Kindergarten : Morning Cohort',
    },
  )

  assert.deepEqual(
    parseGradeAndSection({ name: 'Casa 1', grade_notes: null }),
    {
      grade: 'General',
      section: 'Casa 1',
      className: 'Casa 1',
      fullName: 'Casa 1',
    },
  )
})

test('formatClassSectionName handles prefixing and deduplication', () => {
  assert.equal(formatClassSectionName('Grade 2', 'Section B'), 'Grade 2 - Section B')
  assert.equal(formatClassSectionName('Grade 2', 'Grade 2 - Section B'), 'Grade 2 - Section B')
  assert.equal(formatClassSectionName('General', 'Explorers'), 'Explorers')
  assert.equal(formatClassSectionName('', 'Section C'), 'Section C')
})

test('groupClassesByGrade groups classes and puts General at the end', () => {
  const sample = [
    { id: '1', name: 'Grade 2 - Section A', grade_notes: 'Grade 2', guide_ids: [teacher], student_ids: [student], assignments: [], grouping: 'same_age', archived: false, version: 1, created_at: '', updated_at: '', school_id: 's1' },
    { id: '2', name: 'Ungrouped Class', grade_notes: null, guide_ids: [teacher], student_ids: [student], assignments: [], grouping: 'same_age', archived: false, version: 1, created_at: '', updated_at: '', school_id: 's1' },
    { id: '3', name: 'Grade 1 - Section B', grade_notes: 'Grade 1', guide_ids: [teacher], student_ids: [student], assignments: [], grouping: 'same_age', archived: false, version: 1, created_at: '', updated_at: '', school_id: 's1' },
    { id: '4', name: 'Grade 1 - Section A', grade_notes: 'Grade 1', guide_ids: [teacher], student_ids: [student], assignments: [], grouping: 'same_age', archived: false, version: 1, created_at: '', updated_at: '', school_id: 's1' },
  ]
  const groups = groupClassesByGrade(sample)
  assert.equal(groups.length, 3)
  for (const group of groups) assert.strictEqual(group.classes, group.sections)
  assert.equal(groups[0].grade, 'Grade 1')
  assert.equal(groups[0].sections.length, 2)
  assert.equal(groups[0].sections[0].name, 'Grade 1 - Section A')
  assert.equal(groups[0].sections[1].name, 'Grade 1 - Section B')
  assert.equal(groups[1].grade, 'Grade 2')
  assert.equal(groups[2].grade, 'General')
})

test('STANDARD_COHORT_GROUPS and ALL_COHORT_PRESETS provide complete standard and multi-age cohorts', () => {
  assert.ok(STANDARD_COHORT_GROUPS.length >= 2)
  assert.ok(ALL_COHORT_PRESETS.length >= 15)

  const kindergarten = ALL_COHORT_PRESETS.find((p) => p.label === 'Kindergarten')
  assert.ok(kindergarten)
  assert.equal(kindergarten.grouping, 'same_age')

  const primary = ALL_COHORT_PRESETS.find((p) => p.label === 'Primary (Ages 3–6)')
  assert.ok(primary)
  assert.equal(primary.grouping, 'mixed_age')

  const lowerElem = ALL_COHORT_PRESETS.find((p) => p.label === 'Lower Elementary (Grades 1–3)')
  assert.ok(lowerElem)
  assert.equal(lowerElem.grouping, 'mixed_age')
})



test('initial class planning accepts an empty student roster with an assigned educator', () => {
  const result = validateClass({ ...draft(), student_ids: [] })
  assert.deepEqual(result.student_ids, [])
  assert.deepEqual(result.guide_ids, [teacher])
})

await import('./classes-delete.test.mjs')

