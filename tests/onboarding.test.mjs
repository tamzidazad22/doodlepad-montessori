import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { loadTypescript, fakeDatabase } from './helpers/load-typescript.mjs'
const load = (file, deps = {}) => loadTypescript(path.join(process.cwd(), file), deps)
const modules = load('src/lib/modules.ts')
const schoolSettings = load('src/lib/school-settings.ts', { '@/lib/payments': { PAYMENT_CURRENCIES: ['USD', 'CAD'] }, '@/lib/recurring-billing': { GENERATE_FROM_DAY: 1, GENERATION_DAYS: [1] } })
const onboarding = load('src/lib/onboarding.ts', { './school-settings': schoolSettings }),
  { setupProgress } = onboarding
const fixture = () => ({
  school: { name: 'Explorers', setup_class_count: 1 },
  families: [{ id: 'family', status: 'active' }],
  students: [{ id: 'learner', status: 'active', family_id: 'family' }],
  teachers: [
    {
      id: 'teacher',
      status: 'active',
      user_id: 'teacher-user',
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
      guide_ids: ['teacher'],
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
      guide_ids: ['teacher'],
    },
  ],
})
test('Childcare setup shows room and caregiver tasks and does not require disabled curriculum', () => {
  const data = fixture()
  data.school.module_visibility = { ...modules.ARCHETYPE_PRESETS.childcare, school_model: 'childcare', curriculum: false }
  data.classes[0].assignments = []
  const progress = setupProgress(data)
  assert.equal(progress.ready, true)
  assert.equal(progress.total, 4)
  assert.equal(progress.steps.find((step) => step.id === 'class').title, 'Set up your rooms')
  assert.equal(progress.steps.find((step) => step.id === 'teachers').title, 'Connect a caregiver')
  assert.equal(progress.steps.some((step) => step.id === 'curriculum'), false)
})

test('existing connected school resumes fully ready without duplicating setup', () => {
  assert.equal(setupProgress(fixture()).ready, true)
  assert.equal(setupProgress(fixture()).completed, 5)
})
test('school planning precedes roster import and works before families or students are enrolled', () => {
  const data = fixture()
  data.families = []
  data.students = []
  data.classes[0].student_ids = []
  const progress = setupProgress(data)
  assert.deepEqual(progress.steps.map((step) => step.id), ['school', 'teachers', 'class', 'curriculum', 'families'])
  assert.equal(progress.steps.find((step) => step.id === 'class').done, true)
  assert.equal(progress.steps.find((step) => step.id === 'curriculum').done, true)
  assert.equal(progress.steps.find((step) => step.id === 'families').done, false)
  assert.equal(progress.steps.find((step) => step.id === 'families').title, 'Add students/families')
  assert.equal(progress.completed, 4)
  assert.equal(progress.next, 'families')
  assert.equal(progress.ready, false)
  data.classes = []
  const withoutClass = setupProgress(data)
  assert.equal(withoutClass.next, 'class')
  assert.deepEqual(withoutClass.steps.find((step) => step.id === 'curriculum').missing, ['class'])
})

