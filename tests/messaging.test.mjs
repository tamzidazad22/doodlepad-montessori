import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const m = loadTypescript(fileURLToPath(new URL('../src/lib/messaging.ts', import.meta.url)))

// ---------------------------------------------------------------------------
// validateMessagePayload
// ---------------------------------------------------------------------------

test('validateMessagePayload accepts a message with a body', () => {
  const result = m.validateMessagePayload({ conversationId: 'c1', body: '  Hello there  ' })
  assert.equal(result.valid, true)
  assert.equal(result.value.conversationId, 'c1')
  assert.equal(result.value.body, 'Hello there')
  assert.deepEqual(result.value.attachments, [])
})

test('validateMessagePayload accepts conversation_id snake_case too', () => {
  const result = m.validateMessagePayload({ conversation_id: 'c2', body: 'hi' })
  assert.equal(result.valid, true)
  assert.equal(result.value.conversationId, 'c2')
})

test('validateMessagePayload rejects a missing conversation', () => {
  const result = m.validateMessagePayload({ body: 'hi' })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => /conversation/i.test(e)))
})

test('validateMessagePayload rejects an empty message with no attachment', () => {
  const result = m.validateMessagePayload({ conversationId: 'c1', body: '   ' })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => /attachment/i.test(e)))
})

test('validateMessagePayload accepts an attachment-only message', () => {
  const result = m.validateMessagePayload({
    conversationId: 'c1',
    body: '',
    attachments: [{ name: 'photo.jpg', url: 'https://x/p.jpg', type: 'image/jpeg', size: 1200 }],
  })
  assert.equal(result.valid, true)
  assert.equal(result.value.attachments.length, 1)
  assert.equal(result.value.attachments[0].name, 'photo.jpg')
  assert.equal(result.value.attachments[0].size, 1200)
})

test('validateMessagePayload drops malformed attachments', () => {
  const result = m.validateMessagePayload({
    conversationId: 'c1',
    body: 'ok',
    attachments: [{ name: 'no-url' }, { url: 'no-name' }, 'nope', { name: 'good', url: 'u' }],
  })
  assert.equal(result.valid, true)
  assert.equal(result.value.attachments.length, 1)
  assert.equal(result.value.attachments[0].name, 'good')
})

test('validateMessagePayload rejects an over-long body', () => {
  const result = m.validateMessagePayload({
    conversationId: 'c1',
    body: 'a'.repeat(m.MESSAGE_BODY_MAX + 1),
  })
  assert.equal(result.valid, false)
})

test('validateMessagePayload rejects non-objects', () => {
  assert.equal(m.validateMessagePayload(null).valid, false)
  assert.equal(m.validateMessagePayload('nope').valid, false)
})

// ---------------------------------------------------------------------------
// computeUnreadCount
// ---------------------------------------------------------------------------

const messages = [
  { id: '1', sender_id: 'guide', read_by: ['guide', 'me'], body: 'a' },
  { id: '2', sender_id: 'guide', read_by: ['guide'], body: 'b' },
  { id: '3', sender_id: 'me', read_by: ['me'], body: 'c' },
  { id: '4', sender_id: 'guide', read_by: [], body: 'd' },
]

test('computeUnreadCount counts unread messages from others only', () => {
  assert.equal(m.computeUnreadCount(messages, 'me'), 2)
})

test('computeUnreadCount ignores the user’s own messages', () => {
  // From the guide's perspective, message 3 (from "me") is unread.
  assert.equal(m.computeUnreadCount(messages, 'guide'), 1)
})

test('computeUnreadCount handles empty and invalid input', () => {
  assert.equal(m.computeUnreadCount([], 'me'), 0)
  assert.equal(m.computeUnreadCount(messages, ''), 0)
})

// ---------------------------------------------------------------------------
// filterConversationsForUser
// ---------------------------------------------------------------------------

const conversations = [
  { id: 'a', participant_ids: ['me', 'guide'], last_message_at: '2026-11-21T10:00:00Z', created_at: '2026-11-20T10:00:00Z' },
  { id: 'b', participant_ids: ['other', 'guide'], last_message_at: '2026-11-22T10:00:00Z', created_at: '2026-11-20T10:00:00Z' },
  { id: 'c', participant_ids: ['me', 'other'], last_message_at: '2026-11-23T10:00:00Z', created_at: '2026-11-20T10:00:00Z' },
]

test('filterConversationsForUser keeps only threads the user is in', () => {
  const result = m.filterConversationsForUser(conversations, 'me')
  assert.deepEqual(
    result.map((c) => c.id),
    ['c', 'a'],
  )
})

test('filterConversationsForUser sorts newest activity first', () => {
  const result = m.filterConversationsForUser(conversations, 'guide')
  assert.deepEqual(
    result.map((c) => c.id),
    ['b', 'a'],
  )
})

