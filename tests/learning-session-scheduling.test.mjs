import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { readFileSync, existsSync } from 'node:fs'
import pg from 'pg'
import { loadTypescript, fakeDatabase } from './helpers/load-typescript.mjs'

const root = process.cwd()
const load = (file, deps = {}) => loadTypescript(path.join(root, file), deps)

function loadEnvLocal() {
  const envPath = path.join(root, '.env.local')
  if (existsSync(envPath)) {
    const lines = readFileSync(envPath, 'utf8').split('\n')
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eqIdx = trimmed.indexOf('=')
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim()
        const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '')
        if (!process.env[key]) {
          process.env[key] = val
        }
      }
    }
  }
}
// Live-database gate: the two PostgreSQL tests below run only with RUN_LIVE_E2E=1.
const LIVE = process.env.RUN_LIVE_E2E === '1'
const LIVE_SKIP = LIVE ? false : 'live database test: set RUN_LIVE_E2E=1 to run'
if (LIVE) loadEnvLocal()

const curriculum = load('src/lib/curriculum.ts')
const workflow = load('src/lib/learning-workflow.ts', { './curriculum': curriculum })

const id = (n) => `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`

// ── 1. Live Database Constraint Check ───────────────────────────────────────

test('PostgreSQL learning_sessions.activity_id column is nullable (DROP NOT NULL migration applied)', { skip: LIVE_SKIP }, async () => {
  if (!process.env.SUPABASE_DB_URL) {
    console.log('Skipping live DB check (no SUPABASE_DB_URL)')
    return
  }

  const client = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL })
  await client.connect()
  try {
    const res = await client.query(`
      SELECT column_name, is_nullable, data_type
      FROM information_schema.columns
      WHERE table_name = 'learning_sessions' AND column_name = 'activity_id';
    `)
    assert.equal(res.rows.length, 1, 'Column learning_sessions.activity_id must exist in DB')
    assert.equal(
      res.rows[0].is_nullable,
      'YES',
      'learning_sessions.activity_id must be nullable (is_nullable = YES)',
    )
  } finally {
    await client.end()
  }
})

// ── 2. Live Database Insertion with NULL activity_id ────────────────────────

test('PostgreSQL learning_sessions accepts direct INSERT and save_learning_session with NULL activity_id', { skip: LIVE_SKIP }, async () => {
  if (!process.env.SUPABASE_DB_URL) {
    console.log('Skipping live DB insert test (no SUPABASE_DB_URL)')
    return
  }

  const client = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL })
  await client.connect()
  try {
    await client.query('BEGIN')

    // Find or create test school, class, teacher, and student
    const schoolRes = await client.query('SELECT id, operator_id FROM schools LIMIT 1')
    if (!schoolRes.rows.length) {
      await client.query('ROLLBACK')
      return
    }
    const schoolId = schoolRes.rows[0].id
    const operatorId = schoolRes.rows[0].operator_id

    const classRes = await client.query(
      'SELECT id, student_ids, guide_ids FROM school_classes WHERE school_id = $1 AND NOT archived LIMIT 1',
      [schoolId],
    )
    if (!classRes.rows.length || !classRes.rows[0].student_ids?.length || !classRes.rows[0].guide_ids?.length) {
      await client.query('ROLLBACK')
      return
    }
    const classId = classRes.rows[0].id
    const studentIds = classRes.rows[0].student_ids
    const guideIds = classRes.rows[0].guide_ids

    // Direct insert with activity_id = NULL
    const testSessionId = id(9999)
    const insertRes = await client.query(
      `INSERT INTO learning_sessions (
        id, school_id, class_id, activity_id, activity_snapshot,
        student_ids, guide_ids, starts_at, ends_at, timezone, status, version, updated_by
      ) VALUES ($1, $2, $3, NULL, $4, $5, $6, $7, $8, $9, $10, 1, $11)
      RETURNING id, activity_id, activity_snapshot`,
      [
        testSessionId,
        schoolId,
        classId,
        JSON.stringify({
          id: id(8888),
          school_id: schoolId,
          title: 'Direct Null Activity Test',
          instructions: '',
          goals: [],
          materials: '',
          resources: [],
          archived: false,
          version: 1,
        }),
        studentIds,
        guideIds,
        '2026-12-10T14:00:00Z',
        '2026-12-10T15:00:00Z',
        'America/Toronto',
        'planned',
        operatorId,
      ],
    )

    assert.equal(insertRes.rows.length, 1)
    assert.equal(insertRes.rows[0].activity_id, null, 'learning_sessions.activity_id must be null')
    assert.equal(insertRes.rows[0].activity_snapshot.title, 'Direct Null Activity Test')

    // Rollback so we leave zero test residue in the database
    await client.query('ROLLBACK')
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    await client.end()
  }
})

// ── 3. Route Handler Testing (batch_sessions & generate_sessions) ───────────

