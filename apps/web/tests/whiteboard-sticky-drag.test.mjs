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

// ---- Part 1: Bounding Boxes and Dragging Calculation for Sticky Notes -------------------------

test('getObjectBounds: computes accurate bounding box for sticky notes', () => {
  const shortSticky = {
    id: 's1',
    type: 'text',
    variant: 'sticky',
    color: '#fef08a',
    x: 150,
    y: 200,
    text: 'test',
    size: 32,
  }
  const bounds = wb.getObjectBounds(shortSticky)
  assert.ok(bounds, 'Bounds must not be null')
  assert.equal(bounds.x, 150)
  assert.equal(bounds.y, 200)
  assert.ok(bounds.w >= 160, `Width ${bounds.w} must meet or exceed minW 160`)
  assert.ok(bounds.h >= 120, `Height ${bounds.h} must meet or exceed minH 120`)

  const multiLineSticky = {
    id: 's2',
    type: 'text',
    variant: 'sticky',
    color: '#fef08a',
    x: 300,
    y: 100,
    text: 'Line 1: Important concept\nLine 2: Supporting detail\nLine 3: Reflection prompt for students\nLine 4: Next steps',
    size: 28,
  }
  const multiBounds = wb.getObjectBounds(multiLineSticky)
  assert.ok(multiBounds, 'Multi-line bounds must not be null')
  assert.equal(multiBounds.x, 300)
  assert.equal(multiBounds.y, 100)
  assert.ok(multiBounds.w > bounds.w, 'Multi-line sticky with longer lines should have greater width')
  assert.ok(multiBounds.h > bounds.h, 'Multi-line sticky should have greater height than single-line')
})

test('Sticky note drag calculation: updates coordinates accurately by (dx, dy)', () => {
  const initial = {
    id: 'sticky-1',
    type: 'text',
    variant: 'sticky',
    color: '#fef08a',
    x: 100,
    y: 150,
    text: 'Idea 1',
    size: 32,
  }

  // Simulate drag displacement
  const dx = 85
  const dy = -40
  const dragged = {
    ...initial,
    x: initial.x + dx,
    y: initial.y + dy,
  }

  assert.equal(dragged.x, 185)
  assert.equal(dragged.y, 110)
  assert.equal(dragged.text, 'Idea 1')
  assert.equal(dragged.variant, 'sticky')

  // Verify selection bounds move in tandem with the drag offset
  const initialBounds = wb.getObjectBounds(initial)
  const draggedBounds = wb.getObjectBounds(dragged)
  assert.equal(draggedBounds.x, initialBounds.x + dx)
  assert.equal(draggedBounds.y, initialBounds.y + dy)
  assert.equal(draggedBounds.w, initialBounds.w)
  assert.equal(draggedBounds.h, initialBounds.h)
})

test('Sticky note drag calculation: handles zero and negative displacements', () => {
  const initial = {
    id: 'sticky-2',
    type: 'text',
    variant: 'sticky',
    color: '#fef08a',
    x: 250,
    y: 300,
    text: 'Note 2',
    size: 32,
  }

  // Zero displacement
  const noMove = { ...initial, x: initial.x + 0, y: initial.y + 0 }
  assert.equal(noMove.x, 250)
  assert.equal(noMove.y, 300)

  // Negative displacement
  const movedBack = { ...initial, x: initial.x - 120, y: initial.y - 80 }
  assert.equal(movedBack.x, 130)
  assert.equal(movedBack.y, 220)
})

// ---- Part 2: WhiteboardCanvas Component Source Integration Checks ----------------------------

test('WhiteboardCanvas defines onSelectTool in BoardCanvasProps and props destructuring', () => {
  const src = readSource('src/components/whiteboard/WhiteboardCanvas.tsx')
  assert.ok(
    src.includes('onSelectTool?: (tool: ToolId) => void'),
    'BoardCanvasProps must declare optional onSelectTool callback',
  )
  assert.ok(
    src.includes('onSelectTool,') || src.includes('onSelectTool'),
    'BoardCanvas component must destructure onSelectTool',
  )
})

test('commitText: selects new sticky note and auto-switches tool to select', () => {
  const src = readSource('src/components/whiteboard/WhiteboardCanvas.tsx')
  assert.ok(
    src.includes("onSelectTool?.('select')"),
    "commitText must call onSelectTool?.('select') when creating a new sticky/text note",
  )
  assert.ok(
    src.includes('setSelectedId(newId)'),
    'commitText must select newly created note ID',
  )
  assert.ok(
    src.includes('onSelectId?.(newId)'),
    'commitText must notify onSelectId of the new note ID',
  )
})

