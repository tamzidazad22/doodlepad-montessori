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

const prompt = (over = {}) => ({
  id: 'p1',
  type: 'text',
  variant: 'sticky',
  color: '#fbbf24',
  x: 120,
  y: 80,
  text: wb.themePromptText('What makes a habitat?'),
  size: 20,
  ...over,
})
const sticky = (over = {}) => ({ id: 's1', type: 'text', variant: 'sticky', color: '#fef08a', x: 600, y: 300, text: 'My idea', size: 32, ...over })
const stroke = (over = {}) => ({ id: 'k1', type: 'stroke', tool: 'pen', color: '#0f172a', width: 4, points: [130, 90, 140, 100], ...over })

// ---- metadata ---------------------------------------------------------------------------------

test('cleanObject keeps locked only when it is exactly true', () => {
  assert.equal(wb.cleanObject(prompt({ locked: true }), 0).locked, true)
  for (const value of [false, 'true', 1, null, undefined]) {
    assert.equal('locked' in wb.cleanObject(prompt({ locked: value }), 0), false, `locked: ${String(value)}`)
  }
  assert.equal(wb.cleanObject(stroke({ locked: true }), 0).locked, true)
  assert.equal(wb.cleanObject({ id: 'sh', type: 'shape', shape: 'rectangle', color: '#0f172a', width: 4, x1: 0, y1: 0, x2: 10, y2: 10, locked: true }, 0).locked, true)
  assert.equal(wb.cleanObject({ id: 'im', type: 'image', url: '/a.png', x: 0, y: 0, width: 50, height: 50, locked: true }, 0).locked, true)
})

test('locked survives a serialize/deserialize round trip', () => {
  const doc = { ...wb.createEmptyBoard(), objects: [prompt({ locked: true }), sticky()] }
  const back = wb.deserializeBoard(wb.serializeBoard(doc))
  assert.equal(back.objects[0].locked, true)
  assert.equal('locked' in back.objects[1], false)
})

// ---- eraser and clear -------------------------------------------------------------------------

test('eraseAt always retains locked objects and still erases unlocked ones', () => {
  const locked = prompt({ locked: true })
  const line = stroke()
  const next = wb.eraseAt([locked, line], 135, 95, 14)
  assert.deepEqual(next.map((o) => o.id), ['p1'])
  const onlyLocked = [locked]
  assert.equal(wb.eraseAt(onlyLocked, 130, 90, 14), onlyLocked, 'nothing erasable -> same array')
  assert.deepEqual(wb.eraseAt([prompt(), line], 135, 95, 14), [], 'unlocked prompts erase as before')
})

test('clearUnlocked keeps only locked objects', () => {
  assert.deepEqual(wb.clearUnlocked([prompt({ locked: true }), sticky(), stroke()]).map((o) => o.id), ['p1'])
  assert.deepEqual(wb.clearUnlocked([prompt(), sticky()]), [])
})

// ---- prompt template detection and lock state --------------------------------------------------

test('only Weekly Theme Question stickies count as prompt template objects', () => {
  assert.equal(wb.isPromptTemplateObject(prompt()), true)
  assert.equal(wb.isPromptTemplateObject(sticky()), false)
  assert.equal(wb.isPromptTemplateObject(sticky({ text: 'Weekly Theme Question: copied by a student' })), false)
  assert.equal(wb.isPromptTemplateObject({ ...prompt(), variant: 'text' }), false)
  assert.equal(wb.isPromptTemplateObject(stroke()), false)
})

test('promptTemplateLockState reports none, unlocked, mixed and locked', () => {
  assert.equal(wb.promptTemplateLockState([]), 'none')
  assert.equal(wb.promptTemplateLockState([sticky({ locked: true }), stroke()]), 'none')
  assert.equal(wb.promptTemplateLockState([prompt(), sticky()]), 'unlocked')
  assert.equal(wb.promptTemplateLockState([prompt({ locked: true }), prompt({ id: 'p2' })]), 'mixed')
  assert.equal(wb.promptTemplateLockState([prompt({ locked: true }), prompt({ id: 'p2', locked: true }), sticky()]), 'locked')
})

test('setPromptTemplatesLocked toggles prompt objects only, never arbitrary content', () => {
  const objects = [prompt(), prompt({ id: 'p2', locked: true }), sticky(), stroke()]
  const locked = wb.setPromptTemplatesLocked(objects, true)
  assert.deepEqual(locked.map((o) => o.locked === true), [true, true, false, false])
  assert.equal(locked[2], objects[2], 'non-prompt objects are untouched')
  assert.equal(locked[3], objects[3])

  const unlocked = wb.setPromptTemplatesLocked(locked, false)
  assert.equal(unlocked.some((o) => 'locked' in o), false)
  assert.equal(wb.setPromptTemplatesLocked(unlocked, false), unlocked, 'no change -> same array')
})

test('themePromptText keeps the stable Weekly Theme Question prefix', () => {
  assert.equal(wb.themePromptText('Why?'), '\u{1F4A1} Weekly Theme Question:\nWhy?\n\nBrainstorm & observe:')
  assert.ok(wb.themePromptText('Why?').startsWith(wb.THEME_PROMPT_PREFIX))
})

// ---- wiring guards ----------------------------------------------------------------------------

test('canvas blocks drag, resize and delete for locked objects', () => {
  const src = readSource('src/components/whiteboard/WhiteboardCanvas.tsx')
  const down = src.slice(src.indexOf('const onPointerDown'), src.indexOf('const onDoubleClick'))
  assert.match(down, /currentSelected\.locked !== true/, 'resize handle hit-test skips locked')
  assert.equal((down.match(/if \(target\.locked === true\) return/g) || []).length, 2, 'select and text/sticky paths skip drag')
  assert.match(src, /selectedObj\.locked === true\) return/, 'startResize bails for locked')
  assert.match(src, /selectedObj\?\.locked !== true && \(/, 'resize handles hidden for locked')
  assert.match(src, /o\.id === selectedId && o\.locked === true\)\) return/, 'Delete key keeps locked')
  assert.equal((src.match(/o\.id !== id \|\| o\.locked === true/g) || []).length, 2, 'drag commits skip locked')
  assert.equal((src.match(/o\.id === id && o\.locked !== true \? finalObj/g) || []).length, 2, 'resize commits skip locked')
})

test('client clear keeps locked objects and exposes a teacher-only Lock Prompt Template control', () => {
  const src = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')
  assert.doesNotMatch(src, /onClear: \(\) => (apply|changeFeedback)\(\(x\) => commit\(x, \[\]\)\)/)
  assert.equal((src.match(/commit\(x, clearUnlocked\(x\.present\)\)/g) || []).length, 2)
  assert.equal(src.split('\n').filter((line) => line.trim() === 'Lock Prompt Template').length, 1, 'exact visible label')
  const control = src.slice(src.lastIndexOf('{isTeacher && (', src.indexOf('Lock Prompt Template')), src.indexOf('Lock Prompt Template'))
  assert.match(control, /setPromptTemplatesLocked\(hist\.present, promptLockState !== 'locked'\)/)
  assert.match(control, /disabled=\{promptLockState === 'none'\}/)
  assert.match(control, /'mixed'/)
  assert.doesNotMatch(src, /`💡 Weekly Theme Question:/, 'both creation paths use themePromptText')
  assert.equal((src.match(/themePromptText\(/g) || []).length, 2)
})
