import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

test('WhiteboardClient implements Primary Classroom Mode Switcher for teacher', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  // Primary modes
  assert.ok(
    clientSource.includes('Individual Slates (Private Desks)'),
    'Must render Individual Slates (Private Desks) primary mode option',
  )
  assert.ok(
    clientSource.includes('Collaborative Canvas'),
    'Must render Collaborative Canvas primary mode option',
  )
  assert.ok(
    !clientSource.toLowerCase().includes('miro'),
    'WhiteboardClient must not contain any Miro branding or mentions',
  )
  assert.ok(
    clientSource.includes('aria-label="Classroom mode"'),
    'Must have role="tablist" with aria-label="Classroom mode"',
  )
})

test('WhiteboardClient implements secondary sub-view pills and guidance caption for Individual Slates', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  // Sub-views for individual slates
  assert.ok(
    clientSource.includes('Teacher Board'),
    'Must render Teacher Board sub-view pill',
  )
  assert.ok(
    clientSource.includes('Student Grid View'),
    'Must render Student Grid View sub-view pill',
  )
  assert.ok(
    clientSource.includes('Split Screen'),
    'Must render Split Screen sub-view pill',
  )

  // Guidance caption for Individual Slates
  assert.ok(
    clientSource.includes(
      'Independent practice · Each student works on their own board while you monitor progress in real-time.',
    ),
    'Must render gentle guidance caption for Individual Slates',
  )

  // Retains Broadcast Board and Save to Session actions
  assert.ok(
    clientSource.includes('Broadcast Board'),
    'Must keep Broadcast Board button',
  )
  assert.ok(
    clientSource.includes('Save to Session'),
    'Must keep Save to Session button',
  )
})

test('WhiteboardClient implements Collaborative Canvas mode hiding individual slates controls', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  // Guidance caption for Collaborative Canvas
  assert.ok(
    clientSource.includes(
      'Group workshop · Everyone is working together on one shared board with stickies, objects, images, and live cursors.',
    ),
    'Must render gentle guidance caption for Collaborative Canvas',
  )

  // Renders SharedBoardPanel in collaborative mode
  assert.ok(
    clientSource.includes("<SharedBoardPanel"),
    'Must render SharedBoardPanel when collaborative canvas is active',
  )

  // Preserves view restoration when toggling modes or using onSwitchView
  assert.ok(
    clientSource.includes('lastIndividualView'),
    'Must remember and restore lastIndividualView when returning from collaborative canvas',
  )
})

test('WhiteboardClient implements Student View invitation banner and clear tab labels', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  // Prominent banner invitation for students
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

  // Clear tab labels for students
  assert.ok(
    clientSource.includes('My Private Slate'),
    'Must label student personal slate as "My Private Slate"',
  )
  assert.ok(
    clientSource.includes('Shared Class Canvas'),
    'Must label collaborative board as "Shared Class Canvas"',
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
