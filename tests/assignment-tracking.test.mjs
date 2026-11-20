import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const at = loadTypescript(fileURLToPath(new URL('../src/lib/assignment-tracking.ts', import.meta.url)))
const read = (p) => fs.readFileSync(fileURLToPath(new URL(`../${p}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n')

const END = '2026-11-10T10:00:00Z'
const NOW = Date.parse('2026-11-20T00:00:00Z')
const S1 = '11111111-1111-4111-8111-111111111111'
const S2 = '22222222-2222-4222-8222-222222222222'
const C1 = '33333333-3333-4333-8333-333333333333'
const C2 = '44444444-4444-4444-8444-444444444444'
const session = (id, o = {}) => ({ id, status: 'completed', ends_at: END, student_ids: [S1], ...o })
const work = (sid, submittedAt, o = {}) => ({ session_id: sid, student_id: S1, submitted_at: submittedAt, ...o })

test('classifyWork boundaries', () => {
  assert.equal(at.classifyWork(session('a'), work('a', END), NOW), 'on_time')
  assert.equal(at.classifyWork(session('a'), work('a', '2026-11-10T10:00:01Z'), NOW), 'late')
  assert.equal(at.classifyWork(session('a'), work('a', '2026-11-10T09:59:59Z'), NOW), 'on_time')
})

test('classifyWork compares instants, independent of timezone offsets', () => {
  const s = session('a', { ends_at: '2026-11-10T15:30:00+05:30' })
  assert.equal(at.classifyWork(s, work('a', '2026-11-10T05:00:00-05:00'), NOW), 'on_time')
  assert.equal(at.classifyWork(s, work('a', '2026-11-10T05:00:01-05:00'), NOW), 'late')
})

test('missing vs open vs excluded', () => {
  assert.equal(at.classifyWork(session('a'), null, NOW), 'missing')
  assert.equal(at.classifyWork(session('a'), undefined, NOW), 'missing')
  assert.equal(at.classifyWork(session('a', { ends_at: '2026-12-01T00:00:00Z' }), null, NOW), 'open')
  assert.equal(at.classifyWork(session('a', { ends_at: new Date(NOW).toISOString() }), null, NOW), 'open')
  assert.equal(at.classifyWork(session('a', { status: 'cancelled' }), null, NOW), 'excluded')
  assert.equal(at.classifyWork(session('a', { status: 'cancelled' }), work('a', END), NOW), 'excluded')
  assert.equal(at.classifyWork(session('a', { ends_at: 'nope' }), null, NOW), 'excluded')
  assert.equal(at.classifyWork(session('a', { ends_at: '' }), work('a', END), NOW), 'excluded')
  assert.equal(at.classifyWork(session('a', { status: 'planned' }), null, new Date(NOW)), 'missing')
})

test('submitting before the session ends is on time even while open', () => {
  assert.equal(
    at.classifyWork(session('a', { ends_at: '2026-12-01T00:00:00Z' }), work('a', '2026-11-19T00:00:00Z'), NOW),
    'on_time',
  )
})

test('revisions never change on-time status', () => {
  const history = [{ submitted_at: '2026-11-10T09:00:00Z' }]
  assert.equal(
    at.classifyWork(session('a'), work('a', '2026-11-15T00:00:00Z', { revision_history: history }), NOW),
    'on_time',
  )
  const lateHist = [{ submitted_at: '2026-11-11T00:00:00Z' }, { submitted_at: '2026-11-12T00:00:00Z' }]
  assert.equal(
    at.classifyWork(session('a'), work('a', '2026-11-13T00:00:00Z', { revision_history: lateHist }), NOW),
    'late',
  )
  assert.equal(
    at.classifyWork(session('a'), work('a', '2026-11-11T00:00:00Z', { revision_history: [] }), NOW),
    'late',
  )
  assert.equal(
    at.classifyWork(session('a'), work('a', END, { revision_history: [{ submitted_at: 'bad' }, {}] }), NOW),
    'on_time',
  )
  assert.equal(at.classifyWork(session('a'), work('a', END, { revision_history: null }), NOW), 'on_time')
})

test('unreadable submission time still counts as submitted and on time', () => {
  assert.equal(at.classifyWork(session('a'), { session_id: 'a', submitted_at: 'garbage' }, NOW), 'on_time')
  assert.ok(Number.isNaN(at.firstSubmittedAt({ session_id: 'a' })))
})

test('studentAssignmentStats totals and rate', () => {
  const sessions = [
    session('a'),
    session('b'),
    session('c'),
    session('d', { ends_at: '2026-12-01T00:00:00Z' }),
    session('e', { status: 'cancelled' }),
    session('f', { student_ids: [S2] }),
  ]
  const rows = [work('a', '2026-11-10T09:00:00Z'), work('b', '2026-11-12T00:00:00Z'), work('e', END), work('f', END)]
  const st = at.studentAssignmentStats(sessions, rows, S1, NOW)
  assert.deepEqual(
    { ...st },
    { assigned: 4, submitted: 2, onTime: 1, late: 1, missing: 1, open: 1, onTimeRate: 0.5 },
  )
})

test('no sessions and no submissions', () => {
  assert.deepEqual(
    { ...at.studentAssignmentStats([], [], S1, NOW) },
    { assigned: 0, submitted: 0, onTime: 0, late: 0, missing: 0, open: 0, onTimeRate: null },
  )
  const st = at.studentAssignmentStats([session('a')], [], S1, NOW)
  assert.equal(st.onTimeRate, null)
  assert.equal(st.missing, 1)
})

test('student not on the roster gets nothing; another student work is ignored', () => {
  assert.equal(at.studentAssignmentStats([session('a')], [work('a', END)], S2, NOW).assigned, 0)
  const own = at.studentAssignmentStats([session('a')], [{ ...work('a', END), student_id: S2 }], S1, NOW)
  assert.equal(own.missing, 1)
  assert.equal(at.studentAssignmentStats([{ ...session('a'), student_ids: null }], [], S1, NOW).assigned, 0)
})

test('duplicate work rows and duplicate sessions are not double counted; earliest submission wins', () => {
  const rows = [work('a', '2026-11-12T00:00:00Z'), work('a', '2026-11-09T00:00:00Z'), work('a', 'bad')]
  const st = at.studentAssignmentStats([session('a'), session('a')], rows, S1, NOW)
  assert.equal(st.assigned, 1)
  assert.equal(st.onTime, 1)
  assert.equal(st.submitted, 1)
})

test('range filter on ends_at is inclusive and tolerates bad bounds', () => {
  const sessions = [
    session('a', { ends_at: '2026-11-01T00:00:00Z' }),
    session('b', { ends_at: '2026-11-05T00:00:00Z' }),
    session('c', { ends_at: '2026-11-09T00:00:00Z' }),
  ]
  const count = (r) => at.studentAssignmentStats(sessions, [], S1, NOW, r).assigned
  assert.equal(count(undefined), 3)
  assert.equal(count({ from: '2026-11-05T00:00:00Z' }), 2)
  assert.equal(count({ to: '2026-11-05T00:00:00Z' }), 2)
  assert.equal(count({ from: '2026-11-05T00:00:00Z', to: '2026-11-05T00:00:00Z' }), 1)
  assert.equal(count({ from: '2026-12-01T00:00:00Z' }), 0)
  assert.equal(count({ from: 'nonsense', to: null }), 3)
})

test('classAssignmentStats per student', () => {
  const sessions = [session('a', { student_ids: [S1, S2] }), session('b', { student_ids: [S2] })]
  const rows = [work('a', END), { session_id: 'a', student_id: S2, submitted_at: '2026-11-11T00:00:00Z' }]
  const out = at.classAssignmentStats(sessions, rows, [S1, S2, S2], NOW)
  assert.deepEqual(Object.keys(out).sort(), [S1, S2].sort())
  assert.equal(out[S1].onTime, 1)
  assert.equal(out[S1].assigned, 1)
  assert.equal(out[S2].late, 1)
  assert.equal(out[S2].missing, 1)
  assert.deepEqual({ ...at.classAssignmentStats([], [], [], NOW) }, {})
})

test('dueBadge only flags late and missing', () => {
  assert.equal(at.dueBadge('late'), 'Late')
  assert.equal(at.dueBadge('missing'), 'Missing')
  for (const s of ['on_time', 'open', 'excluded']) assert.equal(at.dueBadge(s), null)
})

test('API auth matrix', () => {
  const v = (role, o = {}) => ({ role, classIds: [C1], studentIds: [S1], ...o })
  const status = (d) => (d.ok ? 200 : d.status)
  assert.equal(status(at.authorizeStatsRequest(v('operator', { studentIds: [] }), { studentId: S2 })), 200)
  assert.equal(status(at.authorizeStatsRequest(v('operator'), { classId: C1 })), 200)
  assert.equal(status(at.authorizeStatsRequest(v('operator'), { classId: C2 })), 403)
  assert.equal(status(at.authorizeStatsRequest(v('teacher_guide'), { studentId: S1 })), 200)
  assert.equal(status(at.authorizeStatsRequest(v('teacher_guide'), { classId: C1 })), 200)
  assert.equal(status(at.authorizeStatsRequest(v('teacher_guide'), { studentId: S2 })), 403)
  assert.equal(status(at.authorizeStatsRequest(v('teacher_guide'), { classId: C2 })), 403)
  assert.equal(status(at.authorizeStatsRequest(v('parent', { classIds: [] }), { studentId: S1 })), 200)
  assert.equal(status(at.authorizeStatsRequest(v('parent', { classIds: [] }), { studentId: S2 })), 403)
  assert.equal(status(at.authorizeStatsRequest(v('parent'), { classId: C1 })), 403)
  assert.equal(status(at.authorizeStatsRequest(v('student', { classIds: [] }), { studentId: S1 })), 200)
  assert.equal(status(at.authorizeStatsRequest(v('student', { classIds: [] }), { studentId: S2 })), 403)
  assert.equal(status(at.authorizeStatsRequest(v('student'), { classId: C1 })), 403)
  assert.equal(status(at.authorizeStatsRequest(v('super_admin'), { studentId: S1 })), 403)
  assert.equal(status(at.authorizeStatsRequest(v('super_admin'), { classId: C1 })), 403)
  assert.equal(status(at.authorizeStatsRequest(v('operator'), {})), 400)
  assert.equal(status(at.authorizeStatsRequest(v('operator'), { studentId: S1, classId: C1 })), 400)
  assert.equal(status(at.authorizeStatsRequest(v('operator'), { studentId: 'not-a-uuid' })), 400)
})

test('parseRange', () => {
  assert.deepEqual({ ...at.parseRange(null, null) }, {})
  assert.deepEqual({ ...at.parseRange('2026-11-01', '2026-11-30') }, { from: '2026-11-01', to: '2026-11-30' })
  assert.equal(at.parseRange('x', null), null)
  assert.equal(at.parseRange(null, 'x'), null)
})

test('source wiring: school scoping, server-only, no client school id', () => {
  const loader = read('src/lib/assignment-tracking-server.ts')
  assert.match(loader, /import 'server-only'/)
  for (const table of ['learning_sessions', 'learning_work', 'students', 'school_classes']) {
    const i = loader.indexOf(`.from('${table}')`)
    assert.ok(i >= 0, table)
    assert.match(loader.slice(i, i + 220), /\.eq\('school_id', schoolId\)/, table)
  }
  const route = read('src/app/api/assignment-stats/route.ts')
  assert.match(route, /workflowAccess\(\)/)
  assert.doesNotMatch(route, /get\('school/i)
  assert.doesNotMatch(read('src/lib/assignment-tracking.ts'), /^import .*(server-only|supabase)/im)
})

test('UI wiring and labels', () => {
  const card = read('src/components/AssignmentStatsCard.tsx')
  for (const t of ['Submitted', 'On time', 'Late', 'Missing', 'Open']) assert.ok(card.includes(t), t)
  assert.ok(card.includes('rounded-[12px]'))
  assert.match(read('src/app/(dashboard)/teacher-learners/[id]/page.tsx'), /AssignmentStatsCard/)
  assert.match(read('src/app/(dashboard)/student-work/page.tsx'), /AssignmentStatsCard/)
  assert.match(read('src/components/StudentSessions.tsx'), /dueBadge\(classifyWork/)
})
