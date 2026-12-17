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
  communication: true,
  studentStudy: true,
  studentCourses: true,
  attendance: false,
}

test('operator has grouped navigation sections', () => {
  const groups = n.primaryNavigation('operator')
  assert.deepEqual(
    groups.map((g) => g.groupTitle),
    ['Overview', 'Communication', 'Students & Admissions', 'Campus Management', 'Learning & Studios', 'Finance', 'Administration'],
  )
  assert.deepEqual(
    groups.flatMap((g) => g.links).map((l) => l.label),
    [
      'Dashboard',
      'Profile',
      'Messages',
      'Announcements',
      'Directory',
      'Broadcasts',
      'Families',
      'Students',
      'Enrollment',
      'Forms',
      'Programs & Cohorts',
      'Admissions & Registration',
      'Tuition, Aid & Grants',
      'Content Studio',
      'Classes',
      'Schedule',
      'Curriculum',
      'Weekly Theme',
      'Whiteboard',
      'Assignments',
      'Daily Log & Attendance',
      'Progress Reports',
      'Parent Education',
      'Tuition & Invoices',
      'Timesheets',
      'Payroll',
      'Staff Directory',
      'Settings',
      'Roles',
      'Policy Consents',
    ],
  )
})

test('operator routes map accurately to active section indicators', () => {
  assert.equal(n.navigationSection('operator', '/classes'), 'classes')
  assert.equal(n.navigationSection('operator', '/curriculum'), 'curriculum')
  assert.equal(n.navigationSection('operator', '/teaching'), 'curriculum')
  assert.equal(n.navigationSection('operator', '/lesson-planning'), 'curriculum')
  assert.equal(n.navigationSection('operator', '/courses'), 'parent-education')
  assert.equal(n.navigationSection('operator', '/activities'), 'curriculum')
  assert.equal(n.navigationSection('operator', '/sessions'), 'schedule')
  assert.equal(n.navigationSection('operator', '/scheduling'), 'schedule')
  assert.equal(n.navigationSection('operator', '/learning-progress'), 'progress')

  assert.equal(n.navigationSection('operator', '/attendance'), 'attendance')
  assert.equal(n.navigationSection('operator', '/daily-log'), 'attendance')
  assert.equal(n.navigationSection('operator', '/enrolment'), 'enrolment')
  assert.equal(n.navigationSection('operator', '/families'), 'families')
  assert.equal(n.navigationSection('operator', '/students'), 'students')
  assert.equal(n.navigationSection('operator', '/staff'), 'staff')
  assert.equal(n.navigationSection('operator', '/staff', 'timesheets'), 'timesheets')
  assert.equal(n.navigationSection('operator', '/forms'), 'forms')

  assert.equal(n.navigationSection('operator', '/parents'), 'messages')
  assert.equal(n.navigationSection('operator', '/parents', 'announcements'), 'announcements')
  assert.equal(n.navigationSection('operator', '/billing'), 'billing')
  assert.equal(n.navigationSection('operator', '/payroll'), 'payroll')
  assert.equal(n.navigationSection('operator', '/settings'), 'settings')
  assert.equal(n.navigationSection('operator', '/profile'), 'profile')
})

test('people tabs list families first, and billing links keep their active tab', () => {
  assert.deepEqual(
    n.workspaceNavigation('operator', '/families', '', visibility).links.map((l) => [l.label, l.href]),
    [
      ['Families', '/families'],
      ['Students', '/students'],
      ['Teachers', '/staff'],
      ['Enrollment', '/enrolment'],
    ],
  )
  assert.equal(n.navigationSection('operator', '/billing', ''), 'billing')
  assert.equal(n.navigationSection('operator', '/parents', ''), 'messages')
})

test('teacher navigation excludes school administration', () => {
  const groups = n.primaryNavigation('teacher_guide')
  assert.deepEqual(
    groups.map((g) => g.groupTitle),
    ['Today', 'My Learners', 'Communication'],
  )
  assert.deepEqual(
    groups.flatMap((g) => g.links).map((l) => l.label),
    ["Today's Hub", 'Cohort Content', 'Sessions Calendar', 'Weekly Theme', 'Whiteboard', 'Assignments', 'Timesheets', 'My Classes', 'Classroom Moments', 'Student Progress', 'Messages'],
  )
})

test('operator teaching tabs go straight to each tool, with no planning hub', () => {
  const v = visibility
  assert.deepEqual(
    n.workspaceNavigation('operator', '/classes', '', v).links.map((l) => [l.label, l.href]),
    [
      ['Classes', '/classes'],
      ['Curriculum', '/curriculum'],
      ['Schedule', '/sessions'],
      ['Progress', '/learning-progress'],
    ],
  )
  assert.equal(n.workspaceLinkActive('/curriculum', '/curriculum', ''), true)
  assert.equal(n.workspaceLinkActive('/curriculum', '/sessions', ''), false)
  assert.deepEqual(n.workspaceNavigation('teacher_guide', '/activities', '', v).links, [])
})

test('student work belongs under My Learning', () => {
  const groups = n.primaryNavigation('student')
  assert.deepEqual(
    groups.map((g) => g.groupTitle),
    ['My Learning'],
  )
  assert.deepEqual(
    groups.flatMap((g) => g.links).map((l) => l.label),
    ['Today', 'My Learning', 'My Work', 'Whiteboard', 'Assignments', 'Messages'],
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
    ['Messages', 'Announcements'],
  )
})

test('progress is included in operator academics navigation', () =>
  assert.equal(
    n.primaryNavigation('operator').flatMap((g) => g.links).some((l) => l.section === 'progress'),
    true,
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
      ['Enrollment', '/enrolment'],
    ],
  )
  assert.equal(n.navigationSection('operator', '/attendance'), 'attendance')
})

test('operator Communication group has separate Messages, Announcements, Directory and Newsletters with their own icons', () => {
  for (const arch of ['microschool', 'childcare', 'elementary', 'hybrid_microschool']) {
    const comm = n.primaryNavigation('operator', arch).find((g) => g.groupTitle === 'Communication')
    assert.deepEqual(comm.links.map((l) => [l.label, l.href, l.section]), [
      ['Messages', '/parents', 'messages'],
      ['Announcements', '/parents?tab=announcements', 'announcements'],
      ['Directory', '/parents?tab=directory', 'directory'],
      ['Broadcasts', '/newsletters', 'newsletters'],
    ])
    assert.equal(new Set(comm.links.map((l) => l.icon)).size, 4)
  }
  assert.equal(n.navigationSection('operator', '/newsletters', ''), 'newsletters')
  assert.equal(n.navigationSection('operator', '/parents', 'directory'), 'directory')
  assert.equal(n.getActiveNavigationState('operator', '/parents', 'directory'), 'directory')
})
