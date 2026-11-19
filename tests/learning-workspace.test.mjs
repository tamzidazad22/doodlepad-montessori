import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { loadTypescript, fakeDatabase } from './helpers/load-typescript.mjs'

const root = process.cwd()
const load = (file, deps = {}) => loadTypescript(path.join(root, file), deps)

const curriculum = load('src/lib/curriculum.ts')
const workflow = load('src/lib/learning-workflow.ts', { './curriculum': curriculum })

const id = (n) => `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`

test('generateClassScheduleDrafts creates weekly sessions based on subject cadence with decoupled activity_id', () => {
  const cls = {
    id: id(100),
    name: 'Primary Cohort A',
    student_ids: [id(1), id(2)],
    guide_ids: [id(10)],
    custom_subjects: [
      {
        id: 'sub-math',
        name: 'Mathematics',
        session_cadence: 'twice_weekly',
        sessions_per_week: 2,
        preferred_days: ['tuesday', 'thursday'],
        default_time: '09:00',
        duration_minutes: 45,
        guide_id: null,
      },
      {
        id: 'sub-sci',
        name: 'Science Workshop',
        session_cadence: 'once_weekly',
        sessions_per_week: 1,
        preferred_days: ['friday'],
        default_time: '13:30',
        duration_minutes: 60,
        guide_id: id(20), // Dedicated subject educator
      },
      {
        id: 'sub-art',
        name: 'Art Studio',
        // Incomplete cadence - should be skipped cleanly
        session_cadence: 'once_weekly',
        preferred_days: [],
        default_time: '',
      },
    ],
  }

  // Week starting Monday Oct 5, 2026:
  // Mon: Oct 5, Tue: Oct 6, Wed: Oct 7, Thu: Oct 8, Fri: Oct 9
  const drafts = workflow.generateClassScheduleDrafts({
    cls,
    schoolId: id(999),
    weekDate: '2026-10-05',
    timeZone: 'America/Toronto',
    existingSessions: [],
  })

  assert.equal(drafts.length, 3, 'Should generate 2 math sessions and 1 science session')

  // Tue Oct 6: Mathematics at 09:00 EDT (13:00 UTC)
  const mathTue = drafts.find(
    (d) => d.custom_topic === 'Mathematics' && d.starts_at === '2026-10-06T13:00:00.000Z',
  )
  assert.ok(mathTue, 'Tuesday Math session generated')
  assert.equal(mathTue.title, 'Mathematics')
  assert.equal(mathTue.activity_id, null, 'Activity is late-bound, activity_id must be null')
  assert.equal(mathTue.ends_at, '2026-10-06T13:45:00.000Z', '45 minute duration')
  assert.deepEqual(mathTue.guide_ids, [id(10)], 'Inherits class educators when subject guide is null')
  assert.deepEqual(mathTue.student_ids, [id(1), id(2)])
  assert.equal(mathTue.status, 'planned')

  // Thu Oct 8: Mathematics at 09:00 EDT (13:00 UTC)
  const mathThu = drafts.find(
    (d) => d.custom_topic === 'Mathematics' && d.starts_at === '2026-10-08T13:00:00.000Z',
  )
  assert.ok(mathThu, 'Thursday Math session generated')
  assert.equal(mathThu.ends_at, '2026-10-08T13:45:00.000Z')

  // Fri Oct 9: Science at 13:30 EDT (17:30 UTC), 60 min duration
  const sciFri = drafts.find((d) => d.custom_topic === 'Science Workshop')
  assert.ok(sciFri, 'Friday Science session generated')
  assert.equal(sciFri.starts_at, '2026-10-09T17:30:00.000Z')
  assert.equal(sciFri.ends_at, '2026-10-09T18:30:00.000Z', '60 minute duration')
  assert.deepEqual(sciFri.guide_ids, [id(20)], 'Uses dedicated subject educator')
  assert.equal(sciFri.activity_id, null)
})

test('generateClassScheduleDrafts deduplicates against existing sessions on calendar', () => {
  const cls = {
    id: id(100),
    name: 'Primary Cohort A',
    student_ids: [id(1)],
    guide_ids: [id(10)],
    custom_subjects: [
      {
        id: 'sub-math',
        name: 'Mathematics',
        session_cadence: 'twice_weekly',
        preferred_days: ['tuesday', 'thursday'],
        default_time: '09:00',
        duration_minutes: 45,
      },
    ],
  }

  // Suppose Tuesday session was already generated or planned
  const existing = [
    {
      class_id: id(100),
      starts_at: '2026-10-06T13:00:00.000Z',
      title: 'Mathematics',
    },
  ]

  const drafts = workflow.generateClassScheduleDrafts({
    cls,
    schoolId: id(999),
    weekDate: '2026-10-05',
    timeZone: 'America/Toronto',
    existingSessions: existing,
  })

  assert.equal(drafts.length, 1, 'Only Thursday session should be generated')
  assert.equal(drafts[0].starts_at, '2026-10-08T13:00:00.000Z')
})

