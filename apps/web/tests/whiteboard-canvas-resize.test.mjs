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

// ---- Part 1: Background Image Support in whiteboard.ts ---------------------------------------

test('BoardDoc backgroundUrl: preserved through deserializeBoard when valid data URL', () => {
  const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  const doc = wb.deserializeBoard({ template: 'blank', objects: [], backgroundUrl: dataUrl })
  assert.equal(doc.backgroundUrl, dataUrl)
})

test('BoardDoc backgroundUrl: preserved for http, https, root-relative, and blob URLs', () => {
  const urls = [
    'https://example.com/math-grid.jpg',
    'http://localhost:3000/assets/template.png',
    '/backgrounds/ruled-paper.svg',
    'blob:http://localhost:3000/1234-5678',
  ]
  for (const url of urls) {
    const doc = wb.deserializeBoard({ template: 'blank', objects: [], backgroundUrl: url })
    assert.equal(doc.backgroundUrl, url, `Failed for URL: ${url}`)
  }
})

test('BoardDoc backgroundUrl: trimmed when whitespace present', () => {
  const doc = wb.deserializeBoard({ template: 'blank', objects: [], backgroundUrl: '  https://example.com/bg.png   ' })
  assert.equal(doc.backgroundUrl, 'https://example.com/bg.png')
})

test('BoardDoc backgroundUrl: absent when invalid protocol or non-string', () => {
  const invalid = [
    'javascript:alert(1)',
    'file:///etc/passwd',
    'ftp://example.com/bg.png',
    '',
    '   ',
    12345,
    null,
    true,
    {},
  ]
  for (const val of invalid) {
    const doc = wb.deserializeBoard({ template: 'blank', objects: [], backgroundUrl: val })
    assert.equal(doc.backgroundUrl, undefined, `Expected undefined for ${JSON.stringify(val)}`)
  }
})

test('createEmptyBoard: accepts optional backgroundUrl', () => {
  const bg = 'https://example.com/canvas-bg.png'
  const doc = wb.createEmptyBoard('blank', undefined, 'Math Board', bg)
  assert.equal(doc.backgroundUrl, bg)
  assert.equal(doc.title, 'Math Board')
})

test('createEmptyBoard: backward compatibility when backgroundUrl is omitted', () => {
  const doc = wb.createEmptyBoard('blank')
  assert.equal(doc.backgroundUrl, undefined)
  assert.deepEqual(doc.objects, [])
})

test('BoardDoc backgroundUrl: round-trips through serializeBoard / deserializeBoard', () => {
  const original = wb.createEmptyBoard('blank', undefined, 'Grid', 'https://example.com/grid.png')
  const serialized = wb.serializeBoard(original)
  const restored = wb.deserializeBoard(serialized)
  assert.equal(restored.backgroundUrl, 'https://example.com/grid.png')
  assert.equal(restored.title, 'Grid')
})

// ---- Part 2: Object Bounds and Resizing Logic in whiteboard.ts --------------------------------

test('getObjectBounds: returns accurate bounding box for images, shapes, and text', () => {
  const img = { id: 'img1', type: 'image', url: 'https://example.com/cat.png', x: 100, y: 150, width: 300, height: 200 }
  assert.deepEqual(wb.getObjectBounds(img), { x: 100, y: 150, w: 300, h: 200 })

  const shape = { id: 's1', type: 'shape', shape: 'rectangle', color: '#0f172a', width: 4, x1: 50, y1: 80, x2: 250, y2: 180 }
  assert.deepEqual(wb.getObjectBounds(shape), { x: 42, y: 72, w: 216, h: 116 })

  const sticky = { id: 't1', type: 'text', variant: 'sticky', color: '#fbbf24', x: 200, y: 300, text: 'Note', size: 32 }
  const stickyBounds = wb.getObjectBounds(sticky)
  assert.ok(stickyBounds)
  assert.equal(stickyBounds.x, 200)
  assert.equal(stickyBounds.y, 300)
  assert.ok(stickyBounds.w >= 160)
  assert.ok(stickyBounds.h >= 120)
})

test('resizeBoardObject: ImageObject preserves aspect ratio when dragging bottom-right (br)', () => {
  const img = { id: 'img1', type: 'image', url: 'https://example.com/img.png', x: 100, y: 100, width: 200, height: 100 }
  const origAspect = 200 / 100 // 2.0

  // Drag outward: dx = 100, dy = 50
  const resized = wb.resizeBoardObject(img, 'br', 100, 50)
  assert.equal(resized.x, 100)
  assert.equal(resized.y, 100)
  assert.equal(resized.width, 300)
  assert.equal(resized.height, 150)
  assert.equal(resized.width / resized.height, origAspect)
})

test('resizeBoardObject: ImageObject adjusts top-left position when dragging top-left (tl)', () => {
  const img = { id: 'img1', type: 'image', url: 'https://example.com/img.png', x: 200, y: 200, width: 100, height: 100 }

  // Drag outward toward top-left: dx = -50, dy = -50
  const resized = wb.resizeBoardObject(img, 'tl', -50, -50)
  assert.equal(resized.width, 150)
  assert.equal(resized.height, 150)
  assert.equal(resized.x, 150)
  assert.equal(resized.y, 150)
})

