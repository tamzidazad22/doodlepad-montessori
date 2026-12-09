import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

test('WhiteboardClient implements unified classroom tabs for teacher', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  // Consolidated classroom tabs
  assert.ok(
    clientSource.includes('Teacher Board'),
    'Must render Teacher Board tab',
  )
  assert.ok(
    clientSource.includes('Student Grid View'),
    'Must render Student Grid View tab',
  )
  assert.ok(
    clientSource.includes('Split Screen'),
    'Must render Split Screen tab',
  )
  assert.ok(
    clientSource.includes('Collaborative Canvas'),
    'Must render Collaborative Canvas tab',
  )
  assert.ok(
    clientSource.includes('Individual Slates (Private Desks)'),
    'Must reference Individual Slates (Private Desks) in tab title',
  )
  assert.ok(
    clientSource.includes('aria-label="Classroom mode"'),
    'Must have role="tablist" with aria-label="Classroom mode"',
  )
  assert.ok(
    !clientSource.toLowerCase().includes('miro'),
    'WhiteboardClient must not contain any Miro branding or mentions',
  )
})

test('WhiteboardClient removes old redundant Mode: guidance banners', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  assert.ok(
    !clientSource.includes('Independent practice · Each student works on their own board while you monitor progress in real-time.'),
    'Old "Mode: Independent practice" guidance banner must be removed',
  )
  assert.ok(
    !clientSource.includes('Group workshop · Everyone is working together on one shared board with stickies, objects, images, and live cursors.'),
    'Old "Mode: Group workshop" guidance banner must be removed',
  )
})

test('WhiteboardClient retains essential teacher controls', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  assert.ok(
    clientSource.includes('Broadcast Board'),
    'Must keep Broadcast Board button',
  )
  assert.ok(
    clientSource.includes('Save to Session'),
    'Must keep Save to Session button',
  )
  assert.ok(
    clientSource.includes('<SharedBoardPanel'),
    'Must render SharedBoardPanel when collaborative canvas is active',
  )
  assert.ok(
    clientSource.includes('lastIndividualView'),
    'Must remember and restore lastIndividualView when returning from collaborative canvas',
  )
  assert.ok(
    clientSource.includes('settingsOpen') &&
      clientSource.includes('Hide Settings') &&
      clientSource.includes('Show Settings'),
    'WhiteboardClient must implement collapsible settings with Hide/Show Settings',
  )
})

test('WhiteboardClient implements accessible collapsible settings', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  assert.ok(
    clientSource.includes('settingsOpen') &&
      clientSource.includes('Hide Settings') &&
      clientSource.includes('Show Settings') &&
      clientSource.includes('aria-expanded'),
    'WhiteboardClient must implement collapsible settings with accessible aria-expanded button',
  )
})

test('WhiteboardClient implements Student View invitation banner and clear tab labels', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  assert.ok(
    clientSource.includes(
      '📢 Teacher opened the Shared Class Canvas — all students collaborate together',
    ),
    'Must render prominent banner when teacher enables shared collaborative canvas',
  )
  assert.ok(
    clientSource.includes('Join Shared Canvas'),
    'Must render Join Shared Canvas CTA button in invitation banner',
  )
  assert.ok(
    clientSource.includes('My Private Slate'),
    'Must label student personal slate as "My Private Slate"',
  )
  assert.ok(
    clientSource.includes('Shared Class Canvas'),
    'Must label collaborative board as "Shared Class Canvas"',
  )
})
