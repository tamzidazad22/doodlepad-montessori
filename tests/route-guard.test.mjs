import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const path = (file) => fileURLToPath(new URL(`../src/lib/${file}`, import.meta.url))
const roles = loadTypescript(path('auth/roles.ts'))
const guard = loadTypescript(path('auth/route-guard.ts'), { './roles': roles })
const nav = loadTypescript(path('navigation.ts'))
const visibility = {
  scheduling: true,
  courses: true,
  billing: true,
  forms: true,
  studentStudy: true,
  studentCourses: true,
}

test('public pages need no session, even for signed-in users', () => {
  for (const p of ['/', '/pilot', '/enrol/abc123', '/login', '/signup', '/join', '/forgot-password', '/reset-password', '/auth/callback', '/admin', '/admin/schools', '/admin/pilot-requests', '/privacy', '/terms', '/eoi/form-123'])
    for (const role of [null, 'operator', 'parent', 'teacher_guide', 'student'])
      assert.equal(guard.routeDecision(p, role), null, `${p} as ${role}`)
})

test('/pricing redirects to /pilot for all visitors', () => {
  for (const role of [null, 'operator', 'parent', 'teacher_guide', 'student'])
    assert.equal(guard.routeDecision('/pricing', role), '/pilot', `/pricing as ${role}`)
})

test('anonymous visitors are sent to login for every other page', () => {
  for (const p of ['/dashboard', '/students', '/teacher-home', '/student-home', '/parents', '/getting-started', '/settings'])
    assert.equal(guard.routeDecision(p, null), '/login', p)
})

test('public prefixes do not leak onto look-alike paths', () => {
  assert.equal(guard.routeDecision('/loginx', null), '/login')
  assert.equal(guard.routeDecision('/signup-admin', null), '/login')
  assert.equal(guard.routeDecision('/pricing-internal', null), '/login')
  assert.equal(guard.routeDecision('/administrator', null), '/login')
})

test('wrong-role visitors are sent to their own home', () => {
  assert.equal(guard.routeDecision('/dashboard', 'parent'), '/parents')
  assert.equal(guard.routeDecision('/students', 'teacher_guide'), '/teacher-home')
  assert.equal(guard.routeDecision('/settings', 'student'), '/student-home')
  assert.equal(guard.routeDecision('/parents', 'student'), '/student-home')
})

test('operators can open every page', () => {
  for (const p of ['/dashboard', '/students', '/admin', '/getting-started', '/classes'])
    assert.equal(guard.routeDecision(p, 'operator'), null, p)
})

test('every navigation link a role sees is reachable by that role', () => {
  const samples = {
    teacher_guide: ['/teacher-home', '/teaching', '/activities', '/sessions', '/teacher-classes', '/teacher-progress'],
    student: ['/student-home', '/student-learning', '/student-work'],
    parent: ['/parents', '/forms'],
  }
  for (const [role, paths] of Object.entries(samples)) {
    const primary = nav.primaryNavigation(role)
    const primaryLinks = Array.isArray(primary[0]?.links) ? primary.flatMap((g) => g.links) : primary
    const links = [
      ...primaryLinks,
      ...paths.flatMap((p) => nav.workspaceNavigation(role, p, '', visibility).links),
    ]
    assert.ok(links.length > 0, role)
    for (const l of links) {
      const href = l.href.split('?')[0]
      assert.equal(guard.routeDecision(href, role), null, `${role} cannot reach ${l.href}`)
    }
  }
})

test('retired student pages send students home instead of a dead link', () => {
  for (const p of ['/student-routine', '/student-study', '/student-courses'])
    assert.equal(guard.routeDecision(p, 'student'), '/student-home', p)
})