test('generateClassScheduleDrafts enforces student and teacher presence', () => {
  const base = {
    id: id(100),
    name: 'Incomplete Cohort',
    custom_subjects: [
      {
        name: 'Math',
        preferred_days: ['monday'],
        default_time: '10:00',
      },
    ],
  }

  assert.throws(
    () =>
      workflow.generateClassScheduleDrafts({
        cls: { ...base, student_ids: [], guide_ids: [id(10)] },
        schoolId: id(999),
      }),
    /at least one enrolled student/i,
  )

  // missing student_ids on cls
  assert.throws(
    () =>
      workflow.generateClassScheduleDrafts({
        cls: { ...base, guide_ids: [id(10)] },
        schoolId: id(999),
      }),
    /at least one enrolled student/i,
  )

  // object argument with classItem and missing/empty student_ids
  assert.throws(
    () =>
      workflow.generateClassScheduleDrafts({
        classItem: { ...base, student_ids: [], guide_ids: [id(10)] },
      }),
    /at least one enrolled student/i,
  )
  assert.throws(
    () =>
      workflow.generateClassScheduleDrafts({
        classItem: { ...base, guide_ids: [id(10)] },
      }),
    /at least one enrolled student/i,
  )

  // positional argument with missing/empty student_ids
  assert.throws(
    () =>
      workflow.generateClassScheduleDrafts(
        { ...base, student_ids: [], guide_ids: [id(10)] },
        '2026-10-05',
        'America/Toronto',
        [],
      ),
    /at least one enrolled student/i,
  )
  assert.throws(
    () =>
      workflow.generateClassScheduleDrafts(
        { ...base, guide_ids: [id(10)] },
        '2026-10-05',
        'America/Toronto',
        [],
      ),
    /at least one enrolled student/i,
  )

  // missing / undefined classItem
  assert.throws(
    () => workflow.generateClassScheduleDrafts({}),
    /at least one enrolled student/i,
  )
  assert.throws(
    () => workflow.generateClassScheduleDrafts(undefined),
    /at least one enrolled student/i,
  )

  // positional and object calls with valid classItem
  const validCohort = {
    ...base,
    student_ids: [id(1)],
    guide_ids: [id(10)],
  }
  const posDrafts = workflow.generateClassScheduleDrafts(
    validCohort,
    '2026-10-05',
    'America/Toronto',
    [],
  )
  assert.equal(posDrafts.length, 1)
  assert.equal(posDrafts[0].title, 'Math')

  const objDrafts = workflow.generateClassScheduleDrafts({
    classItem: validCohort,
    weekOf: '2026-10-05',
    timeZone: 'America/Toronto',
    existingSessions: [],
  })
  assert.equal(objDrafts.length, 1)
  assert.equal(objDrafts[0].title, 'Math')

  assert.throws(
    () =>
      workflow.generateClassScheduleDrafts({
        cls: { ...base, student_ids: [id(1)], guide_ids: [] },
        schoolId: id(999),
      }),
    /at least one educator/i,
  )
})

test('validateSession allows standalone sessions with null activity_id and custom topic', () => {
  const validStandalone = workflow.validateSession({
    class_id: id(100),
    activity_id: null,
    title: 'Literacy Circle',
    custom_topic: 'Literacy Circle',
    materials: 'Whiteboard & markers',
    student_ids: [id(1)],
    guide_ids: [id(10)],
    starts_at: '2026-10-06T13:00:00.000Z',
    ends_at: '2026-10-06T13:45:00.000Z',
    timezone: 'America/Toronto',
    status: 'planned',
  })

  assert.equal(validStandalone.activity_id, null)
  assert.equal(validStandalone.title, 'Literacy Circle')
  assert.equal(validStandalone.custom_topic, 'Literacy Circle')
  assert.equal(validStandalone.materials, 'Whiteboard & markers')

  // Fails if both activity_id AND title/topic are missing
  assert.throws(
    () =>
      workflow.validateSession({
        class_id: id(100),
        activity_id: null,
        title: '',
        custom_topic: '',
        student_ids: [id(1)],
        guide_ids: [id(10)],
        starts_at: '2026-10-06T13:00:00.000Z',
        ends_at: '2026-10-06T13:45:00.000Z',
        timezone: 'America/Toronto',
        status: 'planned',
      }),
    /topic or activity/i,
  )
})

