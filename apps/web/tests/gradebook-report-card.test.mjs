import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const read = (p) => fs.readFileSync(file(p), 'utf8')
const rc = loadTypescript(file('src/lib/gradebook-report-card.ts'))

test('distribution counts unassessed skills as level 0', () => {
  assert.deepEqual({ ...rc.levelDistribution([null, 0, 1, 2, 3, 3, 4]) }, { 0: 2, 1: 1, 2: 1, 3: 2, 4: 1 })
})

test('overall mastery is the percent of skills at level 3 or 4', () => {
  assert.equal(rc.overallMasteryPercent([]), 0)
  assert.equal(rc.overallMasteryPercent([3, 4, 2, null]), 50)
  assert.equal(rc.overallMasteryPercent([1, 2]), 0)
})

test('report labels follow the mastery wording', () => {
  assert.equal(rc.REPORT_LEVEL_LABELS[0], 'Unintroduced')
  assert.equal(rc.REPORT_LEVEL_LABELS[4], 'Extending / Mentor')
})

test('attempt history reads as a chain', () => {
  const text = rc.attemptHistoryText(
    [{ attempt: 1, level: 1, assessed_on: '2026-10-12' }, { attempt: 2, level: 3, assessed_on: '2026-11-10' }],
    (d) => d,
  )
  assert.equal(text, 'Attempt 1 on 2026-10-12: Level 1 -> Attempt 2 on 2026-11-10: Level 3')
})

test('tab resolves from ?tab= or ?view=', () => {
  assert.equal(rc.resolveGradebookTab({ tab: 'reports' }), 'reports')
  assert.equal(rc.resolveGradebookTab({ view: 'reports' }), 'reports')
  assert.equal(rc.resolveGradebookTab({ tab: 'nope' }), 'grid')
})

test('Progress Reports opens the Gradebook report cards and the client wires the tab', () => {
  assert.match(read('src/app/(dashboard)/learning-progress/page.tsx'), /\/gradebook\?tab=reports/)
  const client = read('src/app/(dashboard)/gradebook/GradebookClient.tsx')
  assert.match(client, /\['reports', 'Report Cards'\]/)
  assert.match(client, /StudentReportCard/)
  const card = read('src/app/(dashboard)/gradebook/StudentReportCard.tsx')
  assert.match(card, /window\.print\(\)/)
  assert.match(card, /@media print/)
  assert.match(card, /Guardian Term Narrative/)
})
