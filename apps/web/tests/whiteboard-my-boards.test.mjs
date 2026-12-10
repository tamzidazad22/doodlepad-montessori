import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')
const wb = loadTypescript(path.join(root, 'src/lib/whiteboard.ts'))

// ---- BoardDoc title serialization -------------------------------------------------------

test('BoardDoc title: preserved through deserializeBoard when present', () => {
  const doc = wb.deserializeBoard({ template: 'blank', objects: [], title: '  My Great Board  ' })
  assert.equal(doc.title, 'My Great Board')
})

test('BoardDoc title: trimmed and truncated to 120 chars', () => {
  const longTitle = 'A'.repeat(200)
  const doc = wb.deserializeBoard({ template: 'blank', objects: [], title: longTitle })
  assert.equal(doc.title, 'A'.repeat(120))
  assert.equal(doc.title.length, 120)
})

test('BoardDoc title: absent when empty string', () => {
  const doc = wb.deserializeBoard({ template: 'blank', objects: [], title: '' })
  assert.equal(doc.title, undefined)
})

test('BoardDoc title: absent when whitespace-only', () => {
  const doc = wb.deserializeBoard({ template: 'blank', objects: [], title: '   ' })
  assert.equal(doc.title, undefined)
})

test('BoardDoc title: absent when not a string', () => {
  const doc = wb.deserializeBoard({ template: 'blank', objects: [], title: 42 })
  assert.equal(doc.title, undefined)
})

test('BoardDoc title: round-trips through serialize/deserialize', () => {
  const doc = { ...wb.createEmptyBoard('blank'), objects: [], title: 'Session: Fractions - Maple' }
  const restored = wb.deserializeBoard(wb.serializeBoard(doc))
  assert.equal(restored.title, 'Session: Fractions - Maple')
})

// ---- createEmptyBoard title parameter ---------------------------------------------------

test('createEmptyBoard: accepts optional title and sets it', () => {
  const doc = wb.createEmptyBoard('blank', undefined, 'New Board - Dec 10')
  assert.equal(doc.title, 'New Board - Dec 10')
})

test('createEmptyBoard: title absent when empty string passed', () => {
  const doc = wb.createEmptyBoard('blank', undefined, '')
  assert.equal(doc.title, undefined)
})

test('createEmptyBoard: title absent when whitespace-only passed', () => {
  const doc = wb.createEmptyBoard('blank', undefined, '   ')
  assert.equal(doc.title, undefined)
})

test('createEmptyBoard: title trimmed and capped at 120 chars', () => {
  const doc = wb.createEmptyBoard('blank', undefined, '  ' + 'Z'.repeat(200))
  assert.equal(doc.title, 'Z'.repeat(120))
})

test('createEmptyBoard: works without title parameter (backward compat)', () => {
  const doc = wb.createEmptyBoard('graph_grid', ['Claim:', 'Evidence:'])
  assert.equal(doc.template, 'graph_grid')
  assert.deepEqual(doc.templatePrompts, ['Claim:', 'Evidence:'])
  assert.equal(doc.title, undefined)
})

// ---- WhiteboardClient source checks -----------------------------------------------------

test('WhiteboardClient renders "New Board" button', () => {
  const src = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')
  assert.ok(src.includes('New Board'), 'Must render New Board button')
  assert.ok(!src.includes('+ + New Board'), 'Must not duplicate + icon in text')
  assert.ok(src.includes('handleNewBoard'), 'Must have handleNewBoard handler')
})

test('WhiteboardClient renders "My Boards" tab', () => {
  const src = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')
  assert.ok(src.includes('My Boards'), 'Must render My Boards tab')
  assert.ok(src.includes("activeTab === 'boards'"), 'Must have boards tab state')
  assert.ok(src.includes("activeTab === 'canvas'"), 'Must have canvas tab state')
})

test('WhiteboardClient has editable board title with data-testid', () => {
  const src = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')
  assert.ok(src.includes('data-testid="whiteboard-heading"'), 'Must keep data-testid="whiteboard-heading"')
  assert.ok(src.includes('isTitleEditing'), 'Must have inline editing state')
  assert.ok(src.includes('boardTitle'), 'Must have boardTitle state')
  assert.ok(src.includes('titleDraft'), 'Must have titleDraft state for inline editing')
})

test('WhiteboardClient persists My Boards to localStorage', () => {
  const src = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')
  assert.ok(src.includes('doodlepad_my_boards_'), 'Must use doodlepad_my_boards_ key prefix')
  assert.ok(src.includes('saveMyBoards'), 'Must have saveMyBoards helper')
  assert.ok(src.includes('myBoardsKey'), 'Must reference myBoardsKey')
})

test('WhiteboardClient My Boards gallery has Open, Duplicate, Export PNG, Delete actions', () => {
  const src = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')
  assert.ok(src.includes('Open in Canvas'), 'Must have Open in Canvas action')
  assert.ok(src.includes('Duplicate'), 'Must have Duplicate action')
  assert.ok(src.includes('Export PNG'), 'Must have Export PNG action')
  assert.ok(src.includes('Delete'), 'Must have Delete action')
})

test('WhiteboardClient My Boards empty state has folder icon and CTA', () => {
  const src = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')
  assert.ok(src.includes('No saved boards yet'), 'Must have empty state message')
  assert.ok(src.includes('Create First Board'), 'Must have CTA button in empty state')
})

test('WhiteboardClient Live Canvas tab switcher present with emoji labels', () => {
  const src = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')
  assert.ok(
    src.includes('🎨 Live Canvas') || (src.includes("'Live Canvas'") && src.includes("'🎨'")),
    'Must label live canvas tab',
  )
  assert.ok(
    src.includes('📁 My Boards') || (src.includes("'My Boards'") && src.includes("'📁'")),
    'Must label boards tab',
  )
})

test('WhiteboardClient: existing classroom modes still present (non-regression)', () => {
  const src = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')
  assert.ok(src.includes('Teacher Board'), 'Teacher Board tab must remain')
  assert.ok(src.includes('Student Grid View'), 'Student Grid View tab must remain')
  assert.ok(src.includes('Split Screen'), 'Split Screen tab must remain')
  assert.ok(src.includes('Collaborative Canvas'), 'Collaborative Canvas tab must remain')
  assert.ok(src.includes('Individual Slates (Private Desks)'), 'Individual Slates must remain')
  assert.ok(src.includes('aria-label="Classroom mode"'), 'Classroom mode tablist must remain')
  assert.ok(src.includes('Broadcast Board'), 'Broadcast Board must remain')
  assert.ok(src.includes('Save to Session'), 'Save to Session must remain')
  assert.ok(src.includes('<SharedBoardPanel'), 'SharedBoardPanel must remain')
  assert.ok(src.includes('lastIndividualView'), 'lastIndividualView must remain')
  assert.ok(src.includes('settingsOpen'), 'settingsOpen must remain')
  assert.ok(src.includes('Hide Settings'), 'Hide Settings must remain')
  assert.ok(src.includes('Show Settings'), 'Show Settings must remain')
  assert.ok(src.includes('aria-expanded'), 'aria-expanded must remain')
})