test('API POST generate_class_schedule generates weekly sessions on calendar', async () => {
  const school = id(10)
  const clsId = id(12)
  const student = id(4)
  const teacher = id(3)

  const cls = {
    id: clsId,
    school_id: school,
    name: 'Cohort Alpha',
    student_ids: [student],
    guide_ids: [teacher],
    assignments: [],
    custom_subjects: [
      {
        id: 'sub-math',
        name: 'Mathematics',
        session_cadence: 'twice_weekly',
        sessions_per_week: 2,
        preferred_days: ['monday', 'wednesday'],
        default_time: '10:00',
        duration_minutes: 50,
      },
    ],
  }

  const tables = {
    school_classes: [cls],
    learning_sessions: [],
    learning_records: [],
    learning_work: [],
    family_learning_updates: [],
    students: [{ id: student, school_id: school, status: 'active' }],
    curriculum_plans: [],
    learning_activities: [],
    staff_members: [],
    lesson_plans: [],
    courses: [],
    learning_files: [],
    learning_session_history: [],
  }

  const db = fakeDatabase(tables)
  const access = {
    db,
    user: { id: id(60), email: 'operator@example.test', email_confirmed_at: 'yes' },
    role: 'operator',
    schoolIds: [school],
    classes: [cls],
    studentIds: [student],
    student: null,
    children: [],
  }

  const deps = {
    'next/server': {
      NextResponse: {
        json: (body, options = {}) => ({ body, status: options.status || 200 }),
      },
    },
    '@/lib/workflow-access': {
      workflowAccess: async () => access,
      checkResourceFiles: async () => {},
    },
    '@/lib/learning-workflow': workflow,
    '@/lib/curriculum': curriculum,
    '@/lib/starter-activities': { STARTER_ACTIVITY_PRESETS: [] },
    '@/lib/school-week': { getSchoolTimeZone: async () => 'America/Toronto' },
    '@/lib/school-settings': { DEFAULT_TIME_ZONE: 'America/Toronto' },
    '@/lib/student-workspace-server': load('src/lib/student-workspace-server.ts', {
      'server-only': {},
      '@/lib/learning-workflow': workflow,
      '@/lib/school-week': { getSchoolTimeZone: async () => 'America/Toronto' },
    }),
  }

  const route = load('src/app/api/learning-workspace/route.ts', deps)

  // 1. Generate schedule for the class
  const res = await route.POST({
    json: async () => ({
      action: 'generate_class_schedule',
      class_id: clsId,
      target_date: '2026-10-05',
    }),
  })

  assert.equal(res.status, 200)
  assert.equal(res.body.ok, true)
  assert.equal(res.body.createdCount, 2, 'Created 2 weekly sessions for Mon/Wed')
  assert.equal(tables.learning_sessions.length, 2)
  assert.equal(tables.learning_sessions[0].activity_id, null, 'Activities are decoupled')
  assert.equal(tables.learning_sessions[0].title, 'Mathematics')

  // 2. Calling it again for same week produces 0 due to deduplication
  const res2 = await route.POST({
    json: async () => ({
      action: 'generate_class_schedule',
      class_id: clsId,
      target_date: '2026-10-05',
    }),
  })
  assert.equal(res2.status, 200)
  assert.equal(res2.body.createdCount, 0, 'No duplicates created')

  // 3. Late-binding: teacher attaches curriculum activity to the generated standalone session
  const actId = id(88)
  tables.learning_activities.push({
    id: actId,
    school_id: school,
    plan_id: null,
    unit_index: 0,
    unit_title: 'Fractions',
    title: 'Pizza Fractions Fun',
    instructions: 'Divide pizzas into equal slices.',
    goals: ['Identify 1/2, 1/4, 1/8'],
    materials: 'Paper plates, scissors',
    resources: [],
    archived: false,
    version: 1,
  })

  const targetSession = tables.learning_sessions[0]
  // Fallback direct table update when rpc is not present
  db.rpc = async () => ({ data: null, error: { message: 'Use fallback update' } })

  const attachRes = await route.POST({
    json: async () => ({
      action: 'session',
      id: targetSession.id,
      version: 1,
      class_id: clsId,
      activity_id: actId,
      title: 'Pizza Fractions Fun',
      student_ids: [student],
      guide_ids: [teacher],
      starts_at: targetSession.starts_at,
      ends_at: targetSession.ends_at,
      timezone: 'America/Toronto',
      status: 'planned',
    }),
  })

  assert.equal(attachRes.status, 200)
  assert.equal(attachRes.body.session.activity_id, actId, 'Curriculum activity attached')
  assert.equal(attachRes.body.session.activity_snapshot.title, 'Pizza Fractions Fun')

  // 4. Detaching activity back to standalone learning block
  const detachRes = await route.POST({
    json: async () => ({
      action: 'session',
      id: targetSession.id,
      version: 2,
      class_id: clsId,
      activity_id: null,
      title: 'Mathematics Independent Practice',
      student_ids: [student],
      guide_ids: [teacher],
      starts_at: targetSession.starts_at,
      ends_at: targetSession.ends_at,
      timezone: 'America/Toronto',
      status: 'planned',
    }),
  })

  assert.equal(detachRes.status, 200)
  assert.equal(detachRes.body.session.activity_id, null, 'Activity successfully detached')
  assert.equal(detachRes.body.session.activity_snapshot.title, 'Mathematics Independent Practice')
})