test('resizeBoardObject: ImageObject clamps to minimum dimension (>= 30px)', () => {
  const img = { id: 'img1', type: 'image', url: 'https://example.com/img.png', x: 100, y: 100, width: 60, height: 60 }

  // Extreme inward drag
  const resized = wb.resizeBoardObject(img, 'br', -100, -100)
  assert.ok(resized.width >= 30, `Width was ${resized.width}`)
  assert.ok(resized.height >= 30, `Height was ${resized.height}`)
})

test('resizeBoardObject: ImageObject clamps to maximum dimension (<= BOARD_WIDTH * 2)', () => {
  const img = { id: 'img1', type: 'image', url: 'https://example.com/img.png', x: 0, y: 0, width: 800, height: 600 }

  // Extreme outward drag
  const resized = wb.resizeBoardObject(img, 'br', 5000, 5000)
  assert.ok(resized.width <= wb.BOARD_WIDTH * 2, `Width exceeded: ${resized.width}`)
})

test('resizeBoardObject: ShapeObject updates corner coordinates properly', () => {
  const rect = { id: 'r1', type: 'shape', shape: 'rectangle', color: '#059669', width: 4, x1: 100, y1: 100, x2: 300, y2: 250 }

  // Drag bottom-right corner outward
  const resizedBr = wb.resizeBoardObject(rect, 'br', 50, 40)
  assert.equal(resizedBr.x1, 100)
  assert.equal(resizedBr.y1, 100)
  assert.equal(resizedBr.x2, 350)
  assert.equal(resizedBr.y2, 290)

  // Drag top-left corner
  const resizedTl = wb.resizeBoardObject(rect, 'tl', -20, -30)
  assert.equal(resizedTl.x1, 80)
  assert.equal(resizedTl.y1, 70)
  assert.equal(resizedTl.x2, 300)
  assert.equal(resizedTl.y2, 250)

  // Drag top-right corner
  const resizedTr = wb.resizeBoardObject(rect, 'tr', 40, -20)
  assert.equal(resizedTr.x1, 100)
  assert.equal(resizedTr.y1, 80)
  assert.equal(resizedTr.x2, 340)
  assert.equal(resizedTr.y2, 250)

  // Drag bottom-left corner
  const resizedBl = wb.resizeBoardObject(rect, 'bl', -30, 50)
  assert.equal(resizedBl.x1, 70)
  assert.equal(resizedBl.y1, 100)
  assert.equal(resizedBl.x2, 300)
  assert.equal(resizedBl.y2, 300)
})

test('resizeBoardObject: ShapeObject maintains minimum size and avoids inversion', () => {
  const rect = { id: 'r1', type: 'shape', shape: 'rectangle', color: '#059669', width: 4, x1: 100, y1: 100, x2: 200, y2: 200 }

  // Drag bottom-right far past top-left
  const collapsed = wb.resizeBoardObject(rect, 'br', -200, -200)
  assert.ok(collapsed.x2 - collapsed.x1 >= 20, 'Shape must maintain minimum width')
  assert.ok(collapsed.y2 - collapsed.y1 >= 20, 'Shape must maintain minimum height')
})

test('resizeBoardObject: TextObject sticky note resizes width and height while keeping font size intact', () => {
  const sticky = { id: 't1', type: 'text', variant: 'sticky', color: '#fbbf24', x: 100, y: 100, text: 'Hello', size: 30, width: 220, height: 200 }

  // Drag bottom-right outward
  const grown = wb.resizeBoardObject(sticky, 'br', 80, 60)
  assert.equal(grown.size, 30, 'Sticky font size must be preserved')
  assert.equal(grown.width, 300)
  assert.equal(grown.height, 260)
  assert.equal(grown.x, 100)
  assert.equal(grown.y, 100)

  // Drag top-left outward
  const grownTl = wb.resizeBoardObject(sticky, 'tl', -50, -40)
  assert.equal(grownTl.size, 30)
  assert.equal(grownTl.width, 270)
  assert.equal(grownTl.height, 240)
  assert.equal(grownTl.x, 50)
  assert.equal(grownTl.y, 60)

  // Drag inward past minimum (clamps to 100x80)
  const shrunk = wb.resizeBoardObject(sticky, 'br', -200, -200)
  assert.equal(shrunk.size, 30)
  assert.equal(shrunk.width, 100)
  assert.equal(shrunk.height, 80)
})

