import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript, fakeDatabase } from './helpers/load-typescript.mjs'
const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const { teacherLearnerIds, studentClassView } = loadTypescript(path('src/lib/portal-model.ts'))
const studentA = 'student-a',
  studentB = 'student-b'
const classA = {
  id: 'class-a',
  school_id: 'school-a',
  name: 'Explorers',
  student_ids: [studentA, studentB],
  guide_ids: ['teacher-a'],
  archived: false,
  assignments: [
    {
      plan_id: 'plan',
      approach: 'individual',
      snapshot: {
        title: 'Plants',
        goals: ['Observe'],
        units: [{ title: 'Seeds', goals: [], resources: [] }],
      },
      overrides: [
        { student_id: studentA, start_unit: 0, pace: 'Weekly', notes: 'Private teacher note' },
        { student_id: studentB, start_unit: 0, pace: 'Daily', notes: 'Other student private note' },
      ],
    },
  ],
}
const role = (user) => user?.app_metadata?.role || 'student'
const teacher = { id: 'user-a', app_metadata: { role: 'teacher_guide' } }
const loadServer = (
  db,
  userSchool = 'school-a',
  student = { id: studentA, school_id: 'school-a' },
) =>
  loadTypescript(path('src/lib/portal-server.ts'), {
    'server-only': {},
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/auth/roles': { getUserRole: role },
    '@/lib/staff': { getSchoolIdForTeachingUser: async () => userSchool },
    '@/lib/student-portal': { getStudentProfile: async () => student },
    '@/lib/portal-model': { teacherLearnerIds, studentClassView },
  })
test('student sees own starting point without roster, teacher notes or other learner data', () => {
  const view = studentClassView(classA, studentA)
  assert.equal(view.subjects[0].pace, 'Weekly')
  const serialized = JSON.stringify(view)
  for (const secret of [studentB, 'Private teacher note', 'Other student private note', 'teacher-a'])
    assert.equal(serialized.includes(secret), false)
  assert.equal('overrides' in view.subjects[0], false)
})
test('archived classes and nonmembers have no student view', () => {
  assert.equal(studentClassView({ ...classA, archived: true }, studentA), null)
  assert.equal(studentClassView(classA, 'outsider'), null)
})
test('teacher learner scope excludes archived classes and deduplicates shared learners', () =>
  assert.deepEqual(
    teacherLearnerIds([classA, classA, { ...classA, archived: true, student_ids: ['former'] }]),
    [studentA, studentB],
  ))
test('teacher class query enforces school, assigned teacher and active class', async () => {
  const db = fakeDatabase({
    staff_members: [
      {
        id: 'teacher-a',
        school_id: 'school-a',
        user_id: 'user-a',
        status: 'active',
        role: 'teacher_guide',
      },
    ],
    school_classes: [
      classA,
      { ...classA, id: 'other-teacher', guide_ids: ['teacher-b'] },
      { ...classA, id: 'other-school', school_id: 'school-b' },
      { ...classA, id: 'archived', archived: true },
    ],
  })
  const w = await loadServer(db).getTeacherWorkspace(teacher)
  assert.deepEqual(
    w.classes.map((c) => c.id),
    ['class-a'],
  )
  assert.deepEqual(w.studentIds, [studentA, studentB])
})
test('unlinked teacher cannot see classes even with a claimed school', async () => {
  const w = await loadServer(
    fakeDatabase({ staff_members: [], school_classes: [classA] }),
  ).getTeacherWorkspace(teacher)
  assert.deepEqual(w.classes, [])
})
test('non-teacher cannot call teacher workspace', async () =>
  await assert.rejects(
    loadServer(fakeDatabase({})).getTeacherWorkspace({ app_metadata: { role: 'student' } }),
    /Teacher account/,
  ))
test('student query filters own membership and school before projection', async () => {
  const db = fakeDatabase({
    school_classes: [
      classA,
      { ...classA, id: 'other-school', school_id: 'school-b' },
      { ...classA, id: 'other-roster', student_ids: [studentB] },
    ],
  })
  const w = await loadServer(db).getStudentClassWorkspace({ app_metadata: { role: 'student' } })
  assert.deepEqual(
    w.classes.map((c) => c.id),
    ['class-a'],
  )
})
test('teacher school comes from staff membership rather than editable metadata', async () => {
  const db = fakeDatabase({
    staff_members: [
      { school_id: 'school-a', user_id: 'user-a', status: 'active', role: 'teacher_guide' },
    ],
  })
  const { getSchoolIdForTeachingUser } = loadTypescript(path('src/lib/staff.ts'), {
    '@/lib/supabase/admin': { createAdminClient: () => db },
  })
  assert.equal(
    await getSchoolIdForTeachingUser(
      {
        ...teacher,
        user_metadata: { school_id: 'school-b' },
        app_metadata: { role: 'teacher_guide', school_id: 'school-b' },
      },
      'teacher_guide',
    ),
    'school-a',
  )
  assert.equal(
    await getSchoolIdForTeachingUser(
      { id: 'outsider', app_metadata: { school_id: 'school-a' } },
      'teacher_guide',
    ),
    null,
  )
})
test('inactive staff identity cannot retrieve a school', async () => {
  const db = fakeDatabase({
    staff_members: [
      { school_id: 'school-a', user_id: 'user-a', status: 'inactive', role: 'teacher_guide' },
    ],
  })
  const { getSchoolIdForTeachingUser } = loadTypescript(path('src/lib/staff.ts'), {
    '@/lib/supabase/admin': { createAdminClient: () => db },
  })
  assert.equal(await getSchoolIdForTeachingUser(teacher, 'teacher_guide'), null)
})

