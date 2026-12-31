import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

test('learning-workspace route supports action: student_work', () => {
  const src = readSource('src/app/api/learning-workspace/route.ts')

  assert.ok(
    src.includes("b.action === 'student_work'"),
    'learning-workspace route must handle b.action === "student_work"',
  )
  assert.ok(
    src.includes('learning_work'),
    'student_work action must upsert into learning_work',
  )
  assert.ok(
    src.includes('whiteboard_work'),
    'student_work action must append image resources to activity_snapshot.whiteboard_work',
  )
})

test('learning-files/[id] route authorizes files in whiteboard_work', () => {
  const src = readSource('src/app/api/learning-files/[id]/route.ts')

  assert.ok(
    src.includes('whiteboard_work'),
    'learning-files route must authorize files referenced in session activity_snapshot.whiteboard_work',
  )
})
