import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite')
const db = new PGlite()
const schoolA = '11111111-1111-4111-8111-111111111111',
  schoolB = '22222222-2222-4222-8222-222222222222'
const operatorA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  operatorB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const subjectA = '33333333-3333-4333-8333-333333333333',
  subjectB = '44444444-4444-4444-8444-444444444444'
const planA = '55555555-5555-4555-8555-555555555555',
  planB = '66666666-6666-4666-8666-666666666666'
const studentA = '77777777-7777-4777-8777-777777777777',
  studentB = '88888888-8888-4888-8888-888888888888'
const teacherA = '99999999-9999-4999-8999-999999999999',
  teacherA2 = '99999999-9999-4999-8999-999999999998',
  teacherB = '99999999-9999-4999-8999-999999999997'
await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.user_id',true),'')::uuid $$;
CREATE TABLE schools(id uuid PRIMARY KEY,operator_id uuid);
CREATE TABLE students(id uuid PRIMARY KEY,school_id uuid);
CREATE TABLE staff_members(id uuid PRIMARY KEY,school_id uuid,role text);
GRANT USAGE ON SCHEMA auth TO authenticated,anon;
GRANT SELECT ON schools,students,staff_members TO authenticated;
INSERT INTO schools VALUES ('${schoolA}','${operatorA}'),('${schoolB}','${operatorB}');
INSERT INTO students VALUES ('${studentA}','${schoolA}'),('${studentB}','${schoolB}');
INSERT INTO staff_members VALUES ('${teacherA}','${schoolA}','teacher_guide'),('${teacherA2}','${schoolA}','teacher_guide'),('${teacherB}','${schoolB}','teacher_guide');`)
for (const file of [
  '20261008_create_curriculum.sql',
  '20261008_create_classes.sql',
  '20261008_class_composition_order.sql',
])
  await db.exec(await readFile(new URL(`../../../supabase/migrations/${file}`, import.meta.url), 'utf8'))
await db.exec(`INSERT INTO curriculum_subjects(id,school_id,name) VALUES ('${subjectA}','${schoolA}','Science'),('${subjectB}','${schoolB}','Math');
INSERT INTO curriculum_plans(id,school_id,subject_id,title,source_type,units) VALUES ('${planA}','${schoolA}','${subjectA}','Plants','school_created','[{"title":"Seeds","goals":[],"resources":[]}]'),('${planB}','${schoolB}','${subjectB}','Math','existing','[]');
SET ROLE authenticated; SET test.user_id='${operatorA}';`)
const assignment = (plan_id = planA) => [
  {
    plan_id,
    approach: 'together',
    overrides: [
      {
        student_id: studentA,
        start_unit: 0,
        pace: 'Weekly',
        notes: 'Use concrete materials',
      },
    ],
  },
]
async function create({
  school = schoolA,
  name = 'Explorers',
  students = [studentA],
  teachers = [teacherA, teacherA2],
  assignments = assignment(),
} = {}) {
  return (
    await db.query(
      "INSERT INTO school_classes(school_id,name,grouping,student_ids,guide_ids,assignments) VALUES ($1,$2,'mixed_age',$3,$4,$5) RETURNING *",
      [school, name, students, teachers, JSON.stringify(assignments)],
    )
  ).rows[0]
}
let c
await test('schools default to one class and reject class counts outside the supported range', async () => {
  const row = (await db.query('SELECT setup_class_count FROM schools WHERE id=$1', [schoolA]))
    .rows[0]
  assert.equal(row.setup_class_count, 1)
  await db.exec('RESET ROLE')
  await assert.rejects(
    db.query('UPDATE schools SET setup_class_count=0 WHERE id=$1', [schoolA]),
    /schools_setup_class_count_check/,
  )
  await db.exec(`SET ROLE authenticated; SET test.user_id='${operatorA}'`)
})
await test('create/reload mixed-age class, two teachers, curriculum and override', async () => {
  c = await create()
  const loaded = (await db.query('SELECT * FROM school_classes WHERE id=$1', [c.id])).rows[0]
  assert.equal(loaded.name, 'Explorers')
  assert.equal(loaded.guide_ids.length, 2)
  assert.equal(loaded.assignments[0].snapshot.units[0].title, 'Seeds')
  assert.equal(loaded.assignments[0].overrides[0].start_unit, 0)
})
await test('school isolation for reads and writes', async () => {
  await db.exec(`SET test.user_id='${operatorB}'`)
  assert.equal((await db.query('SELECT * FROM school_classes')).rows.length, 0)
  assert.equal((await db.query('SELECT * FROM school_class_history')).rows.length, 0)
  assert.equal(
    (await db.query("UPDATE school_classes SET name='Intrusion' WHERE id=$1 RETURNING id", [c.id]))
      .rows.length,
    0,
  )
  await assert.rejects(create({ name: 'Intrusion', assignments: [] }), /row-level security/)
  await db.exec(`SET test.user_id='${operatorA}'`)
})
await test('reject cross-school student, teacher and curriculum references', async () => {
  await assert.rejects(
    create({ name: 'Bad students', students: [studentB], assignments: [] }),
    /People must belong/,
  )
  await assert.rejects(create({ name: 'Bad teachers', teachers: [teacherB] }), /People must belong/)
  await assert.rejects(
    create({ name: 'Bad plan', assignments: assignment(planB) }),
    /Invalid curriculum/,
  )
})
await test('require teachers and unique roster members', async () => {
  await assert.rejects(create({ name: 'No teacher', teachers: [] }), /Invalid class roster/)
  await assert.rejects(
    create({ name: 'Duplicate student', students: [studentA, studentA] }),
    /Invalid class roster/,
  )
})
await test('reject duplicate active names and subjects', async () => {
  await assert.rejects(create({ name: ' explorers ' }), /unique/)
  await assert.rejects(
    create({
      name: 'Duplicate subject',
      assignments: [...assignment(), ...assignment()],
    }),
    /Invalid curriculum/,
  )
})
await test('reject invalid approach and starting points outside roster/units', async () => {
  await assert.rejects(
    create({
      name: 'Bad approach',
      assignments: [{ ...assignment()[0], approach: 'magic' }],
    }),
    /Invalid curriculum/,
  )
  await assert.rejects(
    create({
      name: 'Bad unit',
      assignments: [
        {
          ...assignment()[0],
          overrides: [{ ...assignment()[0].overrides[0], start_unit: 1 }],
        },
      ],
    }),
    /Invalid learner/,
  )
  await assert.rejects(
    create({
      name: 'Bad learner',
      assignments: [
        {
          ...assignment()[0],
          overrides: [{ ...assignment()[0].overrides[0], student_id: studentB }],
        },
      ],
    }),
    /Invalid learner/,
  )
})
await test('curriculum snapshot cannot be forged and survives reusable plan edits', async () => {
  await db.query("UPDATE curriculum_plans SET units='[]' WHERE id=$1", [planA])
  await db.query('UPDATE school_classes SET assignments=$1 WHERE id=$2', [
    JSON.stringify([{ ...assignment()[0], snapshot: { units: [] } }]),
    c.id,
  ])
  const row = (await db.query('SELECT * FROM school_classes WHERE id=$1', [c.id])).rows[0]
  assert.equal(row.assignments[0].snapshot.units[0].title, 'Seeds')
  assert.equal(row.version, 2)
})
await test('stale edits do not overwrite saved changes', async () => {
  assert.equal(
    (
      await db.query(
        "UPDATE school_classes SET name='Stale' WHERE id=$1 AND version=1 RETURNING id",
        [c.id],
      )
    ).rows.length,
    0,
  )
})
await test('membership changes preserve immutable earlier roster and overrides', async () => {
  await db.query("UPDATE school_classes SET student_ids='{}',assignments='[]' WHERE id=$1", [c.id])
  const history = (
    await db.query('SELECT state FROM school_class_history WHERE class_id=$1 ORDER BY version', [
      c.id,
    ])
  ).rows
  assert.equal(history.length, 3)
  assert.deepEqual(history[0].state.student_ids, [studentA])
  assert.equal(history[0].state.assignments[0].overrides[0].notes, 'Use concrete materials')
  assert.deepEqual(history[2].state.student_ids, [])
  await assert.rejects(db.query('DELETE FROM school_class_history'), /permission denied/)
  await assert.rejects(db.query('DELETE FROM school_classes'), /permission denied/)
})
await test('archive retains history and allows reuse of class name', async () => {
  await db.query('UPDATE school_classes SET archived=true WHERE id=$1', [c.id])
  const next = await create({ assignments: [] })
  assert.notEqual(next.id, c.id)
  assert.equal(
    (await db.query('SELECT * FROM school_class_history WHERE class_id=$1', [c.id])).rows.length,
    4,
  )
})
await test('non-owner and anonymous access denied', async () => {
  await db.exec("SET test.user_id='cccccccc-cccc-4ccc-8ccc-cccccccccccc'")
  assert.equal((await db.query('SELECT * FROM school_classes')).rows.length, 0)
  await assert.rejects(create({ name: 'Nonowner', assignments: [] }), /row-level security/)
  await db.exec('RESET ROLE; SET ROLE anon')
  await assert.rejects(db.query('SELECT * FROM school_classes'), /permission denied/)
})
await db.close()
