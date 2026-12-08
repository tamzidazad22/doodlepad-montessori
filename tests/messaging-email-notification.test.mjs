import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))

const templates = loadTypescript(path('src/lib/email-templates.ts'))
const messagingServer = loadTypescript(path('src/lib/messaging-server.ts'))

// ---------------------------------------------------------------------------
// messageNotificationEmail
// ---------------------------------------------------------------------------

test('messageNotificationEmail generates subject, html, and text with correct styling and content', () => {
  const result = templates.messageNotificationEmail({
    schoolName: 'Oak Tree Academy',
    senderName: 'Sarah Guide',
    messageSnippet: 'Hello! Please remember to bring art supplies tomorrow.',
    url: 'https://doodlepad.test/parents/messages?conversationId=conv_1',
    logoUrl: 'https://doodlepad.test/logo.png',
  })

  assert.equal(result.subject, 'Oak Tree Academy: New message from Sarah Guide')
  assert.ok(result.text.includes('Sarah Guide'))
  assert.ok(result.text.includes('Hello! Please remember to bring art supplies tomorrow.'))
  assert.ok(result.text.includes('https://doodlepad.test/parents/messages?conversationId=conv_1'))

  // HTML checks
  assert.ok(result.html.includes('Oak Tree Academy'))
  assert.ok(result.html.includes('New message from Sarah Guide'))
  assert.ok(result.html.includes('https://doodlepad.test/logo.png'))
  assert.ok(result.html.includes('Hello! Please remember to bring art supplies tomorrow.'))
  assert.ok(result.html.includes('Open Message on Doodlepad'))
  assert.ok(result.html.includes('href="https://doodlepad.test/parents/messages?conversationId=conv_1"'))

  // Styled card styling checks
  assert.ok(result.html.includes('background: #f8fafc'))
  assert.ok(result.html.includes('border: 1px solid #e2e8f0'))
  assert.ok(result.html.includes('border-radius: 12px'))
  assert.ok(result.html.includes('white-space: pre-wrap'))

  // Throttling grouping footer
  assert.ok(result.text.includes('To keep your inbox clean, notifications are grouped during active conversations. Sign in to see the full discussion.'))
  assert.ok(result.html.includes('To keep your inbox clean, notifications are grouped during active conversations. Sign in to see the full discussion.'))
})

test('messageNotificationEmail falls back to defaults when school and sender are blank', () => {
  const result = templates.messageNotificationEmail({
    schoolName: '',
    senderName: '',
    messageSnippet: 'Checking in',
    url: 'https://doodlepad.test/messages',
  })

  assert.equal(result.subject, 'Your school: New message from Someone')
  assert.ok(result.html.includes('Your school'))
  assert.ok(result.html.includes('New message from Someone'))
  assert.ok(result.text.includes('Someone'))
})