test('filterConversationsForUser returns empty for unknown user', () => {
  assert.deepEqual(m.filterConversationsForUser(conversations, 'nobody'), [])
})

// ---------------------------------------------------------------------------
// formatMessageTimestamp
// ---------------------------------------------------------------------------

test('formatMessageTimestamp shows a time for today', () => {
  // Build both instants from local components so the same-calendar-day check is timezone independent.
  const now = new Date(2026, 10, 21, 18, 0)
  const out = m.formatMessageTimestamp(new Date(2026, 10, 21, 9, 30).toISOString(), now)
  assert.match(out, /\d{2}:\d{2}/)
})

test('formatMessageTimestamp shows a weekday within the last week', () => {
  const now = new Date('2026-11-21T18:00:00Z')
  const out = m.formatMessageTimestamp('2026-11-19T09:30:00Z', now)
  assert.match(out, /^[A-Z][a-z]{2}$/)
})

test('formatMessageTimestamp shows a date for older messages', () => {
  const now = new Date('2026-11-21T18:00:00Z')
  const out = m.formatMessageTimestamp('2026-10-01T09:30:00Z', now)
  assert.match(out, /Oct/)
})

test('formatMessageTimestamp returns empty for invalid input', () => {
  assert.equal(m.formatMessageTimestamp('not-a-date'), '')
})

// ---------------------------------------------------------------------------
// decorateConversation
// ---------------------------------------------------------------------------

test('decorateConversation resolves the other participant and unread count', () => {
  const directory = {
    guide: { id: 'guide', name: 'Elena Rivera', role: 'teacher_guide' },
    me: { id: 'me', name: 'Amara Okafor', role: 'parent' },
  }
  const convo = conversations[0] // a: me + guide
  const decorated = m.decorateConversation(
    convo,
    [
      { id: '1', conversation_id: 'a', sender_id: 'guide', read_by: [], body: 'Hi', attachments: [], created_at: '2026-11-21T09:00:00Z' },
    ],
    'me',
    directory,
  )
  assert.equal(decorated.displayTitle, 'Elena Rivera')
  assert.equal(decorated.unreadCount, 1)
  assert.equal(decorated.lastMessagePreview, 'Hi')
  assert.equal(decorated.otherParticipants[0].role, 'teacher_guide')
})

test('demo data is self-consistent', () => {
  const convos = m.demoConversations()
  const msgs = m.demoMessages()
  for (const msg of msgs) {
    assert.ok(convos.some((c) => c.id === msg.conversation_id), `message ${msg.id} has a conversation`)
  }
})

test('decorateConversation formats operator office conversations with parents', () => {
  const directory = {
    'usr-operator-1': { id: 'usr-operator-1', name: 'School Office', role: 'operator' },
    'usr-parent-1': { id: 'usr-parent-1', name: 'David Lin', role: 'parent', subtitle: 'Maya’s parent' },
  }
  const convo = {
    id: 'c-office-parent',
    participant_ids: ['usr-operator-1', 'usr-parent-1'],
    last_message_at: '2026-11-21T11:00:00Z',
    created_at: '2026-11-20T10:00:00Z',
  }
  const decorated = m.decorateConversation(
    convo,
    [
      {
        id: 'm1',
        conversation_id: 'c-office-parent',
        sender_id: 'usr-parent-1',
        read_by: [],
        body: 'Will Maya need to bring rubber boots tomorrow?',
        attachments: [],
        created_at: '2026-11-21T11:00:00Z',
      },
    ],
    'usr-operator-1',
    directory,
  )
  assert.equal(decorated.displayTitle, 'David Lin')
  assert.equal(decorated.unreadCount, 1)
  assert.equal(decorated.otherParticipants[0].role, 'parent')
  assert.equal(decorated.otherParticipants[0].subtitle, 'Maya’s parent')
})

test('decorateConversation formats School Office title from parent view', () => {
  const directory = {
    'usr-operator-1': { id: 'usr-operator-1', name: 'Doodlepad Academy Office', role: 'operator' },
    'usr-parent-1': { id: 'usr-parent-1', name: 'David Lin', role: 'parent', subtitle: 'Maya’s parent' },
  }
  const convo = {
    id: 'c-office-parent',
    participant_ids: ['usr-operator-1', 'usr-parent-1'],
    last_message_at: '2026-11-21T11:00:00Z',
    created_at: '2026-11-20T10:00:00Z',
  }
  const decorated = m.decorateConversation(
    convo,
    [],
    'usr-parent-1',
    directory,
  )
  assert.equal(decorated.displayTitle, 'Doodlepad Academy Office')
  assert.equal(decorated.otherParticipants[0].role, 'operator')
})

