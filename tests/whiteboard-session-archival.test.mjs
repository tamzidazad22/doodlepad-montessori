import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

test('LearningWorkspace renders Session Materials & Whiteboard Snapshots section and CTAs', () => {
  const src = readSource('src/components/LearningWorkspace.tsx')

  // Section title
  assert.ok(
    src.includes('Session Materials & Whiteboard Snapshots'),
    'LearningWorkspace must include "Session Materials & Whiteboard Snapshots" section',
  )

  // Prominent Launch Live Whiteboard link
  assert.ok(
    src.includes('Launch Live Whiteboard'),
    'LearningWorkspace must include "Launch Live Whiteboard" button/link',
  )
  assert.ok(
    src.includes('whiteboardHref(s.id, s.class_id)'),
    'LearningWorkspace must use whiteboardHref(s.id, s.class_id) to deep-link to session board',
  )

  // Teacher board snapshot preview & view full size
  assert.ok(
    src.includes('Teacher Board Snapshot'),
    'LearningWorkspace must render Teacher Board Snapshot label',
  )
  assert.ok(
    src.includes('View full size'),
    'LearningWorkspace must render "View full size" button for snapshots',
  )

  // Student Whiteboard Drawings
  assert.ok(
    src.includes('Student Whiteboard Drawings'),
    'LearningWorkspace must render Student Whiteboard Drawings subsection',
  )

  // Upload student work / photo action
  assert.ok(
    src.includes('Upload Student Work / Photo'),
    'LearningWorkspace must render "Upload Student Work / Photo" action button',
  )
  assert.ok(
    src.includes('handleUploadStudentWork'),
    'LearningWorkspace must wire handleUploadStudentWork handler',
  )
  assert.ok(
    src.includes('action: \'student_work\''),
    'LearningWorkspace must post action: "student_work" to persist student evidence',
  )

  // Full preview modal dialog
  assert.ok(
    src.includes('fullPreview &&'),
    'LearningWorkspace must render fullPreview lightbox modal',
  )
})

test('WhiteboardClient renders View in Session Schedule link after saving', () => {
  const src = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  assert.ok(
    src.includes('View in Session Schedule'),
    'WhiteboardClient must render "View in Session Schedule" link after save',
  )
  assert.ok(
    src.includes('/sessions?session='),
    'WhiteboardClient link must target /sessions?session=...',
  )
})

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
