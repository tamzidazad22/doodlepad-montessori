import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const g = loadTypescript(file('src/lib/gradebook.ts'))
const s = (attempt, level, assessed_on = '2026-11-01') => ({ attempt, level, assessed_on })

test('milestoneForLevel matches the parent mastery mapping', () => {
  assert.equal(g.milestoneForLevel(4), 'Mastered')
  assert.equal(g.milestoneForLevel(3), 'Practicing')
  assert.equal(g.milestoneForLevel(2), 'Practicing')
  assert.equal(g.milestoneForLevel(1), 'Introduced')
  assert.equal(g.milestoneForLevel(0), 'Introduced')
})

test('gradebookEnabled needs the gradebook flag strictly true', () => {
  assert.equal(g.gradebookEnabled({ gradebook: true }), true)
  assert.equal(g.gradebookEnabled({ gradebook: false }), false)
  assert.equal(g.gradebookEnabled({}), false)
  assert.equal(g.gradebookEnabled(null), false)
  assert.equal(g.gradebookEnabled(undefined), false)
})

test('validateScoreInput accepts levels 0..4 and rejects the rest', () => {
  for (const level of [0, 1, 2, 3, 4]) assert.equal(g.validateScoreInput({ level }).ok, true)
  for (const level of [-1, 5, 1.5, NaN, '3', null, undefined])
    assert.equal(g.validateScoreInput({ level }).ok, false, String(level))
  assert.equal(g.validateScoreInput(null).ok, false)
})

test('validateScoreInput checks note length boundary and type', () => {
  assert.equal(g.validateScoreInput({ level: 2, note: 'x'.repeat(2000) }).ok, true)
  assert.equal(g.validateScoreInput({ level: 2, note: 'x'.repeat(2001) }).ok, false)
  assert.equal(g.validateScoreInput({ level: 2, note: 5 }).ok, false)
  assert.equal(g.validateScoreInput({ level: 2 }).value.note, '')
})

test('validateScoreInput checks evidence shape and normalizes items', () => {
  assert.equal(g.validateScoreInput({ level: 2, evidence: 'nope' }).ok, false)
  assert.equal(g.validateScoreInput({ level: 2, evidence: [{ title: 'x' }] }).ok, false)
  assert.equal(g.validateScoreInput({ level: 2, evidence: ['a'] }).ok, false)
  assert.equal(g.validateScoreInput({ level: 2, evidence: [{ url: 'javascript:alert(1)' }] }).ok, false)
  const ok = g.validateScoreInput({ level: 2, evidence: [{ url: ' https://x.test/a ', title: ' Photo ' }, { file_id: 'f1' }] })
  assert.equal(ok.ok, true)
  assert.deepEqual(ok.value.evidence, [{ url: 'https://x.test/a', title: 'Photo' }, { file_id: 'f1' }])
})

test('validateScoreInput validates attempt when given', () => {
  assert.equal(g.validateScoreInput({ level: 1, attempt: 2 }).value.attempt, 2)
  for (const attempt of [0, -1, 1.5, '2']) assert.equal(g.validateScoreInput({ level: 1, attempt }).ok, false)
})

test('nextAttempt is max+1, ignores gaps and order', () => {
  assert.equal(g.nextAttempt([]), 1)
  assert.equal(g.nextAttempt(null), 1)
  assert.equal(g.nextAttempt([s(1, 1), s(2, 2)]), 3)
  assert.equal(g.nextAttempt([s(3, 1), s(1, 2)]), 4)
})

test('latestScore uses highest attempt', () => {
  assert.equal(g.latestScore([]), null)
  assert.equal(g.latestScore([s(2, 1), s(1, 4), s(3, 2)]).attempt, 3)
})

test('bestScore picks highest level, ties to later attempt', () => {
  assert.equal(g.bestScore([]), null)
  assert.equal(g.bestScore([s(1, 3), s(2, 1)]).attempt, 1)
  assert.equal(g.bestScore([s(1, 3), s(2, 3), s(3, 2)]).attempt, 2)
})

test('growth compares first and latest and orders attempts', () => {
  assert.deepEqual(g.growth([]), { first: null, latest: null, delta: 0, attempts: [] })
  assert.equal(g.growth([s(1, 2)]).delta, 0)
  const input = [s(3, 4), s(1, 1), s(2, 0)]
  const out = g.growth(input)
  assert.equal(out.delta, 3)
  assert.deepEqual(out.attempts.map((x) => x.attempt), [1, 2, 3])
  assert.equal(input[0].attempt, 3, 'input is not mutated')
  assert.equal(g.growth([s(1, 4), s(2, 1)]).delta, -3)
})

test('skillSummary reports latest, best, attempts and trend', () => {
  assert.deepEqual(g.skillSummary([]), { latest: null, best: null, attempts: 0, trend: 'new' })
  assert.deepEqual(g.skillSummary([s(1, 2)]), { latest: 2, best: 2, attempts: 1, trend: 'new' })
  assert.equal(g.skillSummary([s(1, 1), s(2, 2)]).trend, 'up')
  assert.equal(g.skillSummary([s(1, 3), s(2, 1)]).trend, 'down')
  assert.equal(g.skillSummary([s(1, 2), s(2, 2)]).trend, 'flat')
  assert.deepEqual(g.skillSummary([s(1, 4), s(2, 1), s(3, 2)]), { latest: 2, best: 4, attempts: 3, trend: 'up' })
})

test('needsRevisit boundaries on days and level', () => {
  const now = new Date('2026-11-15T00:00:00Z')
  assert.equal(g.needsRevisit([s(1, 2, '2026-11-01')], { now }), true, 'exactly 14 days')
  assert.equal(g.needsRevisit([s(1, 2, '2026-11-02')], { now }), false, '13 days')
  assert.equal(g.needsRevisit([s(1, 3, '2026-10-01')], { now }), false, 'level at threshold is fine')
  assert.equal(g.needsRevisit([s(1, 2, '2026-10-01')], { now, belowLevel: 3 }), true)
  assert.equal(g.needsRevisit([s(1, 2, '2026-10-01')], { now, belowLevel: 2 }), false)
  assert.equal(g.needsRevisit([s(1, 0, '2026-11-12')], { now, afterDays: 3 }), true)
  assert.equal(g.needsRevisit([], { now }), false, 'never assessed is not a revisit')
  assert.equal(g.needsRevisit([s(1, 1, 'bad-date')], { now }), false)
  assert.equal(g.needsRevisit([s(1, 1, '2026-10-01'), s(2, 4, '2026-11-10')], { now }), false, 'uses latest attempt')
})

test('skillsFromActivityGoals dedupes by lowercase name ignoring whitespace', () => {
  const out = g.skillsFromActivityGoals([
    { id: 'a1', goals: ['Explain  germination', 'Count to 10', '  '] },
    { id: 'a2', goals: ['explain germination ', 'COUNT TO 10', 'Skip count', 7] },
    { id: 'a3', goals: 'not an array' },
    { id: 'a4' },
  ])
  assert.deepEqual(
    out.map((x) => [x.name, x.source_activity_id]),
    [
      ['Explain germination', 'a1'],
      ['Count to 10', 'a1'],
      ['Skip count', 'a2'],
    ],
  )
  assert.equal(out[0].source, 'goal')
  assert.equal(out[0].source_goal, 'Explain  germination')
  assert.deepEqual(g.skillsFromActivityGoals([]), [])
  assert.deepEqual(g.skillsFromActivityGoals(null), [])
})
