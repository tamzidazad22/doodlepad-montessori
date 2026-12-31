import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const messaging = loadTypescript(file('src/lib/messaging.ts'))

test('getEmptyInboxCopy returns role-specific guidance when recipients are empty', () => {
  assert.equal(
    messaging.getEmptyInboxCopy('operator', 0),
    'Add staff guides or enroll families to start direct messaging.',
  )
  assert.equal(
    messaging.getEmptyInboxCopy('parent', 0),
    'You can message your child’s guide once classes are scheduled.',
  )
  assert.equal(
    messaging.getEmptyInboxCopy('teacher_guide', 0),
    'You can message families once students are assigned to your classes.',
  )
  assert.equal(
    messaging.getEmptyInboxCopy('student', 0),
    'You can message your guides once classes are set up.',
  )
})

test('getEmptyInboxCopy returns active thread prompt when recipients exist', () => {
  const roles = ['operator', 'parent', 'teacher_guide', 'student']
  for (const role of roles) {
    assert.equal(
      messaging.getEmptyInboxCopy(role, 3),
      'Start a thread to begin messaging.',
      `Role ${role} should have prompt to start a thread when recipients exist`,
    )
  }
})

test('getNewConversationButtonTitle returns operator-specific guidance when disabled', () => {
  assert.equal(
    messaging.getNewConversationButtonTitle('operator', 0),
    'Add staff guides or families to start messaging',
  )
  assert.equal(
    messaging.getNewConversationButtonTitle('parent', 0),
    'No recipients available yet',
  )
  assert.equal(
    messaging.getNewConversationButtonTitle('teacher_guide', 0),
    'No recipients available yet',
  )
  assert.equal(
    messaging.getNewConversationButtonTitle('student', 0),
    'No recipients available yet',
  )
})

test('getNewConversationButtonTitle returns undefined when recipients are present', () => {
  assert.equal(messaging.getNewConversationButtonTitle('operator', 1), undefined)
  assert.equal(messaging.getNewConversationButtonTitle('parent', 2), undefined)
  assert.equal(messaging.getNewConversationButtonTitle('teacher_guide', 5), undefined)
  assert.equal(messaging.getNewConversationButtonTitle('student', 1), undefined)
})

test('ChatWorkspace.tsx implements role-based empty states and guidance', () => {
  const source = fs.readFileSync(file('src/components/messaging/ChatWorkspace.tsx'), 'utf8')

  // Inspects role prop
  assert.ok(
    source.includes('role') && source.includes('getEmptyInboxCopy(role, recipients.length)'),
    'ChatWorkspace must use role-aware empty inbox copy helper',
  )

  // + New button stays enabled (v1.15.21): recipients can also come from existing conversations,
  // so the dialog always opens and explains itself when nobody is available.
  assert.ok(source.includes('onClick={() => setShowNew(true)}'), 'ChatWorkspace + New button must open the new message dialog')
  assert.ok(!source.includes('disabled={recipients.length === 0}'), 'ChatWorkspace + New button must not be locked on an empty recipient list')

  // Right-hand main pane operator empty state condition
  assert.ok(
    source.includes("conversations.length === 0 && recipients.length === 0 && role === 'operator'"),
    'ChatWorkspace must condition operator pane empty state on zero conversations, zero recipients, and operator role',
  )

  // Operator empty state heading and subtitle
  assert.ok(
    source.includes('Direct messaging is ready'),
    'ChatWorkspace operator pane must render "Direct messaging is ready" heading',
  )
  assert.ok(
    source.includes('Once staff guides or families are added to your school, you can send 1:1 direct messages here as the School Office.'),
    'ChatWorkspace operator pane must render School Office guidance subtitle',
  )

  // Operator quick actions
  assert.ok(
    source.includes('href="/staff"') && source.includes('Manage Staff Guides'),
    'ChatWorkspace operator pane must provide a link to /staff with "Manage Staff Guides"',
  )
  assert.ok(
    source.includes('href="/families"') && source.includes('View Families'),
    'ChatWorkspace operator pane must provide a link to /families with "View Families"',
  )
  assert.ok(
    source.includes("setTab('announcements')") && source.includes('Post School Announcement'),
    'ChatWorkspace operator pane must provide a button to switch to announcements tab',
  )

  // Preserves existing fallback pane for other roles / non-empty states
  assert.ok(
    source.includes('Select a conversation') &&
      source.includes('Choose a thread on the left, or start a new one.'),
    'ChatWorkspace must preserve default thread selection fallback for other states',
  )
})

test('ChatWorkspace.tsx complies with anti-slop and zero-sparkle guidelines', () => {
  const source = fs.readFileSync(file('src/components/messaging/ChatWorkspace.tsx'), 'utf8')

  const slopPatterns = [
    /sparkle/i,
    /magic/i,
    /wand/i,
    /✨/,
    /🪄/,
    /from-purple/i,
    /to-indigo/i,
    /bg-gradient-to/i,
  ]

  for (const pattern of slopPatterns) {
    assert.ok(
      !pattern.test(source),
      `ChatWorkspace.tsx must not contain slop pattern matching ${pattern}`,
    )
  }
})
