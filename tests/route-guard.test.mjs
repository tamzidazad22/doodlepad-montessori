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
  assignments: true,
  quizzes: true,
  billing: true,
  forms: true,
  studentStudy: true,
  studentHomework: true,
  studentExams: true,
  studentCourses: true,
}

test('public pages need no session, even for signed-in users', () => {
  for (const p of ['/', '/login', '/signup', '/join', '/guide-signup', '/forgot-password', '/reset-password', '/auth/callback'])
    for (const role of [null, 'operator', 'parent'])
      assert.equal(guard.routeDecision(p, role), null, `${p} as ${role}`)
})

test('anonymous visitors are sent to login for every other page', () => {
  for (const p of ['/dashboard', '/students', '/guide-home', '/student-home', '/parents', '/admin', '/getting-started', '/settings'])
    assert.equal(guard.routeDecision(p, null), '/login', p)
})

test('public prefixes do not leak onto look-alike paths', () => {
  assert.equal(guard.routeDecision('/loginx', null), '/login')
  assert.equal(guard.routeDecision('/signup-admin', null), '/login')
})

test('wrong-role visitors are sent to their own home', () => {
  assert.equal(guard.routeDecision('/dashboard', 'parent'), '/parents')
  assert.equal(guard.routeDecision('/students', 'teacher_guide'), '/guide-home')
  assert.equal(guard.routeDecision('/settings', 'student'), '/student-home')
  assert.equal(guard.routeDecision('/admin', 'teacher_guide'), '/guide-home')
  assert.equal(guard.routeDecision('/parents', 'student'), '/student-home')
})

test('operators can open every page', () => {
  for (const p of ['/dashboard', '/students', '/admin', '/getting-started', '/classes'])
    assert.equal(guard.routeDecision(p, 'operator'), null, p)
})

test('every navigation link a role sees is reachable by that role', () => {
  const samples = {
    teacher_guide: ['/guide-home', '/teaching', '/activities', '/sessions', '/guide-classes', '/guide-progress'],
    student: ['/student-home', '/student-learning', '/student-work'],
    parent: ['/parents', '/forms'],
  }
  for (const [role, paths] of Object.entries(samples)) {
    const links = [
      ...nav.primaryNavigation(role),
      ...paths.flatMap((p) => nav.workspaceNavigation(role, p, '', visibility).links),
    ]
    assert.ok(links.length > 0, role)
    for (const l of links) {
      const href = l.href.split('?')[0]
      assert.equal(guard.routeDecision(href, role), null, `${role} cannot reach ${l.href}`)
    }
  }
})
