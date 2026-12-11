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

// ---- Part 1: Miro Sticky Note Palette & Themes in whiteboard.ts -----------------------------

test('STICKY_NOTE_COLORS provides Miro-style pastel color options', () => {
  assert.ok(Array.isArray(wb.STICKY_NOTE_COLORS), 'STICKY_NOTE_COLORS must be an array')
  assert.ok(wb.STICKY_NOTE_COLORS.length >= 7, 'Must provide at least 7 pastel color options')

  const expectedIds = ['yellow', 'blue', 'green', 'pink', 'orange', 'purple', 'gray']
  for (const id of expectedIds) {
    const item = wb.STICKY_NOTE_COLORS.find((c) => c.id === id)
    assert.ok(item, `STICKY_NOTE_COLORS must include ${id}`)
    assert.ok(item.value && item.value.startsWith('#'), `${id} must have hex value`)
    assert.ok(item.border && item.border.startsWith('#'), `${id} must have matching border tint`)
    assert.ok(item.text && item.text.startsWith('#'), `${id} must have high-contrast text color`)
  }
})

test('getStickyNoteTheme resolves exact colors and maps legacy hues gracefully', () => {
  // Exact matches for sticky colors
  const yellowTheme = wb.getStickyNoteTheme('#fef08a')
  assert.equal(yellowTheme.bg, '#fef08a')
  assert.equal(yellowTheme.border, '#facc15')

  const blueTheme = wb.getStickyNoteTheme('#bae6fd')
  assert.equal(blueTheme.bg, '#bae6fd')
  assert.equal(blueTheme.border, '#38bdf8')

  const pinkTheme = wb.getStickyNoteTheme('#fbcfe8')
  assert.equal(pinkTheme.bg, '#fbcfe8')
  assert.equal(pinkTheme.border, '#f472b6')

  // Hues mapped from general board colors
  const amberMapped = wb.getStickyNoteTheme('#d97706')
  assert.equal(amberMapped.bg, '#fef08a', 'Amber board color maps to yellow sticky note')

  const redMapped = wb.getStickyNoteTheme('#dc2626')
  assert.equal(redMapped.bg, '#fbcfe8', 'Red board color maps to pink sticky note')

  const blueMapped = wb.getStickyNoteTheme('#2563eb')
  assert.equal(blueMapped.bg, '#bae6fd', 'Blue board color maps to blue sticky note')

  // Fallback for null/undefined/unknown
  const fallback = wb.getStickyNoteTheme()
  assert.equal(fallback.bg, '#fef08a', 'Defaults to classic yellow')
})

test('deserializeBoard preserves all Miro sticky note colors without resetting to Navy', () => {
  for (const c of wb.STICKY_NOTE_COLORS) {
    const doc = wb.deserializeBoard({
      template: 'blank',
      objects: [
        {
          id: `sticky-${c.id}`,
          type: 'text',
          variant: 'sticky',
          color: c.value,
          x: 100,
          y: 100,
          text: `Sticky note in ${c.label}`,
          size: 32,
        },
      ],
    })
    assert.equal(doc.objects.length, 1)
    assert.equal(doc.objects[0].color, c.value, `Color ${c.value} (${c.label}) must survive cleanObject`)
  }
})

// ---- Part 2: WYSIWYG Sticky Note Editor Styling in WhiteboardCanvas.tsx ----------------------

test('WhiteboardCanvas implements matching WYSIWYG styles between editor and canvas', () => {
  const src = readSource('src/components/whiteboard/WhiteboardCanvas.tsx')

  // Verifies getStickyNoteTheme is imported and used in drawObject
  assert.ok(
    src.includes('getStickyNoteTheme') && src.includes('const theme = getStickyNoteTheme(o.color)'),
    'drawObject must use getStickyNoteTheme for paper background, border, and text color',
  )

  // Verifies canvas uses theme properties for sticky note rendering
  assert.ok(src.includes('ctx.fillStyle = theme.bg'), 'Canvas must fill sticky note with theme.bg')
  assert.ok(src.includes('ctx.strokeStyle = theme.border'), 'Canvas must stroke sticky note with theme.border')
  assert.ok(src.includes('ctx.fillStyle = theme.text'), 'Canvas must render text with theme.text')

  // Verifies WYSIWYG styling in the textarea
  assert.ok(
    src.includes('fontFamily: \'"Plus Jakarta Sans", system-ui, -apple-system, sans-serif\''),
    'Textarea must use Plus Jakarta Sans to match canvas font rendering',
  )
  assert.ok(src.includes('fontWeight: 600'), 'Textarea must use font-weight 600 to match canvas 600')
  assert.ok(src.includes('lineHeight: 1.35'), 'Textarea must use line-height 1.35 to match canvas vertical spacing')
  assert.ok(src.includes('backgroundColor: theme.bg'), 'Textarea must use theme.bg for background color')
  assert.ok(src.includes('borderColor: theme.border'), 'Textarea must use theme.border for border color')
  assert.ok(src.includes('color: theme.text'), 'Textarea must use theme.text for text color')
  assert.ok(src.includes('boxShadow: \'2px 4px 10px rgba(15, 23, 42, 0.12)\''), 'Textarea must match canvas drop shadow')

  // Verifies suppression of underlying canvas object during textEdit to avoid double ghosting
  assert.ok(
    src.includes('if (textEdit?.editId) {') && src.includes('live = live.filter((o) => o.id !== textEdit.editId)'),
    'Must suppress drawing the target sticky note on canvas while it is being actively edited in textEdit',
  )
})

// ---- Part 3: Toolbar & Client Integration -----------------------------------------------------

test('WhiteboardToolbar provides Miro sticky note color palette', () => {
  const src = readSource('src/components/whiteboard/WhiteboardToolbar.tsx')

  assert.ok(src.includes('STICKY_NOTE_COLORS'), 'Toolbar must import STICKY_NOTE_COLORS')
  assert.ok(src.includes('isStickyMode'), 'Toolbar must compute isStickyMode')
  assert.ok(
    src.includes('Sticky Colors') || src.includes('STICKY_NOTE_COLORS.map'),
    'Toolbar must render sticky note color palette',
  )
})

test('WhiteboardClient synchronizes color updates when sticky notes are selected', () => {
  const src = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  assert.ok(src.includes('isStickySelected'), 'WhiteboardClient must compute isStickySelected')
  assert.ok(
    src.includes('setColor(selectedColor)'),
    'WhiteboardClient must sync toolbar color with selected sticky note color',
  )
  assert.ok(
    src.includes('present.map((o) => (o.id === selectedId ? { ...o, color: newColor } : o))'),
    'Changing color while sticky note is selected must update that sticky note immediately',
  )
})