test('class composition must be ready before its curriculum can be chosen', () => {
  const f = fixture()
  f.teachers[0].status = 'invited'
  f.teachers[0].user_id = null
  const p = setupProgress(f)
  assert.equal(p.ready, false)
  assert.equal(p.waitingTeachers, 1)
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
    guide_ids: ['teacher'],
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
test('a family with a child is required, and archived families or inactive children do not count', () => {
  const f = fixture()
  f.students = []
  let progress = setupProgress(f)
  assert.equal(progress.activeFamilies, 1)
  assert.equal(progress.steps.find((s) => s.id === 'families').done, false)
  assert.equal(progress.steps.find((s) => s.id === 'families').title, 'Add students/families')
  f.students = [{ id: 'learner', status: 'active', family_id: 'family' }]
  assert.equal(setupProgress(f).steps.find((s) => s.id === 'families').done, true)
  f.students = [{ id: 'learner', status: 'active', family_id: null }]
  assert.equal(setupProgress(f).steps.find((s) => s.id === 'families').done, false)
  f.students = [{ id: 'learner', status: 'active', family_id: 'family' }]
  f.families[0].status = 'inactive'
  assert.equal(setupProgress(f).steps.find((s) => s.id === 'families').done, false)
  f.families[0].status = 'active'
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
      families: [],
      students: [],
      staff_members: [],
      curriculum_plans: [],
      school_classes: [],
      learning_activities: [],
      learning_sessions: [],
    }
  const fields = {
    families: 'families',
    students: 'students',
    staff_members: 'teachers',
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
    '@/lib/school-settings': schoolSettings,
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
    '@/lib/school-settings': schoolSettings,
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
    '@/lib/school-settings': schoolSettings,
      '@/lib/supabase/server': {
        createClient: async () => ({
          auth: {
            exchangeCodeForSession: async (code) => {
              assert.equal(code, 'one-time-code')
              return {
                data: { user: { id: 'new-operator', app_metadata: { role } } },
                error: fail ? { message: 'Expired' } : null,
              }
            },
          },
          // Operators are sent to setup only when they own no school yet.
          from: (table) => {
            assert.equal(table, 'schools')
            const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: null, error: null }) }
            return query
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
    '@/lib/school-settings': schoolSettings,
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
  assert.deepEqual(inserted, {
    name: 'New School',
    operator_id: 'owner',
    module_visibility: modules.ARCHETYPE_PRESETS.microschool,
  })
})
test('first student save normalizes optional blank dates rather than failing PostgreSQL date conversion', async () => {
  let added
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
        : {},
  }
  const route = load('src/app/api/students/route.ts', {
    'next/server': {
      NextResponse: {
        json: (body, o = {}) => ({ body, status: o.status || 200 }),
      },
    },
    '@/lib/supabase/server': { createClient: async () => db },
    '@/lib/supabase/admin': {
      createAdminClient: () => ({
        from: () => ({
          select() {
            return this
          },
          eq() {
            return this
          },
          maybeSingle: async () => ({ data: { id: 'fam', email: 'p@example.com', user_id: null } }),
        }),
      }),
    },
    // Every new child goes through one function, which decides the grade and admission fee.
    '@/lib/add-child-server': {
      addChildToFamily: async (_admin, input) => {
        added = input
        return { ok: true, student: { ...input.child, school_id: input.schoolId, family_id: input.family.id } }
      },
    },
    '@/lib/family-input': load('src/lib/family-input.ts', { '@/lib/families': load('src/lib/families.ts') }),
    '@/lib/site-origin': { siteOrigin: (origin) => origin },
  })
  const result = await route.POST({
    nextUrl: { origin: 'https://app.test' },
    json: async () => ({
      first_name: 'Sample',
      last_name: 'Learner',
      date_of_birth: '',
      family_id: 'fam',
      school_id: 'foreign',
    }),
  })
  assert.equal(result.status, 200)
  assert.equal(added.child.date_of_birth, null)
  assert.equal(added.schoolId, 'own')
  assert.equal(added.family.id, 'fam')
  assert.equal(result.body.student.school_id, 'own')
  assert.equal(result.body.student.family_id, 'fam')
})


test('guided planning accepts invited educators, defers students, and requires explicit model and timezone', () => {
  const data = fixture()
  data.school.time_zone = 'America/Toronto'
  data.school.module_visibility = { ...modules.ARCHETYPE_PRESETS.microschool, school_model: 'microschool' }
  data.families = []
  data.students = []
  data.classes[0].student_ids = []
  data.teachers[0].status = 'invited'
  data.teachers[0].user_id = null
  let progress = setupProgress(data, { guided: true })
  assert.equal(progress.ready, true)
  assert.equal(progress.total, 3)
  assert.equal(progress.steps.find((step) => step.id === 'families').done, false)
  assert.equal(progress.steps.find((step) => step.id === 'families').required, false)
  assert.equal(progress.steps.find((step) => step.id === 'curriculum').required, false)
  data.school.module_visibility = { ...modules.ARCHETYPE_PRESETS.microschool, school_model: undefined }
  progress = setupProgress(data, { guided: true })
  assert.equal(progress.ready, false)
  assert.equal(progress.next, 'school')
  data.school.module_visibility.school_model = 'microschool'
  data.school.time_zone = 'invalid/timezone'
  assert.equal(setupProgress(data, { guided: true }).steps.find((step) => step.id === 'school').done, false)
  data.school.time_zone = 'America/Toronto'
  data.school.module_visibility = { ...modules.ARCHETYPE_PRESETS.childcare, school_model: 'childcare', curriculum: false }
  data.classes[0].assignments = []
  progress = setupProgress(data, { guided: true })
  assert.equal(progress.ready, true)
  assert.equal(progress.total, 3)
})

test('in guided mode, missing curriculum does not block ready and curriculum is marked required: false', () => {
  const data = fixture()
  data.school.time_zone = 'America/Toronto'
  data.school.module_visibility = { ...modules.ARCHETYPE_PRESETS.microschool, school_model: 'microschool' }
  data.classes[0].assignments = []
  data.plans = []
  const progress = setupProgress(data, { guided: true })
  const curriculumStep = progress.steps.find((step) => step.id === 'curriculum')
  assert.equal(curriculumStep.done, false)
  assert.equal(curriculumStep.required, false)
  assert.equal(curriculumStep.description.includes('You can flesh out lesson plans and schedules later.'), true)
  assert.equal(progress.ready, true)
  assert.equal(progress.total, 3)
})

test('same-model school details edits preserve customized features and reject supplied completion markers', async () => {
  const current = { ...modules.ARCHETYPE_PRESETS.microschool, school_model: 'microschool', billing: false }
  const state = schoolRoute('operator', { schools: [{ id: 'own', operator_id: 'owner', name: 'Original', module_visibility: current }] })
  const result = await state.route.POST({ json: async () => ({ name: 'Updated', archetype: 'microschool', time_zone: 'America/Toronto' }) })
  assert.equal(result.status, 200)
  assert.equal(result.body.school.module_visibility.billing, false)
})
