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
const {
  cleanClassRoster,
  currentPersonIds,
  validateClass,
  parseGradeAndSection,
  formatClassSectionName,
  groupClassesByGrade,
  STANDARD_COHORT_GROUPS,
  ALL_COHORT_PRESETS,
  APPROACH_DESCRIPTIONS,
} = await import(
  asModule(
    readFileSync(new URL('../src/lib/classes.ts', import.meta.url), 'utf8').replace(
      "'./curriculum'",
      JSON.stringify(curriculum),
    ),
  )
)
const student = '77777777-7777-4777-8777-777777777777',
  teacher = '99999999-9999-4999-8999-999999999999',
  plan = '55555555-5555-4555-8555-555555555555'
const draft = () => ({
  name: ' Explorers ',
  grouping: 'mixed_age',
  grade_notes: '',
  archived: false,
  student_ids: [student],
  guide_ids: [teacher],
  assignments: [
    {
      plan_id: plan,
      approach: 'individual',
      overrides: [
        {
          student_id: student,
          start_unit: 0,
          pace: 'Weekly',
          notes: 'Use manipulatives',
        },
      ],
    },
  ],
})
test('custom mixed-age class accepts individual starting points without grade requirements', () => {
  const r = validateClass(draft())
  assert.equal(r.name, 'Explorers')
  assert.equal(r.assignments[0].overrides[0].start_unit, 0)
})
test('ownership, version and curriculum snapshots cannot be supplied through validated payload', () => {
  const r = validateClass({
    ...draft(),
    school_id: 'attacker',
    version: 88,
    assignments: [{ ...draft().assignments[0], snapshot: { units: [] } }],
  })
  assert.equal('school_id' in r, false)
  assert.equal('version' in r, false)
  assert.equal('snapshot' in r.assignments[0], false)
})
test('all learning approaches supported', () => {
  for (const approach of ['together', 'individual', 'combination', 'later'])
    assert.equal(
      validateClass({
        ...draft(),
        assignments: [{ ...draft().assignments[0], approach }],
      }).assignments[0].approach,
      approach,
    )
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
test('reject duplicate people and curriculum assignments', () => {
  assert.throws(() => validateClass({ ...draft(), student_ids: [student, student] }))
  assert.throws(() =>
    validateClass({
      ...draft(),
      assignments: [...draft().assignments, ...draft().assignments],
    }),
  )
})
test('reject overrides for students outside roster and repeated overrides', () => {
  const a = draft().assignments[0]
  assert.throws(() => validateClass({ ...draft(), student_ids: [] }))
  assert.throws(() =>
    validateClass({
      ...draft(),
      assignments: [{ ...a, overrides: [...a.overrides, ...a.overrides] }],
    }),
  )
})
test('reject malformed bodies, unknown approaches and invalid unit indexes', () => {
  for (const b of [
    null,
    [],
    {},
    { ...draft(), grouping: 'grade' },
    {
      ...draft(),
      assignments: [{ ...draft().assignments[0], approach: '__proto__' }],
    },
  ])
    assert.throws(() => validateClass(b))
  for (const start_unit of [-1, 0.5, 60, '0'])
    assert.throws(() =>
      validateClass({
        ...draft(),
        assignments: [
          {
            ...draft().assignments[0],
            overrides: [{ ...draft().assignments[0].overrides[0], start_unit }],
          },
        ],
      }),
    )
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
    assignments: [
      {
        ...draft().assignments[0],
        overrides: [
          { ...draft().assignments[0].overrides[0], student_id: removedStudent },
          draft().assignments[0].overrides[0],
        ],
      },
    ],
  }
  const students = [{ id: student, name: 'Current learner', status: 'active' }]
  const teachers = [{ id: teacher, name: 'Current teacher', status: 'active' }]
  assert.deepEqual(currentPersonIds(schoolClass.student_ids, students, true), [student])
  const cleaned = cleanClassRoster(schoolClass, students, teachers)
  assert.deepEqual(cleaned.student_ids, [student])
  assert.deepEqual(cleaned.assignments[0].overrides.map((item) => item.student_id), [student])
})

test('parseGradeAndSection extracts grade and section name cleanly', () => {
  assert.deepEqual(
    parseGradeAndSection({ name: 'Grade 1 - Section A', grade_notes: 'Grade 1' }),
    {
      grade: 'Grade 1',
      section: 'Section A',
      fullName: 'Grade 1 - Section A',
    },
  )

  assert.deepEqual(
    parseGradeAndSection({ name: 'Kindergarten : Morning Cohort', grade_notes: 'Kindergarten' }),
    {
      grade: 'Kindergarten',
      section: 'Morning Cohort',
      fullName: 'Kindergarten : Morning Cohort',
    },
  )

  assert.deepEqual(
    parseGradeAndSection({ name: 'Casa 1', grade_notes: null }),
    {
      grade: 'General',
      section: 'Casa 1',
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

test('APPROACH_DESCRIPTIONS provides 1-sentence explanations for all approaches', () => {
  const approaches = ['together', 'individual', 'combination', 'later']
  for (const a of approaches) {
    assert.ok(typeof APPROACH_DESCRIPTIONS[a] === 'string')
    assert.ok(APPROACH_DESCRIPTIONS[a].length > 10)
  }
})


test('initial class planning accepts an empty student roster with an assigned educator', () => {
  const result = validateClass({ ...draft(), student_ids: [], assignments: [] })
  assert.deepEqual(result.student_ids, [])
  assert.deepEqual(result.guide_ids, [teacher])
})
