import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')

const rolesSrc = readFileSync(resolve(root, 'src/lib/auth/roles.ts'), 'utf8')
const studentSessionsSrc = readFileSync(resolve(root, 'src/components/StudentSessions.tsx'), 'utf8')
const assignmentsSrc = readFileSync(resolve(root, 'src/app/(dashboard)/assignments/AssignmentsClient.tsx'), 'utf8')

test('Student role can access /whiteboard', () => {
  assert.match(rolesSrc, /student.*\/whiteboard/s)
})

test('Student role can access /student-work/whiteboard', () => {
  assert.match(rolesSrc, /student.*\/student-work/s)
})

test('StudentSessions links to /student-work/whiteboard', () => {
  assert.match(studentSessionsSrc, /\/student-work\/whiteboard\?session=/)
})

test('AssignmentsClient has no emoji slate buttons in template materials', () => {
  assert.doesNotMatch(assignmentsSrc, /🎨 Start Working on My Slate/)
  assert.doesNotMatch(assignmentsSrc, /✏️ Resume My Slate/)
  assert.doesNotMatch(assignmentsSrc, /📄/)
})
