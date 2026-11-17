import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const { summarizeObjectives } = loadTypescript(file('src/lib/activity-summary.ts'))

test('summarizeObjectives trims, drops blanks and counts the rest', () => {
  const r = summarizeObjectives([' Count to 10 ', '', 'Add  small\nnumbers', 'c', 'd', 'e'], 3)
  assert.deepEqual(r.shown, ['Count to 10', 'Add small numbers', 'c'])
  assert.equal(r.more, 2)
})

test('summarizeObjectives handles missing goals', () => {
  assert.deepEqual(summarizeObjectives(undefined), { shown: [], more: 0 })
})
