import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))

test('messaging-server.ts contains operator participant resolution', () => {
  const source = fs.readFileSync(file('src/lib/messaging-server.ts'), 'utf8')

  // Verify resolveParticipants queries schools table for operator_id
  assert.ok(
    source.includes("admin.from('schools').select('operator_id, name').in('operator_id', unknown)"),
    'resolveParticipants must query schools for operator_id in unknown participant set',
  )

  // Verify operator directory resolution formatting
  assert.ok(
    source.includes("sch.name ? `${sch.name.trim()} Office` : 'School Office'") ||
      source.includes("`${sch.name ? sch.name.trim() : 'School'} Office`"),
    'resolveParticipants must format operator name as "<School> Office"',
  )
  assert.ok(
    source.includes("role: 'operator'"),
    'resolveParticipants must assign role: operator',
  )
})

test('messaging-server.ts allows parents to message School Office', () => {
  const source = fs.readFileSync(file('src/lib/messaging-server.ts'), 'utf8')

  // parentRecipients should query schools
  assert.ok(
    source.includes("from('schools')") && source.includes("select('id, name, operator_id')"),
    'parentRecipients must query schools for operator_id',
  )

  // parentRecipients should include operator recipient
  assert.ok(
    source.includes("subtitle: 'School Office'"),
    'parentRecipients must include School Office subtitle',
  )
})

test('messaging-server.ts allows teachers to message School Office', () => {
  const source = fs.readFileSync(file('src/lib/messaging-server.ts'), 'utf8')

  // teacherRecipients should query school by w.schoolId
  assert.ok(
    source.includes(".eq('id', w.schoolId)"),
    'teacherRecipients must query school for the teacher workspace',
  )

  // teacherRecipients should include operator recipient
  assert.ok(
    source.includes("school.operator_id"),
    'teacherRecipients must include school.operator_id',
  )
})

test('messaging-server.ts operatorRecipients auto-links unlinked family user_id matching auth users', () => {
  const source = fs.readFileSync(file('src/lib/messaging-server.ts'), 'utf8')

  // Verify operatorRecipients selects email
  assert.ok(
    source.includes(".select('id, name, email, user_id')"),
    'operatorRecipients must select family email',
  )

  // Verify auth user lookup and update
  assert.ok(
    source.includes('listUsers'),
    'operatorRecipients must inspect auth users to match unlinked family email',
  )
  assert.ok(
    source.includes("from('families').update({ user_id: matchedUserId }).eq('id', f.id)"),
    'operatorRecipients must update families table with matched user_id',
  )
})

test('ChatWorkspace.tsx renders conversations cleanly and defensively', () => {
  const source = fs.readFileSync(file('src/components/messaging/ChatWorkspace.tsx'), 'utf8')

  // Safe fallback for role metadata
  assert.ok(
    source.includes('ROLE_META.operator'),
    'ChatWorkspace must provide fallback to ROLE_META.operator',
  )
  // Ensure unread badge and timestamps are rendered
  assert.ok(
    source.includes('formatMessageTimestamp'),
    'ChatWorkspace must format message timestamps',
  )
})
