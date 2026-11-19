// Pure-module tests for the Copilot suggested prompts. The panel itself has no
// component test pattern in this repo, so only the data module is exercised.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const mod = loadTypescript(fileURLToPath(new URL('../src/lib/copilot/suggested-prompts.ts', import.meta.url)))
const { getSuggestedPrompts, hasPlaceholder, firstPlaceholderRange, MAX_SUGGESTION_LENGTH } = mod
const flat = (role) => getSuggestedPrompts(role).flatMap((g) => g.prompts)

test('operator set covers the three use-case groups', () => {
  assert.deepEqual(getSuggestedPrompts('operator').map((g) => g.id), ['ask', 'setup', 'reports'])
  for (const g of getSuggestedPrompts('operator')) assert.ok(g.prompts.length >= 3, g.id)
})

test('teacher set never references operator-only abilities', () => {
  const banned = /invoice|enrol|payroll|billing|tuition|forms?\b|create a class|add a child|staff hours/i
  for (const s of flat('teacher_guide')) assert.doesNotMatch(s.prompt, banned, s.prompt)
  assert.ok(flat('teacher_guide').length > 0)
})

test('prompts are short, plain, unique and free of emoji or markdown', () => {
  const seen = new Set()
  for (const role of ['operator', 'teacher_guide']) {
    for (const s of flat(role)) {
      assert.ok(s.prompt.length <= MAX_SUGGESTION_LENGTH, s.prompt)
      assert.doesNotMatch(s.prompt, /\p{Extended_Pictographic}/u)
      assert.doesNotMatch(s.prompt, /#|\*\*/)
      assert.ok(!seen.has(s.id), `duplicate id ${s.id}`)
      seen.add(s.id)
    }
    const prompts = flat(role).map((s) => s.prompt)
    assert.equal(new Set(prompts).size, prompts.length)
  }
})

test('needsInput is set exactly when a bracketed placeholder is present', () => {
  for (const role of ['operator', 'teacher_guide']) {
    for (const s of flat(role)) assert.equal(s.needsInput, /\[[^\]]+\]/.test(s.prompt), s.prompt)
  }
  assert.ok(flat('operator').some((s) => s.needsInput))
  assert.ok(flat('operator').some((s) => !s.needsInput))
})

test('placeholder helpers', () => {
  assert.equal(hasPlaceholder('Report for [child name]'), true)
  assert.equal(hasPlaceholder('Show staff hours'), false)
  const text = 'Report for [child name] now'
  const [a, b] = firstPlaceholderRange(text)
  assert.equal(text.slice(a, b), '[child name]')
  assert.equal(firstPlaceholderRange('none'), null)
})
