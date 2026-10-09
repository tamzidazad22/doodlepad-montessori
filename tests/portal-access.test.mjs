import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript, fakeDatabase } from './helpers/load-typescript.mjs'
const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const { guideLearnerIds, studentClassView } = loadTypescript(path('src/lib/portal-model.ts'))
const studentA = 'student-a',
  studentB = 'student-b'
const classA = {
  id: 'class-a',
  school_id: 'school-a',
  name: 'Explorers',
  student_ids: [studentA, studentB],
  guide_ids: ['guide-a'],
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
        { student_id: studentA, start_unit: 0, pace: 'Weekly', notes: 'Private guide note' },
        { student_id: studentB, start_unit: 0, pace: 'Daily', notes: 'Other student private note' },
      ],
    },
  ],
}
const role = (user) => user?.app_metadata?.role || 'student'
const guide = { id: 'user-a', app_metadata: { role: 'teacher_guide' } }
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
    '@/lib/portal-model': { guideLearnerIds, studentClassView },
  })
test('student sees own starting point without roster, guide notes or other learner data', () => {
  const view = studentClassView(classA, studentA)
  assert.equal(view.subjects[0].pace, 'Weekly')
  const serialized = JSON.stringify(view)
  for (const secret of [studentB, 'Private guide note', 'Other student private note', 'guide-a'])
    assert.equal(serialized.includes(secret), false)
  assert.equal('overrides' in view.subjects[0], false)
})
test('archived classes and nonmembers have no student view', () => {
  assert.equal(studentClassView({ ...classA, archived: true }, studentA), null)
  assert.equal(studentClassView(classA, 'outsider'), null)
})
test('teacher learner scope excludes archived classes and deduplicates shared learners', () =>
  assert.deepEqual(
    guideLearnerIds([classA, classA, { ...classA, archived: true, student_ids: ['former'] }]),
    [studentA, studentB],
  ))
test('teacher class query enforces school, assigned guide and active class', async () => {
  const db = fakeDatabase({
    staff_members: [
      {
        id: 'guide-a',
        school_id: 'school-a',
        user_id: 'user-a',
        status: 'active',
        role: 'teacher_guide',
      },
    ],
    school_classes: [
      classA,
      { ...classA, id: 'other-guide', guide_ids: ['guide-b'] },
      { ...classA, id: 'other-school', school_id: 'school-b' },
      { ...classA, id: 'archived', archived: true },
    ],
  })
  const w = await loadServer(db).getGuideWorkspace(guide)
  assert.deepEqual(
    w.classes.map((c) => c.id),
    ['class-a'],
  )
  assert.deepEqual(w.studentIds, [studentA, studentB])
})
test('unlinked teacher cannot see classes even with a claimed school', async () => {
  const w = await loadServer(
    fakeDatabase({ staff_members: [], school_classes: [classA] }),
  ).getGuideWorkspace(guide)
  assert.deepEqual(w.classes, [])
})
test('non-teacher cannot call teacher workspace', async () =>
  await assert.rejects(
    loadServer(fakeDatabase({})).getGuideWorkspace({ app_metadata: { role: 'student' } }),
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
for (const [file, table, key] of [
  ['assignment-submissions', 'assignment_submissions', 'submissions'],
  ['quiz-attempts', 'quiz_attempts', 'attempts'],
]) {
  const setup = (teacherIds = [studentA], viewer = guide) => {
    const tables = {
      [table]: [
        { id: 'allowed', student_id: studentA, school_id: 'school-a', status: 'submitted' },
        { id: 'denied', student_id: studentB, school_id: 'school-a', status: 'submitted' },
        { id: 'foreign', student_id: studentA, school_id: 'school-b', status: 'submitted' },
      ],
      grades: [],
    }
    const db = fakeDatabase(tables)
    const route = loadTypescript(path(`src/app/api/${file}/route.ts`), {
      'next/server': {
        NextResponse: {
          json: (body, opts) => new Response(JSON.stringify(body), { status: opts?.status || 200 }),
        },
      },
      '@/lib/supabase/admin': { createAdminClient: () => db },
      '@/lib/supabase/server': {
        createClient: async () => ({ auth: { getUser: async () => ({ data: { user: viewer } }) } }),
      },
      '@/lib/auth/roles': { getUserRole: role },
      '@/lib/staff': { getSchoolIdForTeachingUser: async () => 'school-a' },
      '@/lib/student-portal': { getStudentProfile: async () => null },
      '@/lib/portal-server': { getTeachingLearnerIds: async () => teacherIds },
      '@/lib/learning': { recordMatchesGrade: () => true },
    })
    return { route, tables }
  }
  test(`${file}: real GET handler excludes unassigned learners and other schools`, async () => {
    const { route } = setup()
    assert.deepEqual(
      (await (await route.GET()).json())[key].map((r) => r.id),
      ['allowed'],
    )
  })
  test(`${file}: real PATCH handler cannot review unassigned learner`, async () => {
    const { route, tables } = setup()
    const response = await route.PATCH(
      new Request('https://example.org', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 'denied', status: 'returned', feedback: 'intrusion' }),
      }),
    )
    assert.notEqual(response.status, 200)
    assert.equal(tables[table][1].status, 'submitted')
    assert.equal(tables[table][1].feedback, undefined)
  })
  test(`${file}: teacher with no classes gets an empty review list`, async () => {
    const { route } = setup([])
    assert.deepEqual((await (await route.GET()).json())[key], [])
  })
  test(`${file}: operator retains school-wide review access`, async () => {
    const { route } = setup(null, { app_metadata: { role: 'operator' } })
    assert.deepEqual(
      (await (await route.GET()).json())[key].map((r) => r.id),
      ['allowed', 'denied'],
    )
  })
}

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
        ...guide,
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
  assert.equal(await getSchoolIdForTeachingUser(guide, 'teacher_guide'), null)
})

test('guide connection rejects a known school without an existing invitation', async () => {
  let metadataWrites = 0
  const db = fakeDatabase({
    schools: [{ id: 'school-a', name: 'School', operator_id: 'owner' }],
    staff_members: [],
  })
  db.auth = {
    admin: {
      updateUserById: async () => {
        metadataWrites++
        return { error: null }
      },
    },
  }
  const route = loadTypescript(path('src/app/api/guide-school-link/route.ts'), {
    'next/server': {
      NextResponse: {
        json: (body, opts) => new Response(JSON.stringify(body), { status: opts?.status || 200 }),
      },
    },
    '@/lib/supabase/server': {
      createClient: async () => ({
        auth: {
          getUser: async () => ({
            data: {
              user: { ...guide, email: 'guide@example.test', email_confirmed_at: '2026-01-01' },
            },
          }),
        },
      }),
    },
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/auth/roles': { getUserRole: role },
    '@/lib/staff': {
      findAuthUserByEmail: async () => ({ id: 'owner', app_metadata: { role: 'operator' } }),
    },
  })
  const result = await route.POST(
    new Request('https://example.org', {
      method: 'POST',
      body: JSON.stringify({ operatorEmail: 'owner@example.test' }),
    }),
  )
  assert.equal(result.status, 403)
  assert.equal(metadataWrites, 0)
})