test('messageNotificationEmail escapes special HTML characters in inputs', () => {
  const result = templates.messageNotificationEmail({
    schoolName: '<Script> & "School"',
    senderName: 'Alice & Bob <al@b.com>',
    messageSnippet: 'Danger: <script>alert(1)</script> & "quotes"',
    url: 'https://doodlepad.test/messages?a=1&b=2',
  })

  assert.ok(!result.html.includes('<Script>'))
  assert.ok(result.html.includes('&lt;Script&gt; &amp; &quot;School&quot;'))
  assert.ok(!result.html.includes('<script>alert(1)</script>'))
  assert.ok(result.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'))
  assert.ok(result.html.includes('Alice &amp; Bob &lt;al@b.com&gt;'))
  assert.ok(result.html.includes('https://doodlepad.test/messages?a=1&amp;b=2'))
})

// ---------------------------------------------------------------------------
// buildMessageNotificationUrl
// ---------------------------------------------------------------------------

test('buildMessageNotificationUrl constructs role-specific URLs', () => {
  const origin = 'https://doodlepad.test'
  const id = 'conv-123'

  assert.equal(
    messagingServer.buildMessageNotificationUrl(origin, 'parent', id),
    'https://doodlepad.test/parents/messages?conversationId=conv-123',
  )
  assert.equal(
    messagingServer.buildMessageNotificationUrl(origin, 'teacher_guide', id),
    'https://doodlepad.test/teacher-messages?conversationId=conv-123',
  )
  assert.equal(
    messagingServer.buildMessageNotificationUrl(origin, 'student', id),
    'https://doodlepad.test/student-messages?conversationId=conv-123',
  )
  assert.equal(
    messagingServer.buildMessageNotificationUrl(origin, 'operator', id),
    'https://doodlepad.test/parents?tab=messages&conversationId=conv-123',
  )
  assert.equal(
    messagingServer.buildMessageNotificationUrl(origin, 'unknown_role', id),
    'https://doodlepad.test/parents/messages?conversationId=conv-123',
  )
})

test('buildMessageNotificationUrl strips trailing slash from origin and encodes conversation ID', () => {
  const originWithSlash = 'https://doodlepad.test///'
  const complexId = 'room 101/special?session=yes'

  const url = messagingServer.buildMessageNotificationUrl(originWithSlash, 'parent', complexId)
  assert.equal(
    url,
    'https://doodlepad.test/parents/messages?conversationId=room%20101%2Fspecial%3Fsession%3Dyes',
  )
})

// ---------------------------------------------------------------------------
// formatMessageSnippet
// ---------------------------------------------------------------------------

test('formatMessageSnippet trims and returns normal message text', () => {
  assert.equal(
    messagingServer.formatMessageSnippet('   Hello from Doodlepad!   '),
    'Hello from Doodlepad!',
  )
})

test('formatMessageSnippet truncates messages longer than 280 characters with ellipsis', () => {
  const exact280 = 'a'.repeat(280)
  assert.equal(messagingServer.formatMessageSnippet(exact280), exact280)

  const over280 = 'b'.repeat(290)
  const formatted = messagingServer.formatMessageSnippet(over280)
  assert.equal(formatted.length, 281) // 280 characters + '…'
  assert.equal(formatted, `${'b'.repeat(280)}…`)
})

test('formatMessageSnippet handles attachment-only messages', () => {
  assert.equal(
    messagingServer.formatMessageSnippet('', [{ name: 'permission-slip.pdf' }]),
    'Sent an attachment: permission-slip.pdf',
  )
  assert.equal(
    messagingServer.formatMessageSnippet(null, [{ name: '' }]),
    'Sent an attachment: Attachment',
  )
  assert.equal(
    messagingServer.formatMessageSnippet('   ', [
      { name: 'photo1.jpg' },
      { name: 'photo2.jpg' },
    ]),
    'Sent 2 attachments: photo1.jpg',
  )
})

test('formatMessageSnippet handles empty messages', () => {
  assert.equal(messagingServer.formatMessageSnippet(null), 'Sent a message')
  assert.equal(messagingServer.formatMessageSnippet(undefined), 'Sent a message')
  assert.equal(messagingServer.formatMessageSnippet(''), 'Sent a message')
  assert.equal(messagingServer.formatMessageSnippet('   ', []), 'Sent a message')
})

// ---------------------------------------------------------------------------
// notifyConversationParticipantsOfMessage
// ---------------------------------------------------------------------------

test('notifyConversationParticipantsOfMessage returns early when email is not configured', async () => {
  const instance = loadTypescript(path('src/lib/messaging-server.ts'), {
    '@/lib/email': {
      emailConfigured: () => false,
      sendEmail: async () => ({ sent: false, reason: 'not_configured', message: '' }),
    },
  })

  const result = await instance.notifyConversationParticipantsOfMessage({
    origin: 'https://doodlepad.test',
    conversation: {
      id: 'c1',
      school_id: 's1',
      participant_ids: ['sender_1', 'recipient_1'],
    },
    message: {
      id: 'm1',
      conversation_id: 'c1',
      sender_id: 'sender_1',
      sender_name: 'Sender',
      body: 'Hi',
    },
    senderUserId: 'sender_1',
  })

  assert.deepEqual(result, { sent: 0, skipped: 0, throttled: 0 })
})

test('notifyConversationParticipantsOfMessage returns early when no other participants exist', async () => {
  const instance = loadTypescript(path('src/lib/messaging-server.ts'), {
    '@/lib/email': {
      emailConfigured: () => true,
      sendEmail: async () => ({ sent: true, id: 'email_1' }),
    },
  })

  const result = await instance.notifyConversationParticipantsOfMessage({
    origin: 'https://doodlepad.test',
    conversation: {
      id: 'c1',
      school_id: 's1',
      participant_ids: ['sender_1'],
    },
    message: {
      id: 'm1',
      conversation_id: 'c1',
      sender_id: 'sender_1',
      sender_name: 'Sender',
      body: 'Hi',
    },
    senderUserId: 'sender_1',
  })

  assert.deepEqual(result, { sent: 0, skipped: 0, throttled: 0 })
})

test('notifyConversationParticipantsOfMessage notifies participants excluding the sender', async () => {
  const sentEmails = []

  const mockAdmin = {
    from: (table) => ({
      select: () => ({
        eq: (col, val) => ({
          maybeSingle: async () => {
            if (table === 'schools' && col === 'id' && val === 's1') {
              return {
                data: {
                  id: 's1',
                  name: 'Horizon Academy',
                  logo_url: 'https://doodlepad.test/logo.png',
                  contact_email: 'office@horizon.test',
                },
              }
            }
            if (table === 'families' && col === 'user_id' && val === 'parent_user') {
              return { data: { email: 'parent@home.test' } }
            }
            return { data: null }
          },
        }),
      }),
    }),
    auth: {
      admin: {
        getUserById: async (id) => {
          if (id === 'parent_user') {
            return {
              data: {
                user: {
                  id: 'parent_user',
                  email: 'parent@home.test',
                  app_metadata: { role: 'parent' },
                },
              },
            }
          }
          if (id === 'teacher_user') {
            return {
              data: {
                user: {
                  id: 'teacher_user',
                  email: 'teacher@school.test',
                  app_metadata: { role: 'teacher_guide' },
                },
              },
            }
          }
          return { data: { user: null } }
        },
      },
    },
  }

  const instance = loadTypescript(path('src/lib/messaging-server.ts'), {
    '@/lib/email': {
      emailConfigured: () => true,
      sendEmail: async (input) => {
        sentEmails.push(input)
        return { sent: true, id: `email_${sentEmails.length}` }
      },
    },
    '@/lib/supabase/admin': {
      createAdminClient: () => mockAdmin,
    },
  })

  const result = await instance.notifyConversationParticipantsOfMessage({
    origin: 'https://doodlepad.test',
    conversation: {
      id: 'c1',
      school_id: 's1',
      participant_ids: ['sender_1', 'parent_user', 'teacher_user'],
    },
    message: {
      id: 'm1',
      conversation_id: 'c1',
      sender_id: 'sender_1',
      sender_name: 'Director Jane',
      body: 'Welcome to the new school term!',
    },
    senderUserId: 'sender_1',
  })

  assert.deepEqual(result, { sent: 2, skipped: 0, throttled: 0 })
  assert.equal(sentEmails.length, 2)

  // Verify sender is excluded
  assert.ok(sentEmails.every((e) => e.to !== 'sender_1'))

  // Verify parent recipient
  const parentEmail = sentEmails.find((e) => e.to === 'parent@home.test')
  assert.ok(parentEmail)
  assert.equal(parentEmail.replyTo, 'office@horizon.test')
  assert.equal(parentEmail.subject, 'Horizon Academy: New message from Director Jane')
  assert.ok(parentEmail.html.includes('/parents/messages?conversationId=c1'))

  // Verify teacher recipient
  const teacherEmail = sentEmails.find((e) => e.to === 'teacher@school.test')
  assert.ok(teacherEmail)
  assert.equal(teacherEmail.subject, 'Horizon Academy: New message from Director Jane')
  assert.ok(teacherEmail.html.includes('/teacher-messages?conversationId=c1'))
})

test('notifyConversationParticipantsOfMessage is resilient to recipient errors', async () => {
  const sentEmails = []

  const mockAdmin = {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null }),
        }),
      }),
    }),
    auth: {
      admin: {
        getUserById: async (id) => {
          if (id === 'good_user') {
            return {
              data: {
                user: { id: 'good_user', email: 'good@test.com', app_metadata: { role: 'parent' } },
              },
            }
          }
          if (id === 'error_user') {
            return {
              data: {
                user: { id: 'error_user', email: 'fail@test.com', app_metadata: { role: 'parent' } },
              },
            }
          }
          return { data: { user: null } }
        },
      },
    },
  }

  const instance = loadTypescript(path('src/lib/messaging-server.ts'), {
    '@/lib/email': {
      emailConfigured: () => true,
      sendEmail: async (input) => {
        if (input.to === 'fail@test.com') {
          throw new Error('Network timeout')
        }
        sentEmails.push(input)
        return { sent: true, id: 'good_1' }
      },
    },
    '@/lib/supabase/admin': {
      createAdminClient: () => mockAdmin,
    },
  })

  const result = await instance.notifyConversationParticipantsOfMessage({
    origin: 'https://doodlepad.test',
    conversation: {
      id: 'c2',
      school_id: null,
      participant_ids: ['sender_1', 'good_user', 'error_user', 'invalid_no_email_user'],
    },
    message: {
      id: 'm2',
      conversation_id: 'c2',
      sender_id: 'sender_1',
      sender_name: 'Guide',
      body: 'Check in',
    },
    senderUserId: 'sender_1',
  })

  // 1 sent (good_user), 2 skipped (error_user threw, invalid_no_email_user had no email)
  assert.equal(result.sent, 1)
  assert.equal(result.skipped, 2)
  assert.equal(result.throttled, 0)
  assert.equal(sentEmails.length, 1)
  assert.equal(sentEmails[0].to, 'good@test.com')
})

