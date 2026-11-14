import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const n = loadTypescript(fileURLToPath(new URL('../src/lib/navigation.ts', import.meta.url)))
const visibility = {
  scheduling: true,
  courses: true,
  billing: true,
  forms: true,
  studentStudy: true,
  studentCourses: true,
}
test('operator has five main sections, with settings separate', () =>
  assert.deepEqual(
    n.primaryNavigation('operator').map((l) => l.label),
    ['Home', 'Teaching', 'People', 'Communicate', 'Billing'],
  ))
test('every existing operator tool maps to one consolidated section', () => {
  for (const p of [
    '/classes',
    '/curriculum',
    '/teaching',
    '/lesson-planning',
    '/courses',
    '/scheduling',
  ])
    assert.equal(n.navigationSection('operator', p), 'teaching')
  for (const p of ['/families', '/students', '/staff', '/enrolment'])
    assert.equal(n.navigationSection('operator', p), 'people')
  for (const p of ['/parents', '/forms'])
    assert.equal(n.navigationSection('operator', p), 'families')
})
test('people tabs list families first, and billing links keep their active tab', () => {
  assert.deepEqual(
    n.workspaceNavigation('operator', '/families', '', visibility).links.map((l) => [l.label, l.href]),
    [
      ['Families', '/families'],
      ['Students', '/students'],
      ['Teachers', '/staff'],
      ['Enrolment', '/enrolment'],
    ],
  )
  assert.equal(n.navigationSection('operator', '/billing', ''), 'billing')
  assert.equal(n.navigationSection('operator', '/parents', ''), 'families')
})
test('teacher navigation excludes school administration', () =>
  assert.deepEqual(
    n.primaryNavigation('teacher_guide').map((l) => l.label),
    ['Today', 'My classes', 'Activities', 'Progress', 'Messages'],
  ))
test('operator teaching tabs go straight to each tool, with no planning hub', () => {
  const v = visibility
  assert.deepEqual(
    n.workspaceNavigation('operator', '/classes', '', v).links.map((l) => [l.label, l.href]),
    [
      ['Classes', '/classes'],
      ['Curriculum', '/curriculum'],
      ['Activities', '/activities'],
      ['Schedule', '/sessions'],
      ['Progress', '/learning-progress'],
    ],
  )
  assert.equal(n.workspaceLinkActive('/activities', '/activities', ''), true)
  assert.equal(n.workspaceLinkActive('/activities', '/sessions', ''), false)
  assert.deepEqual(n.workspaceNavigation('teacher_guide', '/activities', '', v).links, [])
})
test('student work belongs under My work', () => {
  assert.deepEqual(
    n.primaryNavigation('student').map((l) => l.label),
    ['Today', 'My learning', 'My work', 'Messages'],
  )
  assert.equal(n.navigationSection('student', '/student-work'), 'work')
  assert.equal(n.navigationSection('student', '/student-routine'), 'today')
})
test('disabled modules disappear from local tabs and planning tools', () => {
  const v = { ...visibility, scheduling: false, forms: false, billing: false }
  assert.equal(
    n
      .workspaceNavigation('operator', '/classes', '', v)
      .links.some((l) => l.href === '/scheduling'),
    false,
  )
  assert.deepEqual(n.workspaceNavigation('operator', '/teaching', '', v).secondary, [])
  assert.deepEqual(
    n.workspaceNavigation('operator', '/parents', '', v).links.map((l) => l.label),
    ['Announcements'],
  )
})
test('no future progress placeholder is exposed to operator', () =>
  assert.equal(
    n.primaryNavigation('operator').some((l) => l.section === 'progress'),
    false,
  ))
test('attendance tab appears in people workspace when attendance module is enabled', () => {
  const withAttendance = { ...visibility, attendance: true }
  assert.deepEqual(
    n.workspaceNavigation('operator', '/attendance', '', withAttendance).links.map((l) => [l.label, l.href]),
    [
      ['Families', '/families'],
      ['Students', '/students'],
      ['Attendance', '/attendance'],
      ['Teachers', '/staff'],
      ['Enrolment', '/enrolment'],
    ],
  )
  assert.equal(n.navigationSection('operator', '/attendance'), 'people')
})
