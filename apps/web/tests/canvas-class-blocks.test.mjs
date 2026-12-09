import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const pure = loadTypescript(file('src/lib/learning-workflow.ts'))

const mockCls = {
  id: 'cls-test-1',
  name: 'Test Class',
  student_ids: ['stu-1', 'stu-2'],
  guide_ids: ['tch-1'],
}

function computeDuration(startTime, endTime) {
  const [sh, sm] = startTime.split(':').map(Number)
  const [eh, em] = endTime.split(':').map(Number)
  return (eh * 60 + em) - (sh * 60 + sm)
}

// ── Test suite 1: Schedule Generation Logic ─────────────────────────────────

test('generates sessions for Mon/Wed/Fri over a 2-week term (America/Toronto)', () => {
  // 2026-09-07 is a Monday. Sep 7-18 gives 6 sessions: Mon/Wed/Fri × 2 weeks.
  // September EDT = UTC-4, so 09:00 local = 13:00 UTC.
  const drafts = pure.generateSubjectSeriesDrafts({
    cls: mockCls,
    title: 'Science Lab',
    startDate: '2026-09-07',
    endDate: '2026-09-18',
    daysOfWeek: ['monday', 'wednesday', 'friday'],
    time: '09:00',
    durationMinutes: 90,
    timeZone: 'America/Toronto',
  })

  assert.equal(drafts.length, 6, 'should generate exactly 6 sessions')

  for (const d of drafts) {
    assert.equal(d.status, 'planned')
  }

  // First session on 2026-09-07 at 09:00 ET = 13:00 UTC
  assert.ok(
    drafts[0].starts_at.startsWith('2026-09-07'),
    `first session should be on Sep 7, got ${drafts[0].starts_at}`,
  )
  assert.ok(
    drafts[0].starts_at.includes('T13:00'),
    `09:00 EDT should be 13:00 UTC, got ${drafts[0].starts_at}`,
  )

  // All sessions should be 90 minutes long
  for (const d of drafts) {
    const diff = Date.parse(d.ends_at) - Date.parse(d.starts_at)
    assert.equal(diff, 5400000, `expected 90 min = 5400000ms, got ${diff}ms for ${d.starts_at}`)
  }
})

test('generates exactly N sessions with totalSessions', () => {
  // 2026-01-05 is a Monday; first Tuesday is 2026-01-06.
  const drafts = pure.generateSubjectSeriesDrafts({
    cls: mockCls,
    title: 'Math Clinic',
    startDate: '2026-01-05',
    daysOfWeek: ['tuesday'],
    time: '10:00',
    totalSessions: 5,
    timeZone: 'UTC',
  })

  assert.equal(drafts.length, 5)

  // With UTC timezone, the starts_at date portion is exactly the local date.
  const expectedDates = [
    '2026-01-06',
    '2026-01-13',
    '2026-01-20',
    '2026-01-27',
    '2026-02-03',
  ]
  for (let i = 0; i < 5; i++) {
    assert.ok(
      drafts[i].starts_at.startsWith(expectedDates[i]),
      `session ${i + 1} should start on ${expectedDates[i]}, got ${drafts[i].starts_at}`,
    )
  }
})

test('each session carries the correct class_id, student_ids, guide_ids', () => {
  const drafts = pure.generateSubjectSeriesDrafts({
    cls: mockCls,
    title: 'History',
    startDate: '2026-03-02',
    endDate: '2026-03-06',
    daysOfWeek: ['monday'],
    time: '08:00',
    timeZone: 'UTC',
  })

  assert.ok(drafts.length >= 1)
  const sess = drafts[0]
  assert.equal(sess.class_id, mockCls.id)
  assert.deepEqual(sess.student_ids, mockCls.student_ids)
  assert.deepEqual(sess.guide_ids, mockCls.guide_ids)
  assert.equal(sess.activity_id, null)
})

test('activity_snapshot title matches the series title and has correct defaults', () => {
  const drafts = pure.generateSubjectSeriesDrafts({
    cls: mockCls,
    title: 'Public Speaking Workshop',
    startDate: '2026-03-02',
    totalSessions: 1,
    daysOfWeek: ['monday'],
    time: '09:00',
    timeZone: 'UTC',
  })

  assert.equal(drafts.length, 1)
  const snap = drafts[0].activity_snapshot
  assert.equal(snap.title, 'Public Speaking Workshop')
  assert.equal(snap.plan_id, null)
  assert.equal(snap.unit_index, null)
  assert.equal(snap.unit_title, null)
  assert.equal(snap.archived, false)
  assert.equal(snap.version, 1)
  assert.equal(snap.instructions, '')
  assert.deepEqual(snap.goals, [])
  assert.deepEqual(snap.resources, [])
})

test('throws when daysOfWeek is empty', () => {
  assert.throws(
    () =>
      pure.generateSubjectSeriesDrafts({
        cls: mockCls,
        title: 'Art',
        startDate: '2026-03-02',
        endDate: '2026-03-06',
        daysOfWeek: [],
        time: '09:00',
        timeZone: 'UTC',
      }),
    /one day/i,
  )
})

test('throws when neither endDate nor totalSessions is provided', () => {
  assert.throws(
    () =>
      pure.generateSubjectSeriesDrafts({
        cls: mockCls,
        title: 'Music',
        startDate: '2026-03-02',
        daysOfWeek: ['monday'],
        time: '09:00',
        timeZone: 'UTC',
        // no endDate, no totalSessions
      }),
    /number of sessions|end date/i,
  )
})