// ---------------------------------------------------------------------------
// isNotificationThrottled
// ---------------------------------------------------------------------------

test('isNotificationThrottled allows messages when no previous notification was sent', () => {
  assert.equal(messagingServer.isNotificationThrottled(null), false)
  assert.equal(messagingServer.isNotificationThrottled(undefined), false)
  assert.equal(messagingServer.isNotificationThrottled(''), false)
  assert.equal(messagingServer.isNotificationThrottled('invalid-date'), false)
})

test('isNotificationThrottled correctly identifies messages within the 15-minute window as throttled', () => {
  const baseTime = 1700000000000
  const recentNotifiedAt = new Date(baseTime - 5 * 60 * 1000).toISOString() // 5 minutes ago

  // Default cooldown (15 minutes)
  assert.equal(messagingServer.isNotificationThrottled(recentNotifiedAt, undefined, baseTime), true)

  // 1 minute ago
  const oneMinAgo = new Date(baseTime - 1 * 60 * 1000).toISOString()
  assert.equal(messagingServer.isNotificationThrottled(oneMinAgo, undefined, baseTime), true)

  // 14 minutes and 59 seconds ago
  const justUnder15Min = new Date(baseTime - (15 * 60 * 1000 - 1000)).toISOString()
  assert.equal(messagingServer.isNotificationThrottled(justUnder15Min, undefined, baseTime), true)
})