test('onPointerDown: clicking existing sticky/text object initiates drag and auto-switches to select', () => {
  const src = readSource('src/components/whiteboard/WhiteboardCanvas.tsx')
  
  // Verify onPointerDown inspects tool === 'sticky' and checks for target
  assert.ok(
    src.includes("if (tool === 'text' || tool === 'sticky')"),
    "onPointerDown must handle tool === 'text' or tool === 'sticky'",
  )
  assert.ok(
    src.includes('const target = findObjectAt(objects, bx, by)'),
    'Must check if an existing object was clicked at pointer coordinates',
  )

  // Verify that if target exists, it switches tool, selects it, and starts dragging without opening setTextEdit
  assert.ok(
    src.includes("onSelectTool?.('select')"),
    'Must switch tool to select when clicking an existing object',
  )
  assert.ok(
    src.includes('dragRef.current = { id: target.id, startBx: bx, startBy: by, initialPos: ip }'),
    'Must initialize dragRef for the clicked object',
  )
  assert.ok(
    src.includes('dragOffsetRef.current = { dx: 0, dy: 0 }'),
    'Must reset dragOffsetRef to zero upon initiating drag',
  )
})

test('onPointerDown: clicking empty area in sticky mode creates new sticky textEdit', () => {
  const src = readSource('src/components/whiteboard/WhiteboardCanvas.tsx')
  assert.ok(
    src.includes("setTextEdit({ x: bx, y: by, value: '', variant: tool === 'sticky' ? 'sticky' : 'text', color, size: 32 })"),
    'Must open setTextEdit for creation when clicking on empty board',
  )
})

test('onDoubleClick: double-clicking existing sticky note still opens text editor', () => {
  const src = readSource('src/components/whiteboard/WhiteboardCanvas.tsx')
  assert.ok(
    src.includes('const onDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {'),
    'WhiteboardCanvas must implement onDoubleClick handler',
  )
  assert.ok(
    src.includes("target.type === 'text'"),
    'onDoubleClick must detect text/sticky objects',
  )
  assert.ok(
    src.includes('setTextEdit({ x: target.x, y: target.y, value: target.text, editId: target.id, variant: target.variant'),
    'onDoubleClick must populate setTextEdit with target content for editing',
  )
})

test('selBounds: dynamically offsets with dragOffsetRef during active object dragging', () => {
  const src = readSource('src/components/whiteboard/WhiteboardCanvas.tsx')
  assert.ok(
    src.includes('if (selBounds && dragRef.current && dragRef.current.id === selectedId)'),
    'Must check if selected object is actively being dragged',
  )
  assert.ok(
    src.includes('selBounds.x += dragOffsetRef.current.dx'),
    'selBounds.x must be offset by dragOffsetRef dx',
  )
  assert.ok(
    src.includes('selBounds.y += dragOffsetRef.current.dy'),
    'selBounds.y must be offset by dragOffsetRef dy',
  )
})

test('Window-level pointer listeners: support dragRef for smooth dragging outside canvas boundary', () => {
  const src = readSource('src/components/whiteboard/WhiteboardCanvas.tsx')
  assert.ok(
    src.includes('dragRef.current') && src.includes('handleWindowPointerMove'),
    'handleWindowPointerMove must track dragRef.current across the window',
  )
  assert.ok(
    src.includes('dragRef.current') && src.includes('handleWindowPointerUp'),
    'handleWindowPointerUp must finalize dragRef.current across the window',
  )
  assert.ok(
    src.includes("window.addEventListener('pointermove', handleWindowPointerMove)"),
    'Must attach window pointermove listener',
  )
  assert.ok(
    src.includes("window.addEventListener('pointerup', handleWindowPointerUp)"),
    'Must attach window pointerup listener',
  )
})

// ---- Part 3: WhiteboardClient Component Integration Checks ----------------------------------

test('WhiteboardClient: passes onSelectTool={setTool} to BoardCanvas in all active board surfaces', () => {
  const src = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')
  
  // Count onSelectTool={setTool} occurrences
  const matches = src.match(/onSelectTool=\{setTool\}/g) || []
  assert.ok(
    matches.length >= 2,
    `Expected at least 2 onSelectTool={setTool} bindings (teacher canvas & student view), found ${matches.length}`,
  )
})