test('resizeBoardObject: TextObject regular text resizes width and height independently while keeping font size intact', () => {
  const plainText = { id: 't2', type: 'text', variant: 'text', color: '#0f172a', x: 100, y: 100, text: 'Hello World', size: 30 }

  // Drag mr (right side) expands width only
  const widenedMr = wb.resizeBoardObject(plainText, 'mr', 80, 0)
  assert.equal(widenedMr.size, 30, 'Font size must stay 30 after mr resize')
  assert.ok(widenedMr.width > 0, 'Width must be set')
  assert.equal(widenedMr.x, 100, 'x must not change for mr')

  // Drag mb (bottom side) expands height only
  const tallerMb = wb.resizeBoardObject(plainText, 'mb', 0, 60)
  assert.equal(tallerMb.size, 30, 'Font size must stay 30 after mb resize')
  assert.ok(tallerMb.height > 0, 'Height must be set')
  assert.equal(tallerMb.y, 100, 'y must not change for mb')

  // Drag br (bottom-right corner) expands both width and height
  const grownBr = wb.resizeBoardObject(plainText, 'br', 80, 60)
  assert.equal(grownBr.size, 30, 'Font size must stay 30 after br resize')
  assert.ok(grownBr.width > 0, 'Width must be set after br resize')
  assert.ok(grownBr.height > 0, 'Height must be set after br resize')

  // Width and height clamp to minimums
  const shrunk = wb.resizeBoardObject(plainText, 'br', -2000, -2000)
  assert.equal(shrunk.size, 30, 'Font size must stay 30 even when shrinking')
  assert.ok(shrunk.width >= 40, `Width must be >= 40, was ${shrunk.width}`)
  assert.ok(shrunk.height >= 20, `Height must be >= 20, was ${shrunk.height}`)
})

test('TextObject sticky note width and height preserved across cleanObject and deserializeBoard', () => {
  const doc = wb.deserializeBoard({
    template: 'blank',
    objects: [
      { id: 's1', type: 'text', variant: 'sticky', color: '#fbbf24', x: 50, y: 60, text: 'Wrapped sticky note', size: 32, width: 280, height: 240 },
    ],
  })
  assert.equal(doc.objects.length, 1)
  const obj = doc.objects[0]
  assert.equal(obj.width, 280)
  assert.equal(obj.height, 240)
  assert.deepEqual(wb.getObjectBounds(obj), { x: 50, y: 60, w: 280, h: 240 })
})

// ---- Part 3: WhiteboardCanvas Component Source Integration Checks ----------------------------

test('WhiteboardCanvas exports paintBoard with backgroundUrl support in DrawOptions', () => {
  const src = readSource('src/components/whiteboard/WhiteboardCanvas.tsx')
  assert.ok(src.includes('backgroundUrl?: string'), 'DrawOptions or BoardCanvasProps must include backgroundUrl')
  assert.ok(src.includes('paintBoard'), 'Must export paintBoard')
  assert.ok(src.includes('drawImage(bg'), 'paintBoard must draw background image onto canvas')
})

test('WhiteboardCanvas exportBoardPng accepts backgroundUrl and passes it to paintBoard', () => {
  const src = readSource('src/components/whiteboard/WhiteboardCanvas.tsx')
  assert.ok(src.includes('export function exportBoardPng('), 'Must export exportBoardPng')
  assert.ok(
    src.includes('backgroundUrl?: string') || src.includes('backgroundUrl)'),
    'exportBoardPng must accept backgroundUrl parameter',
  )
})

test('BoardCanvas component accepts backgroundUrl and onBackgroundChange props', () => {
  const src = readSource('src/components/whiteboard/WhiteboardCanvas.tsx')
  assert.ok(src.includes('onBackgroundChange?: (url: string | null) => void'), 'Must accept onBackgroundChange prop')
  assert.ok(src.includes('onBackgroundChange'), 'BoardCanvas must handle onBackgroundChange')
  assert.ok(src.includes('backgroundUrl?: string'), 'BoardCanvas must accept backgroundUrl prop')
})

test('BoardCanvas renders interactive SVG resize handles with correct cursors and data-testids', () => {
  const src = readSource('src/components/whiteboard/WhiteboardCanvas.tsx')
  assert.ok(src.includes('data-testid={`resize-handle-${corner}`}'), 'Must render resize handles with data-testid')
  assert.ok(src.includes('pointer-events-auto'), 'Resize handles must have pointer-events-auto')
  assert.ok(src.includes('nwse-resize'), 'Must support nwse-resize cursor')
  assert.ok(src.includes('nesw-resize'), 'Must support nesw-resize cursor')
  assert.ok(src.includes('startResize'), 'Must trigger resize on handle pointer down')
})

test('WhiteboardCanvas supports wrapText, pan tool, spacebar navigation, and zoom controls', () => {
  const src = readSource('src/components/whiteboard/WhiteboardCanvas.tsx')
  assert.ok(src.includes('export function wrapText('), 'Must export wrapText')
  assert.ok(src.includes("'pan'"), 'ToolId must include pan')
  assert.ok(src.includes('isSpacePressed'), 'Must support spacebar navigation')
  assert.ok(src.includes('onZoomChange'), 'BoardCanvas must support onZoomChange')
  assert.ok(src.includes('cursor-grab') && src.includes('cursor-grabbing'), 'Must support grab/grabbing cursors')
})
