import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const pure = loadTypescript(file('src/lib/learner-progress.ts'))

const now = new Date('2026-11-10T12:00:00Z')
const sessions = [
  { id: 's1', starts_at: '2026-11-02T14:00:00Z', student_ids: ['a', 'b'] },
  { id: 's2', starts_at: '2026-11-04T14:00:00Z', student_ids: ['a', 'b'] },
  { id: 's3', starts_at: '2026-11-06T14:00:00Z', student_ids: ['a'] },
  { id: 'future', starts_at: '2026-11-20T14:00:00Z', student_ids: ['a', 'b'] },
]
const rec = (session_id, student_id, o) => ({
  session_id,
  student_id,
  attendance: 'present',
  completion: 'not_started',
  understanding: 'not_observed',
  ...o,
})

test('a learner is summarised over sessions already held, newest understanding first', () => {
  const records = [
    rec('s1', 'a', { completion: 'completed', understanding: 'emerging' }),
    rec('s2', 'a', { attendance: 'late', completion: 'completed', understanding: 'developing' }),
    rec('s3', 'a', { attendance: 'absent' }),
    rec('future', 'a', { understanding: 'secure' }),
  ]
  assert.deepEqual(pure.summarizeLearner('a', sessions, records, now), {
    held: 3,
    marked: 3,
    attended: 2,
    completed: 2,
    unmarked: 0,
    latestUnderstanding: 'developing',
    lastSessionAt: '2026-11-06T14:00:00Z',
  })
})

test('sessions without a record or with attendance not marked count as still to mark', () => {
  const records = [rec('s1', 'b', { attendance: 'unknown' }), rec('s2', 'b', { understanding: 'secure' })]
  const b = pure.summarizeLearner('b', sessions, records, now)
  assert.equal(b.held, 2)
  assert.equal(b.marked, 1)
  assert.equal(b.unmarked, 1)
  assert.equal(b.latestUnderstanding, 'secure')
})

test('only the learners own records and sessions count', () => {
  const records = [rec('s1', 'a', { understanding: 'secure' })]
  const b = pure.summarizeLearner('b', sessions, records, now)
  assert.equal(b.marked, 0)
  assert.equal(b.latestUnderstanding, null)
  const stranger = pure.summarizeLearner('z', sessions, records, now)
  assert.equal(stranger.held, 0)
  assert.equal(stranger.lastSessionAt, null)
})

test('attendance text is empty until something is marked', () => {
  assert.equal(pure.attendanceText({ attended: 0, marked: 0 }), null)
  assert.equal(pure.attendanceText({ attended: 4, marked: 5 }), '4 of 5')
})

// The loader, against an in-memory database.
const mine = 'class-mine'
function load(tables, workspace) {
  const db = {
    from(name) {
      let rows = tables[name] ?? []
      const q = {
        select: () => q,
        eq: (k, v) => ((rows = rows.filter((r) => r[k] === v)), q),
        neq: (k, v) => ((rows = rows.filter((r) => r[k] !== v)), q),
        in: (k, v) => ((rows = rows.filter((r) => v.includes(r[k]))), q),
        order: () => q,
        limit: () => q,
        then: (resolve) => resolve({ data: rows, error: null }),
      }
      return q
    },
  }
  return loadTypescript(file('src/lib/learner-progress-server.ts'), {
    'server-only': {},
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/portal-server': { getTeacherWorkspace: async () => workspace },
    '@/lib/school-week': { getSchoolTimeZone: async () => 'America/Toronto' },
    '@/lib/learner-progress': pure,
  })
}
const workspace = {
  schoolId: 's',
  studentIds: ['a', 'b'],
  classes: [{ id: mine, name: 'Explorers', student_ids: ['b', 'a', 'gone'] }],
}
const tables = () => ({
  students: [
    { id: 'a', school_id: 's', first_name: 'Ava', last_name: 'Khan', status: 'active' },
    { id: 'b', school_id: 's', first_name: 'Ben', last_name: 'Ali', status: 'active' },
  ],
  learning_sessions: [
    { id: 's1', school_id: 's', class_id: mine, student_ids: ['a', 'b'], starts_at: '2020-01-01T10:00:00Z', status: 'completed' },
    { id: 'x1', school_id: 's', class_id: 'other', student_ids: ['a'], starts_at: '2020-01-02T10:00:00Z', status: 'completed' },
    { id: 'c1', school_id: 's', class_id: mine, student_ids: ['a'], starts_at: '2020-01-03T10:00:00Z', status: 'cancelled' },
  ],
  learning_records: [
    { session_id: 's1', student_id: 'a', school_id: 's', attendance: 'present', completion: 'completed', understanding: 'secure' },
    { session_id: 'x1', student_id: 'a', school_id: 's', attendance: 'absent', completion: 'not_started', understanding: 'not_observed' },
  ],
})

test('progress lists each learner of the teachers class, sorted, from that class only', async () => {
  const result = await load(tables(), workspace).loadClassProgress({ id: 'u' })
  assert.equal(result.failed, false)
  assert.equal(result.classes.length, 1)
  const [c] = result.classes
  assert.deepEqual(c.learners.map((l) => l.name), ['Ava Khan', 'Ben Ali'])
  const ava = c.learners[0].progress
  assert.equal(ava.held, 1)
  assert.equal(ava.attended, 1)
  assert.equal(ava.latestUnderstanding, 'secure')
  assert.equal(c.learners[1].progress.unmarked, 1)
})

test('an unlinked teacher or one with no classes gets an empty overview', async () => {
  const none = load(tables(), { schoolId: null, studentIds: [], classes: [] })
  assert.deepEqual((await none.loadClassProgress({ id: 'u' })).classes, [])
  const noClasses = load(tables(), { schoolId: 's', studentIds: [], classes: [] })
  assert.deepEqual((await noClasses.loadClassProgress({ id: 'u' })).classes, [])
})