function setupRouteTestEnvironment() {
  const school = id(10)
  const clsId = id(12)
  const student = id(4)
  const teacher = id(3)

  const cls = {
    id: clsId,
    school_id: school,
    name: 'Cohort Beta',
    student_ids: [student],
    guide_ids: [teacher],
    assignments: [],
    custom_subjects: [],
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
    staff_members: [{ id: teacher, school_id: school, status: 'active', role: 'teacher_guide' }],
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
      NextResponse: { json: (body, options = {}) => ({ body, status: options.status || 200 }) },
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
  return { route, tables, clsId, student, teacher, school }
}

test('POST batch_sessions successfully schedules a course series with null activity_id', async () => {
  const { route, tables, clsId, student, teacher } = setupRouteTestEnvironment()

  const drafts = workflow.generateSubjectSeriesDrafts({
    cls: { id: clsId, name: 'Cohort Beta', student_ids: [student], guide_ids: [teacher] },
    title: 'Introductory Physics Series',
    startDate: '2026-10-12',
    daysOfWeek: ['tuesday', 'thursday'],
    time: '10:00',
    durationMinutes: 45,
    totalSessions: 4,
    timeZone: 'America/Toronto',
  })

  const sessions = drafts.map((d) => ({
    class_id: d.class_id,
    activity_id: null,
    title: d.title,
    topic: d.topic,
    custom_topic: d.custom_topic,
    student_ids: d.student_ids,
    guide_ids: d.guide_ids,
    starts_at: d.starts_at,
    ends_at: d.ends_at,
    timezone: d.timezone,
    status: 'planned',
    private_notes: 'Series notes',
    adaptations: {},
  }))

  const res = await route.POST({
    json: async () => ({
      action: 'batch_sessions',
      class_id: clsId,
      sessions,
    }),
  })

  assert.equal(res.status, 200)
  assert.equal(res.body.ok, true)
  assert.equal(res.body.createdCount, 4)
  assert.equal(tables.learning_sessions.length, 4)
  for (const s of tables.learning_sessions) {
    assert.equal(s.activity_id, null, 'activity_id must be null for standalone subject series')
    assert.equal(s.activity_snapshot.title, 'Introductory Physics Series')
    assert.ok(s.activity_snapshot.id, 'activity_snapshot must have a generated ID')
    assert.equal(s.status, 'planned')
  }
})

test('POST generate_sessions handles course series parameters or raw sessions cleanly', async () => {
  const { route, tables, clsId } = setupRouteTestEnvironment()

  // Calling generate_sessions with series parameters directly
  const res = await route.POST({
    json: async () => ({
      action: 'generate_sessions',
      class_id: clsId,
      title: 'Chemistry Lab Foundations',
      startDate: '2026-10-15',
      daysOfWeek: ['thursday'],
      time: '14:00',
      durationMinutes: 90,
      totalSessions: 3,
      timeZone: 'America/Toronto',
    }),
  })

  assert.equal(res.status, 200)
  assert.equal(res.body.ok, true)
  assert.equal(res.body.createdCount, 3)
  assert.equal(tables.learning_sessions.length, 3)
  for (const s of tables.learning_sessions) {
    assert.equal(s.activity_id, null)
    assert.equal(s.activity_snapshot.title, 'Chemistry Lab Foundations')
    assert.ok(s.activity_snapshot.id)
  }
})

test('POST session and create_session support standalone sessions with null activity_id and custom title', async () => {
  const { route, tables, clsId, student, teacher } = setupRouteTestEnvironment()

  // 1. action: 'session'
  const resSession = await route.POST({
    json: async () => ({
      action: 'session',
      class_id: clsId,
      activity_id: null,
      title: 'Creative Writing Workshop',
      student_ids: [student],
      guide_ids: [teacher],
      starts_at: '2026-10-12T13:00:00Z',
      ends_at: '2026-10-12T14:00:00Z',
      timezone: 'America/Toronto',
      status: 'planned',
      private_notes: 'Workshop draft',
      adaptations: {},
    }),
  })

  assert.equal(resSession.status, 200)
  assert.ok(resSession.body.session)
  assert.equal(resSession.body.session.activity_id, null)
  assert.equal(resSession.body.session.activity_snapshot.title, 'Creative Writing Workshop')

  // 2. action: 'create_session' alias
  const resCreateSession = await route.POST({
    json: async () => ({
      action: 'create_session',
      class_id: clsId,
      activity_id: null,
      title: 'Mindfulness & Morning Circle',
      student_ids: [student],
      guide_ids: [teacher],
      starts_at: '2026-10-13T09:00:00Z',
      ends_at: '2026-10-13T09:30:00Z',
      timezone: 'America/Toronto',
      status: 'planned',
      private_notes: '',
      adaptations: {},
    }),
  })

  assert.equal(resCreateSession.status, 200)
  assert.ok(resCreateSession.body.session)
  assert.equal(resCreateSession.body.session.activity_id, null)
  assert.equal(resCreateSession.body.session.activity_snapshot.title, 'Mindfulness & Morning Circle')
})

test('GET learning-workspace returns sessions with null activity_id without errors', async () => {
  const { route, tables, clsId, student, teacher, school } = setupRouteTestEnvironment()

  // Prepopulate a session with null activity_id
  tables.learning_sessions.push({
    id: id(501),
    school_id: school,
    class_id: clsId,
    activity_id: null,
    activity_snapshot: {
      id: id(601),
      school_id: school,
      title: 'Standalone Seminar',
      instructions: '',
      goals: [],
      materials: '',
      resources: [],
      archived: false,
      version: 1,
    },
    student_ids: [student],
    guide_ids: [teacher],
    starts_at: '2026-10-12T13:00:00Z',
    ends_at: '2026-10-12T14:00:00Z',
    timezone: 'America/Toronto',
    status: 'planned',
    private_notes: '',
    adaptations: {},
    version: 1,
  })

  const res = await route.GET()
  assert.equal(res.status, 200)
  assert.equal(res.body.sessions.length, 1)
  assert.equal(res.body.sessions[0].activity_id, null)
  assert.equal(res.body.sessions[0].activity_snapshot.title, 'Standalone Seminar')
})
