import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const read = (p) => fs.readFileSync(file(p), 'utf8').replace(/\r\n/g, '\n')

const mod = loadTypescript(file('src/components/LearningResources.tsx'), {
  '@/components/ui/button': () => ({ Button: () => null }),
  '@/components/ui/input': () => ({ Input: () => null }),
})

const { normalizeUrl, getDomain, isResourceEditing, ResourceEditor, ResourceLinks, isImageResource, isVideoResource } = mod

test('exports all expected helpers and components without runtime error', () => {
  assert.equal(typeof normalizeUrl, 'function')
  assert.equal(typeof getDomain, 'function')
  assert.equal(typeof isResourceEditing, 'function')
  assert.equal(typeof ResourceEditor, 'function')
  assert.equal(typeof ResourceLinks, 'function')
  assert.equal(typeof isImageResource, 'function')
  assert.equal(typeof isVideoResource, 'function')
})

test('normalizeUrl handles empty, http, https, and raw domain inputs', () => {
  // Empty or whitespace
  assert.equal(normalizeUrl(''), '')
  assert.equal(normalizeUrl('   '), '')

  // Already has protocol
  assert.equal(normalizeUrl('https://example.com'), 'https://example.com')
  assert.equal(normalizeUrl('https://khanacademy.org/math?tab=1'), 'https://khanacademy.org/math?tab=1')
  assert.equal(normalizeUrl('http://insecure.test.org'), 'http://insecure.test.org')
  assert.equal(normalizeUrl('HTTP://UPPERCASE.COM'), 'HTTP://UPPERCASE.COM')

  // Raw domain without protocol
  assert.equal(normalizeUrl('example.com'), 'https://example.com')
  assert.equal(normalizeUrl('www.google.com'), 'https://www.google.com')
  assert.equal(normalizeUrl('docs.google.com/document/d/abc'), 'https://docs.google.com/document/d/abc')
  assert.equal(normalizeUrl('  sub.doodlepad.org/resource  '), 'https://sub.doodlepad.org/resource')
})

test('getDomain extracts hostname and strips www', () => {
  assert.equal(getDomain('https://www.khanacademy.org/math'), 'khanacademy.org')
  assert.equal(getDomain('https://github.com/repo'), 'github.com')
  assert.equal(getDomain('http://localhost:3000'), 'localhost')
  assert.equal(getDomain('not-a-valid-url'), 'not-a-valid-url')
})

test('isResourceEditing helper evaluates editing vs saved confirmed state', () => {
  const savedItem = { title: 'Khan Academy', url: 'https://khanacademy.org' }
  const emptyItem = { title: '', url: '' }
  const titleOnly = { title: 'Incomplete', url: '' }

  // 1. Saved item with non-empty URL defaults to saved state when no editingIndex
  assert.equal(isResourceEditing(savedItem, 0, null), false)

  // 2. Saved item enters edit state when user edits this specific index
  assert.equal(isResourceEditing(savedItem, 0, 0), true)

  // 3. Saved item remains in saved state when another index is being edited
  assert.equal(isResourceEditing(savedItem, 0, 1), false)

  // 4. Incomplete or newly added item without url stays in edit state
  assert.equal(isResourceEditing(emptyItem, 0, null), true)
  assert.equal(isResourceEditing(emptyItem, 1, 1), true)
  assert.equal(isResourceEditing(titleOnly, 0, null), true)
})

test('LearningResources source contains confirmed card view and editing actions', () => {
  const source = read('src/components/LearningResources.tsx')

  // Verify Lucide icons Check and Pencil are imported
  assert.ok(source.includes('Check,'), 'Should import Check from lucide-react')
  assert.ok(source.includes('Pencil,'), 'Should import Pencil from lucide-react')

  // Verify state tracking in ResourceEditor
  assert.ok(source.includes('editingIndex'), 'Should track editingIndex')
  assert.ok(source.includes('setEditingIndex'), 'Should track setEditingIndex')

  // Verify "+ Add link" sets editingIndex to newly appended item
  assert.ok(
    source.includes('setEditingIndex(items.length)'),
    'Should set editingIndex to newly added item index',
  )

  // Verify Done / Save link button with Check icon
  assert.ok(source.includes('Done'), 'Should render Done button')
  assert.ok(source.includes('<Check'), 'Should render Check icon in Done button')

  // Verify Enter key triggers handleSave
  assert.ok(source.includes("e.key === 'Enter'"), 'Should handle Enter key in inputs')

  // Verify Edit button with Pencil icon
  assert.ok(source.includes('setEditingIndex(i)'), 'Edit button should set editingIndex to item index')
  assert.ok(source.includes('<Pencil'), 'Should render Pencil icon for editing')

  // Verify confirmed card styling matches Doodlepad design
  assert.ok(source.includes('rounded-[11px] border border-[var(--line)] bg-white p-3 shadow-sm flex items-center justify-between gap-3'))
})