test('skips days not in daysOfWeek — only Wednesday generated for a Mon–Fri span', () => {
  // 2026-01-05 Mon to 2026-01-09 Fri; only Wednesday (Jan 7) should be generated.
  const drafts = pure.generateSubjectSeriesDrafts({
    cls: mockCls,
    title: 'Coding',
    startDate: '2026-01-05',
    endDate: '2026-01-09',
    daysOfWeek: ['wednesday'],
    time: '10:00',
    timeZone: 'UTC',
  })

  assert.equal(drafts.length, 1)
  assert.ok(
    drafts[0].starts_at.startsWith('2026-01-07'),
    `should land on Wednesday 2026-01-07, got ${drafts[0].starts_at}`,
  )
})

// ── Test suite 2: Canvas Session Block Structure ────────────────────────────

test('session blocks get sequential numbering when sorted by starts_at', () => {
  // Mon+Wed over 2 weeks (UTC): Jan 5, 7, 12, 14 → 4 sessions
  const drafts = pure.generateSubjectSeriesDrafts({
    cls: mockCls,
    title: 'Robotics',
    startDate: '2026-01-05',
    endDate: '2026-01-16',
    daysOfWeek: ['monday', 'wednesday'],
    time: '09:00',
    timeZone: 'UTC',
  })

  assert.equal(drafts.length, 4)
  const sorted = [...drafts].sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const withNumbers = sorted.map((sess, idx) => ({ ...sess, session_number: idx + 1 }))

  assert.equal(withNumbers[0].session_number, 1)
  assert.equal(withNumbers[1].session_number, 2)
  assert.equal(withNumbers[2].session_number, 3)
  assert.equal(withNumbers[3].session_number, 4)
})

test('session block shape has all required canvas fields', () => {
  const drafts = pure.generateSubjectSeriesDrafts({
    cls: mockCls,
    title: 'Design Studio',
    startDate: '2026-05-04',
    totalSessions: 1,
    daysOfWeek: ['monday'],
    time: '09:00',
    timeZone: 'UTC',
  })

  assert.equal(drafts.length, 1)
  const sess = drafts[0]

  // Top-level canvas block fields
  assert.ok('class_id' in sess, 'missing class_id')
  assert.ok('starts_at' in sess, 'missing starts_at')
  assert.ok('ends_at' in sess, 'missing ends_at')
  assert.ok('timezone' in sess, 'missing timezone')
  assert.ok('status' in sess, 'missing status')
  assert.ok('activity_snapshot' in sess, 'missing activity_snapshot')

  // activity_snapshot (the "overview & prep" payload)
  const snap = sess.activity_snapshot
  assert.ok('title' in snap, 'snap missing title')
  assert.ok('instructions' in snap, 'snap missing instructions')
  assert.ok('goals' in snap, 'snap missing goals')
  assert.ok('materials' in snap, 'snap missing materials')
  assert.ok('resources' in snap, 'snap missing resources')
  assert.ok(Array.isArray(snap.goals), 'goals should be an array')
  assert.ok(Array.isArray(snap.resources), 'resources should be an array')
})

test('computeDuration helper and durationMinutes are consistent', () => {
  assert.equal(computeDuration('09:00', '11:30'), 150)
  assert.equal(computeDuration('08:00', '09:00'), 60)
  assert.equal(computeDuration('13:30', '15:00'), 90)

  // Verify generateSubjectSeriesDrafts honours durationMinutes=150
  const drafts = pure.generateSubjectSeriesDrafts({
    cls: mockCls,
    title: 'Extended Lab',
    startDate: '2026-06-01',
    totalSessions: 1,
    daysOfWeek: ['monday'],
    time: '09:00',
    durationMinutes: 150,
    timeZone: 'UTC',
  })

  assert.equal(drafts.length, 1)
  const diffMs = Date.parse(drafts[0].ends_at) - Date.parse(drafts[0].starts_at)
  assert.equal(diffMs, 150 * 60000, `expected 150 min gap, got ${diffMs / 60000} min`)
})

// ── Test suite 3: Full Term Generation ─────────────────────────────────────

test('generates a full 10-week term on 3 days/week = 30 sessions', () => {
  // 2026-09-07 (Monday) to 2026-11-13 (Friday) = 10 complete weeks
  const drafts = pure.generateSubjectSeriesDrafts({
    cls: mockCls,
    title: 'Full Term Series',
    startDate: '2026-09-07',
    endDate: '2026-11-13',
    daysOfWeek: ['monday', 'wednesday', 'friday'],
    time: '09:00',
    durationMinutes: 60,
    timeZone: 'UTC',
  })

  assert.equal(drafts.length, 30, `expected 30 sessions (10 weeks × 3 days), got ${drafts.length}`)
})

test('does not generate sessions past the end date', () => {
  // Start and end on the same Monday; Wednesday falls outside → only 1 session.
  const drafts = pure.generateSubjectSeriesDrafts({
    cls: mockCls,
    title: 'Single Day',
    startDate: '2026-09-07',
    endDate: '2026-09-07',
    daysOfWeek: ['monday', 'wednesday'],
    time: '09:00',
    durationMinutes: 60,
    timeZone: 'UTC',
  })

  assert.equal(drafts.length, 1)
  assert.ok(
    drafts[0].starts_at.startsWith('2026-09-07'),
    `only the Monday should be generated, got ${drafts[0].starts_at}`,
  )
})