test('isNotificationThrottled allows messages when more than 15 minutes have elapsed', () => {
  const baseTime = 1700000000000

  // Exactly 15 minutes
  const exactly15MinAgo = new Date(baseTime - 15 * 60 * 1000).toISOString()
  assert.equal(messagingServer.isNotificationThrottled(exactly15MinAgo, undefined, baseTime), false)

  // 16 minutes ago
  const sixteenMinAgo = new Date(baseTime - 16 * 60 * 1000).toISOString()
  assert.equal(messagingServer.isNotificationThrottled(sixteenMinAgo, undefined, baseTime), false)

  // 1 hour ago
  const oneHourAgo = new Date(baseTime - 60 * 60 * 1000).toISOString()
  assert.equal(messagingServer.isNotificationThrottled(oneHourAgo, undefined, baseTime), false)
})

// ---------------------------------------------------------------------------
// notifyConversationParticipantsOfMessage throttling
// ---------------------------------------------------------------------------

test('notifyConversationParticipantsOfMessage sends an email on the first message, throttles a message 1 minute later, and sends again after cooldown (16 minutes later)', async () => {
  const sentEmails = []
  const conversationUpdates = []

  const mockAdmin = {
    from: (table) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { id: 's1', name: 'Oak Tree Academy', contact_email: 'office@oaktree.test' },
          }),
        }),
      }),
      update: (values) => ({
        eq: async (col, val) => {
          conversationUpdates.push({ values, col, val })
          return { error: null }
        },
      }),
    }),
    auth: {
      admin: {
        getUserById: async (id) => {
          if (id === 'parent_user') {
            return {
              data: {
                user: { id: 'parent_user', email: 'parent@home.test', app_metadata: { role: 'parent' } },
              },
            }
          }
          return { data: { user: null } }
        },
      },
    },
  }

  const instance = loadTypescript(path('src/lib/messaging-server.ts'), {
    '@/lib/email': {
      emailConfigured: () => true,
      sendEmail: async (input) => {
        sentEmails.push(input)
        return { sent: true, id: `email_${sentEmails.length}` }
      },
    },
    '@/lib/supabase/admin': {
      createAdminClient: () => mockAdmin,
    },
  })

  const conversation = {
    id: 'conv_throttle_test',
    school_id: 's1',
    participant_ids: ['guide_user', 'parent_user'],
    notification_deliveries: {},
  }

  const t0 = 1700000000000 // Base timestamp

  // 1. First message: sends email
  const res1 = await instance.notifyConversationParticipantsOfMessage({
    origin: 'https://doodlepad.test',
    conversation,
    message: {
      id: 'm1',
      conversation_id: conversation.id,
      sender_id: 'guide_user',
      sender_name: 'Guide',
      body: 'Message 1',
    },
    senderUserId: 'guide_user',
    now: t0,
  })

  assert.deepEqual(res1, { sent: 1, skipped: 0, throttled: 0 })
  assert.equal(sentEmails.length, 1)
  assert.equal(conversation.notification_deliveries['parent_user'], new Date(t0).toISOString())
  assert.equal(conversationUpdates.length, 1)
  assert.equal(conversationUpdates[0].val, 'conv_throttle_test')

  // 2. Second message sent 1 minute later: throttled
  const t1 = t0 + 1 * 60 * 1000
  const res2 = await instance.notifyConversationParticipantsOfMessage({
    origin: 'https://doodlepad.test',
    conversation,
    message: {
      id: 'm2',
      conversation_id: conversation.id,
      sender_id: 'guide_user',
      sender_name: 'Guide',
      body: 'Message 2',
    },
    senderUserId: 'guide_user',
    now: t1,
  })

  assert.deepEqual(res2, { sent: 0, skipped: 0, throttled: 1 })
  assert.equal(sentEmails.length, 1) // No new email sent

  // 3. Third message sent 16 minutes after first message: sends email again after cooldown
  const t2 = t0 + 16 * 60 * 1000
  const res3 = await instance.notifyConversationParticipantsOfMessage({
    origin: 'https://doodlepad.test',
    conversation,
    message: {
      id: 'm3',
      conversation_id: conversation.id,
      sender_id: 'guide_user',
      sender_name: 'Guide',
      body: 'Message 3',
    },
    senderUserId: 'guide_user',
    now: t2,
  })

  assert.deepEqual(res3, { sent: 1, skipped: 0, throttled: 0 })
  assert.equal(sentEmails.length, 2)
  assert.equal(conversation.notification_deliveries['parent_user'], new Date(t2).toISOString())
  assert.equal(conversationUpdates.length, 2)
})

