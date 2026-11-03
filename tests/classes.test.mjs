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
const { cleanClassRoster, currentPersonIds, validateClass } = await import(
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
