import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const n = loadTypescript(fileURLToPath(new URL('../src/lib/navigation.ts', import.meta.url)))

test('student /student-work maps to section "work"', () => {
  assert.equal(n.navigationSection('student', '/student-work'), 'work')
})

test('student /student-work/whiteboard maps to section "whiteboard"', () => {
  assert.equal(n.navigationSection('student', '/student-work/whiteboard'), 'whiteboard')
})

test('student /student-work/whiteboard/anything maps to section "whiteboard"', () => {
  assert.equal(n.navigationSection('student', '/student-work/whiteboard/room-123'), 'whiteboard')
})

test('student /whiteboard maps to section "whiteboard"', () => {
  assert.equal(n.navigationSection('student', '/whiteboard'), 'whiteboard')
})

test('student primaryNavigation has distinct sections for My Work and Whiteboard', () => {
  const links = n.primaryNavigation('student').flatMap((g) => g.links)
  const myWork = links.find((l) => l.label === 'My Work')
  const whiteboard = links.find((l) => l.label === 'Whiteboard')
  assert.ok(myWork, 'My Work link must exist')
  assert.ok(whiteboard, 'Whiteboard link must exist')
  assert.equal(myWork.section, 'work', 'My Work must have section "work"')
  assert.equal(whiteboard.section, 'whiteboard', 'Whiteboard must have section "whiteboard"')
  assert.notEqual(myWork.section, whiteboard.section, 'My Work and Whiteboard must have distinct sections')
})

test('on /student-work only My Work link is active', () => {
  const section = n.navigationSection('student', '/student-work')
  const links = n.primaryNavigation('student').flatMap((g) => g.links)
  const activeLinks = links.filter((l) => l.section === section)
  assert.equal(activeLinks.length, 1, 'Exactly one link must be active on /student-work')
  assert.equal(activeLinks[0].label, 'My Work')
})

test('on /student-work/whiteboard only Whiteboard link is active', () => {
  const section = n.navigationSection('student', '/student-work/whiteboard')
  const links = n.primaryNavigation('student').flatMap((g) => g.links)
  const activeLinks = links.filter((l) => l.section === section)
  assert.equal(activeLinks.length, 1, 'Exactly one link must be active on /student-work/whiteboard')
  assert.equal(activeLinks[0].label, 'Whiteboard')
})

test('student primaryNavigation includes /assignments with section assignments', () => {
  const groups = n.primaryNavigation('student')
  assert.equal(groups.length, 1)
  assert.equal(groups[0].groupTitle, 'My Learning')
  assert.deepEqual(
    groups[0].links.map((l) => ({ href: l.href, label: l.label, section: l.section })),
    [
      { href: '/student-home', label: 'Today', section: 'today' },
      { href: '/student-learning', label: 'My Learning', section: 'learning' },
      { href: '/student-work', label: 'My Work', section: 'work' },
      { href: '/student-work/whiteboard', label: 'Whiteboard', section: 'whiteboard' },
      { href: '/assignments', label: 'Assignments', section: 'assignments' },
      { href: '/student-messages', label: 'Messages', section: 'messages' },
    ],
  )
  assert.deepEqual(
    groups[0].links.map((l) => l.label),
    ['Today', 'My Learning', 'My Work', 'Whiteboard', 'Assignments', 'Messages'],
  )
})