test('notifyConversationParticipantsOfMessage throttles via in-memory store fallback when notification_deliveries is missing', async () => {
  const sentEmails = []

  const mockAdmin = {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null }),
        }),
      }),
      update: () => ({
        eq: async () => ({ error: null }),
      }),
    }),
    auth: {
      admin: {
        getUserById: async (id) => ({
          data: { user: { id, email: `${id}@test.com`, app_metadata: { role: 'parent' } } },
        }),
      },
    },
  }

  const instance = loadTypescript(path('src/lib/messaging-server.ts'), {
    '@/lib/email': {
      emailConfigured: () => true,
      sendEmail: async (input) => {
        sentEmails.push(input)
        return { sent: true, id: `email_${sentEmails.length}` }
      },
    },
    '@/lib/supabase/admin': {
      createAdminClient: () => mockAdmin,
    },
  })

  const convId = 'conv_mem_test_' + Date.now()
  const conversation = {
    id: convId,
    school_id: null,
    participant_ids: ['sender_x', 'recipient_y'],
  }

  const t0 = 1700000000000
  const res1 = await instance.notifyConversationParticipantsOfMessage({
    origin: 'https://doodlepad.test',
    conversation,
    message: { id: 'm1', conversation_id: convId, sender_id: 'sender_x', sender_name: 'Sender', body: 'Hi' },
    senderUserId: 'sender_x',
    now: t0,
  })
  assert.deepEqual(res1, { sent: 1, skipped: 0, throttled: 0 })

  // 1 minute later
  const res2 = await instance.notifyConversationParticipantsOfMessage({
    origin: 'https://doodlepad.test',
    conversation,
    message: { id: 'm2', conversation_id: convId, sender_id: 'sender_x', sender_name: 'Sender', body: 'Hi 2' },
    senderUserId: 'sender_x',
    now: t0 + 60 * 1000,
  })
  assert.deepEqual(res2, { sent: 0, skipped: 0, throttled: 1 })
})
