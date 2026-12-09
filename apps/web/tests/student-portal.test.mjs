import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript, fakeDatabase } from './helpers/load-typescript.mjs'
const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const announcements = loadTypescript(file('src/lib/announcements.ts'))
const badges = loadTypescript(file('src/lib/badges.ts'))
const roles = loadTypescript(file('src/lib/auth/roles.ts'))
const nav = loadTypescript(file('src/lib/navigation.ts'))
const portal = loadTypescript(file('src/lib/student-portal.ts'), {
  '@/lib/supabase/admin': {},
  '@/lib/announcements': announcements,
  '@/lib/admission-access': loadTypescript(file('src/lib/admission-access.ts')),
})

const future = new Date(Date.now() + 86400000).toISOString()
const past = new Date(Date.now() - 86400000).toISOString()
const row = (id, over = {}) => ({
  id,
  school_id: 's1',
  audience: 'all',
  class_id: null,
  expires_at: null,
  ...over,
})

test('students see school-wide notes for everyone or students, not family or class notes', async () => {
  const db = fakeDatabase({
    announcements: [
      row('all'),
      row('students', { audience: 'students' }),
      row('parents', { audience: 'parents' }),
      row('class', { audience: 'parents', class_id: 'c1' }),
      row('expired', { expires_at: past }),
      row('live', { expires_at: future }),
      row('other-school', { school_id: 's2' }),
    ],
  })
  const ids = (await portal.loadStudentAnnouncements(db, 's1')).map((a) => a.id).sort()
  assert.deepEqual(ids, ['all', 'live', 'students'])
})

test('students have a Messages page that they can open and that clears its badge', () => {
  const studentLinks = nav.primaryNavigation('student').flatMap((g) => g.links)
  assert.ok(studentLinks.some((l) => l.href === '/student-messages'))
  assert.equal(nav.navigationSection('student', '/student-messages'), 'messages')
  assert.equal(roles.canAccessPath('student', '/student-messages'), true)
  assert.equal(roles.canAccessPath('parent', '/student-messages'), false)
  assert.equal(badges.areaForPath('student', '/student-messages'), 'messages')
  assert.equal(badges.areaForPath('student', '/student-work'), null)
})

test('students reach their own Account page, and it is not open to other roles', () => {
  assert.equal(nav.navigationSection('student', '/student-account'), 'account')
  assert.equal(roles.canAccessPath('student', '/student-account'), true)
  assert.equal(roles.canAccessPath('parent', '/student-account'), false)
  assert.equal(roles.canAccessPath('teacher_guide', '/student-account'), false)
})

test('a student private address is recognised so password reset can explain instead of emailing', () => {
  const login = loadTypescript(file('src/lib/auth/student-login.ts'))
  assert.equal(login.isStudentLoginEmail(login.usernameToEmail('Sam123')), true)
  assert.equal(login.isStudentLoginEmail('parent@example.com'), false)
  assert.equal(login.loginIdentifierToEmail('sam123'), 'sam123@students.doodlepad.invalid')
})

test('student work is sorted into to do, submitted and reviewed', () => {
  const { groupStudentWork, isOverdue } = loadTypescript(file('src/lib/student-work.ts'))
  const at = (id, day, status = 'planned') => ({
    id,
    status,
    starts_at: `2026-11-${day}T09:00:00Z`,
    ends_at: `2026-11-${day}T10:00:00Z`,
  })
  const sessions = [
    at('late', '10'),
    at('early', '02'),
    at('sent', '03'),
    at('sent-later', '05'),
    at('done', '04'),
    at('done-later', '06'),
    at('gone', '07', 'cancelled'),
  ]
  const g = groupStudentWork(
    sessions,
    [{ session_id: 'done' }, { session_id: 'done-later' }, { session_id: 'sent' }],
    [{ session_id: 'sent' }, { session_id: 'sent-later' }],
  )
  assert.deepEqual(g.todo.map((s) => s.id), ['early', 'late'])
  assert.deepEqual(g.submitted.map((s) => s.id), ['sent-later'])
  // A teacher record wins over a submission, and newest comes first.
  assert.deepEqual(g.reviewed.map((s) => s.id), ['done-later', 'done', 'sent'])
  const now = Date.parse('2026-11-04T00:00:00Z')
  assert.equal(isOverdue(at('early', '02'), now), true)
  assert.equal(isOverdue(at('late', '10'), now), false)
})
