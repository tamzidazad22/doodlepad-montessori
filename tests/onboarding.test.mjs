import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { loadTypescript, fakeDatabase } from './helpers/load-typescript.mjs'
const load = (file, deps = {}) => loadTypescript(path.join(process.cwd(), file), deps)
const onboarding = load('src/lib/onboarding.ts'),
  { setupProgress } = onboarding
const fixture = () => ({
  school: { name: 'Explorers', setup_class_count: 1 },
  students: [
    {
      id: 'learner',
      status: 'active',
      student_email: 'learner@example.test',
      parent_email: 'family@example.test',
    },
  ],
  guides: [
    {
      id: 'guide',
      status: 'active',
      user_id: 'guide-user',
      role: 'teacher_guide',
    },
  ],
  plans: [{ id: 'plan', units: [{ title: 'Seeds' }] }],
  classes: [
    {
      id: 'class',
      name: 'Class 1',
      archived: false,
      grouping: 'mixed_age',
      student_ids: ['learner'],
      guide_ids: ['guide'],
      assignments: [{ plan_id: 'plan', snapshot: { units: [{ title: 'Seeds' }] } }],
    },
  ],
  activities: [
    {
      id: 'activity',
      archived: false,
      plan_id: 'plan',
      unit_index: 0,
      unit_title: 'Seeds',
    },
  ],
  sessions: [
    {
      class_id: 'class',
      activity_id: 'activity',
      status: 'planned',
      student_ids: ['learner'],
      guide_ids: ['guide'],
    },
  ],
})
test('existing connected school resumes fully ready without duplicating setup', () => {
  assert.equal(setupProgress(fixture()).ready, true)
  assert.equal(setupProgress(fixture()).completed, 5)
})
test('class composition must be ready before its curriculum can be chosen', () => {
  const f = fixture()
  f.guides[0].status = 'invited'
  f.guides[0].user_id = null
  const p = setupProgress(f)
  assert.equal(p.ready, false)
  assert.equal(p.waitingGuides, 1)
  assert.equal(p.steps.find((s) => s.id === 'class').done, false)
  assert.deepEqual(p.steps.find((s) => s.id === 'curriculum').missing, ['class'])
  assert.equal(p.steps.find((s) => s.id === 'session'), undefined)
})
test('class count and composition determine when class and curriculum setup are complete', () => {
  const f = fixture()
  f.school.setup_class_count = 2
  let p = setupProgress(f)
  assert.equal(p.steps.find((s) => s.id === 'class').done, false)
  f.classes.push({
    id: 'class-2',
    name: 'Class 2',
    archived: false,
    grouping: 'same_age',
    student_ids: ['learner'],
    guide_ids: ['guide'],
    assignments: [],
  })
  p = setupProgress(f)
  assert.equal(p.steps.find((s) => s.id === 'class').done, true)
  assert.equal(p.steps.find((s) => s.id === 'curriculum').done, false)
  assert.deepEqual(p.classesNeedingCurriculum, [{ id: 'class-2', name: 'Class 2' }])
  f.classes[1].assignments = [{ plan_id: 'plan', snapshot: { units: [{ title: 'Seeds' }] } }]
  assert.equal(setupProgress(f).steps.find((s) => s.id === 'curriculum').done, true)
})
test('an unspecified age grouping does not complete class composition', () => {
  const f = fixture()
  f.classes[0].grouping = 'unspecified'
  const p = setupProgress(f)
  assert.equal(p.steps.find((s) => s.id === 'class').done, false)
  assert.equal(p.steps.find((s) => s.id === 'curriculum').done, false)
})
test('student and parent email linkage is required, inactive people do not satisfy setup', () => {
  const f = fixture()
  f.students[0].parent_email = ''
  let progress = setupProgress(f)
  assert.equal(progress.activeStudents, 1)
  assert.equal(progress.missingEmails, 1)
  assert.equal(progress.missingStudentEmails, 0)
  assert.equal(progress.missingParentEmails, 1)
  assert.equal(progress.steps.find((s) => s.id === 'students').done, false)
  assert.equal(
    progress.steps.find((s) => s.id === 'students').title,
    'Connect student and family emails',
  )
  f.students[0].student_email = ''
  progress = setupProgress(f)
  assert.equal(progress.missingStudentEmails, 1)
  assert.equal(progress.missingParentEmails, 1)
  f.students[0].parent_email = 'family@example.test'
  f.students[0].student_email = 'learner@example.test'
  f.students[0].status = 'inactive'
  assert.equal(setupProgress(f).ready, false)
})
test('unrelated classes or missing assignments do not satisfy curriculum setup', () => {
  const f = fixture()
  f.classes[0].assignments = []
  assert.equal(setupProgress(f).steps.find((s) => s.id === 'curriculum').done, false)
})
test('archived classes and missing curriculum units cannot falsely mark ready', () => {
  for (const mutate of [
    (f) => (f.classes[0].archived = true),
    (f) => (f.plans[0].units = []),
    (f) => (f.classes[0].assignments[0].snapshot = { units: [] }),
    (f) => (f.classes[0].assignments = []),
  ]) {
    const f = fixture()
    mutate(f)
    assert.equal(setupProgress(f).ready, false)
  }
})
test('setup loader scopes every table to the authenticated operator school', async () => {
  const f = fixture(),
    tables = {
      schools: [
        { id: 'own', operator_id: 'owner', name: 'Own' },
        { id: 'foreign', operator_id: 'other', name: 'Foreign' },
      ],
      students: [],
      staff_members: [],
      curriculum_plans: [],
      school_classes: [],
      learning_activities: [],
      learning_sessions: [],
    }
  const fields = {
    students: 'students',
    staff_members: 'guides',
    curriculum_plans: 'plans',
    school_classes: 'classes',
    learning_activities: 'activities',
    learning_sessions: 'sessions',
  }
  for (const [table, field] of Object.entries(fields))
    tables[table] = f[field].map((row) => ({ ...row, school_id: 'foreign' }))
  const db = fakeDatabase(tables)
  const { loadSetup } = load('src/lib/onboarding-server.ts', {
    'server-only': {},
    '@/lib/supabase/admin': { createAdminClient: () => db },
    './onboarding': onboarding,
  })
  const result = await loadSetup('owner')
  assert.equal(result.progress.completed, 1)
  assert.equal(result.school.id, 'own')
  assert.equal((await loadSetup('unknown')).progress.completed, 0)
})
const roles = load('src/lib/auth/roles.ts')
function schoolRoute(
  role,
  tables = {
    schools: [
      {
        id: 'own',
        operator_id: 'owner',
        name: 'Original',
        module_visibility: { billing: false },
      },
    ],
  },
) {
  const db = fakeDatabase(tables)
  const deps = {
    'next/server': {
      NextResponse: {
        json: (body, o = {}) => ({ body, status: o.status || 200 }),
      },
    },
    '@/lib/auth/roles': roles,
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/supabase/server': {
      createClient: async () => ({
        auth: {
          getUser: async () => ({
            data: {
              user: role ? { id: 'owner', app_metadata: { role } } : null,
            },
          }),
        },
      }),
    },
  }
  return {
    tables,
    route: load('src/app/api/onboarding/school/route.ts', deps),
  }
}
test('school setup denies unauthenticated and non-operator accounts', async () => {
  for (const [role, status] of [
    [null, 401],
    ['parent', 403],
    ['student', 403],
    ['teacher_guide', 403],
  ])
    assert.equal(
      (
        await schoolRoute(role).route.POST({
          json: async () => ({ name: 'School' }),
        })
      ).status,
      status,
    )
})
test('school setup updates only owned school name, ignoring spoofed identity and settings', async () => {
  const { route, tables } = schoolRoute('operator')
  const result = await route.POST({
    json: async () => ({
      name: 'Renamed',
      operator_id: 'other',
      id: 'foreign',
      module_visibility: { billing: true },
    }),
  })
  assert.equal(result.status, 200)
  assert.equal(tables.schools[0].name, 'Renamed')
  assert.equal(tables.schools[0].operator_id, 'owner')
  assert.deepEqual(tables.schools[0].module_visibility, { billing: false })
  assert.equal((await route.POST({ json: async () => ({ name: ' ' }) })).status, 400)
})
function classCountRoute(
  role,
  tables = {
    schools: [{ id: 'own', operator_id: 'owner', setup_class_count: 1 }],
  },
) {
  const db = fakeDatabase(tables)
  const deps = {
    'next/server': {
      NextResponse: {
        json: (body, o = {}) => ({ body, status: o.status || 200 }),
      },
    },
    '@/lib/auth/roles': roles,
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/supabase/server': {
      createClient: async () => ({
        auth: {
          getUser: async () => ({
            data: {
              user: role ? { id: 'owner', app_metadata: { role } } : null,
            },
          }),
        },
      }),
    },
  }
  return {
    tables,
    route: load('src/app/api/onboarding/classes/route.ts', deps),
  }
}
test('class count setup is operator-only, bounded and scoped to the owned school', async () => {
  for (const [role, status] of [
    [null, 401],
    ['parent', 403],
    ['student', 403],
    ['teacher_guide', 403],
  ])
    assert.equal(
      (
        await classCountRoute(role).route.POST({
          json: async () => ({ count: 3 }),
        })
      ).status,
      status,
    )
  const { route, tables } = classCountRoute('operator')
  assert.equal(
    (
      await route.POST({
        json: async () => ({ count: 3, operator_id: 'other' }),
      })
    ).status,
    200,
  )
  assert.equal(tables.schools[0].setup_class_count, 3)
  assert.equal((await route.POST({ json: async () => ({ count: 0 }) })).status, 400)
  assert.equal((await route.POST({ json: async () => ({ count: 51 }) })).status, 400)
})
test('confirmation callback exchanges the code and routes operators into setup, with a safe failure destination', async () => {
  for (const [role, fail, expected] of [
    ['operator', false, '/getting-started'],
    ['parent', false, '/parents'],
    ['student', false, '/student-home'],
    ['student', true, '/login?confirmation=failed'],
  ]) {
    const route = load('src/app/auth/callback/route.ts', {
      'next/server': { NextResponse: { redirect: (url) => String(url) } },
      '@/lib/auth/roles': roles,
      '@/lib/guide-invite': { linkGuideToInvite: async () => ({ ok: true }) },
      '@/lib/supabase/server': {
        createClient: async () => ({
          auth: {
            exchangeCodeForSession: async (code) => {
              assert.equal(code, 'one-time-code')
              return {
                data: { user: { app_metadata: { role } } },
                error: fail ? { message: 'Expired' } : null,
              }
            },
          },
        }),
      },
    })
    const result = await route.GET({
      url: 'https://school.example.test/auth/callback?code=one-time-code&next=https://evil.example.test',
      nextUrl: new URL('https://school.example.test/auth/callback?code=one-time-code'),
    })
    assert.equal(result, 'https://school.example.test' + expected)
  }
})
test('confirmation callback connects an invited guide to their school before opening the guide home', async () => {
  const linked = []
  const route = load('src/app/auth/callback/route.ts', {
    'next/server': { NextResponse: { redirect: (url) => String(url) } },
    '@/lib/auth/roles': roles,
    '@/lib/guide-invite': {
      linkGuideToInvite: async (user, inviteId) => {
        linked.push([user.id, inviteId])
        throw new Error('link failed')
      },
    },
    '@/lib/supabase/server': {
      createClient: async () => ({
        auth: {
          exchangeCodeForSession: async () => ({
            data: {
              user: { id: 'guide-1', user_metadata: { role: 'teacher_guide', staff_invite_id: 'invite-1' } },
            },
            error: null,
          }),
        },
      }),
    },
  })
  const result = await route.GET({
    url: 'https://school.example.test/auth/callback?code=c',
    nextUrl: new URL('https://school.example.test/auth/callback?code=c'),
  })
  assert.deepEqual(linked, [['guide-1', 'invite-1']])
  // A failed link never blocks sign-in; the guide home offers the manual connection form.
  assert.equal(result, 'https://school.example.test/guide-home')
})
test('first school creation derives its owner from the session, never the submitted body', async () => {
  let inserted
  const db = {
    from: () => ({
      select() {
        return this
      },
      eq() {
        return this
      },
      maybeSingle: async () => ({ data: null, error: null }),
      insert(row) {
        inserted = row
        return {
          select: () => ({
            single: async () => ({ data: { id: 'new', ...row }, error: null }),
          }),
        }
      },
    }),
  }
  const route = load('src/app/api/onboarding/school/route.ts', {
    'next/server': {
      NextResponse: {
        json: (body, o = {}) => ({ body, status: o.status || 200 }),
      },
    },
    '@/lib/auth/roles': roles,
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/supabase/server': {
      createClient: async () => ({
        auth: {
          getUser: async () => ({
            data: { user: { id: 'owner', app_metadata: { role: 'operator' } } },
          }),
        },
      }),
    },
  })
  assert.equal(
    (
      await route.POST({
        json: async () => ({ name: 'New School', operator_id: 'foreign' }),
      })
    ).status,
    200,
  )
  assert.deepEqual(inserted, { name: 'New School', operator_id: 'owner' })
})
test('first student save normalizes optional blank dates rather than failing PostgreSQL date conversion', async () => {
  let inserted
  const db = {
    auth: { getUser: async () => ({ data: { user: { id: 'owner' } } }) },
    from: (table) =>
      table === 'schools'
        ? {
            select() {
              return this
            },
            eq() {
              return this
            },
            single: async () => ({ data: { id: 'own' } }),
          }
        : {
            insert(row) {
              inserted = row
              return {
                select: () => ({
                  single: async () => ({ data: row, error: null }),
                }),
              }
            },
          },
  }
  const route = load('src/app/api/students/route.ts', {
    'next/server': {
      NextResponse: {
        json: (body, o = {}) => ({ body, status: o.status || 200 }),
      },
    },
    '@/lib/supabase/server': { createClient: async () => db },
  })
  const result = await route.POST({
    json: async () => ({
      first_name: 'Sample',
      last_name: 'Learner',
      date_of_birth: '',
      student_email: ' Student@Example.test ',
      parent_email: 'parent@example.test',
      school_id: 'foreign',
    }),
  })
  assert.equal(result.status, 200)
  assert.equal(inserted.date_of_birth, null)
  assert.equal(inserted.school_id, 'own')
  assert.equal(inserted.student_email, 'student@example.test')
})
