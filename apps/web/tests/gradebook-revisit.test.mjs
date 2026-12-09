import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const read = (p) => fs.readFileSync(file(p), 'utf8').replace(/\r\n/g, '\n')
const g = loadTypescript(file('src/lib/gradebook.ts'))
const grid = loadTypescript(file('src/lib/gradebook-grid.ts'), { '@/lib/gradebook': g })

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const skill = (n, over = {}) => ({
  id: id(100 + n), school_id: id(9), class_id: id(1), subject: 'Maths', name: `Skill ${n}`, description: '',
  source: 'custom', source_activity_id: null, source_goal: null, archived: false, sort_order: n,
  created_by: id(8), created_at: '', updated_at: '', version: 1, ...over,
})
const score = (studentN, skillN, attempt, level, assessed_on, over = {}) => ({
  id: id(1000 + studentN * 100 + skillN * 10 + attempt), school_id: id(9), student_id: id(studentN), skill_id: id(100 + skillN),
  class_id: id(1), level, attempt, assessed_on, session_id: null, note: '', evidence: [], created_by: id(8),
  created_at: '', updated_at: '', version: 1, ...over,
})
const students = [{ id: id(10), name: 'Amir Khan' }, { id: id(11), name: 'Zoe Adams' }]
const NOW = '2026-11-21T00:00:00Z' // midnight, so "exactly N days" is exact
const queue = (skills, scores, opts = {}, studs = students) =>
  grid.buildRevisitQueue(grid.buildGradebookGrid({ students: studs, skills, scores, now: NOW, ...opts }), { now: NOW, ...opts })

test('exactly N days old is revisit, one day less is not', () => {
  assert.equal(queue([skill(1)], [score(10, 1, 1, 2, '2026-11-07')]).length, 1)
  assert.equal(queue([skill(1)], [score(10, 1, 1, 2, '2026-11-08')]).length, 0)
  assert.equal(queue([skill(1)], [score(10, 1, 1, 2, '2026-11-07')])[0].daysSince, 14)
})

test('level equal to belowLevel is not revisit, one below is', () => {
  assert.equal(queue([skill(1)], [score(10, 1, 1, 3, '2026-10-01')]).length, 0)
  assert.equal(queue([skill(1)], [score(10, 1, 1, 2, '2026-10-01')]).length, 1)
  assert.equal(queue([skill(1)], [score(10, 1, 1, 0, '2026-10-01')]).length, 1)
})

test('only the latest attempt counts', () => {
  const improved = [score(10, 1, 1, 1, '2026-09-01'), score(10, 1, 2, 4, '2026-10-01')]
  assert.equal(queue([skill(1)], improved).length, 0)
  const dipped = [score(10, 1, 1, 4, '2026-09-01'), score(10, 1, 2, 1, '2026-10-01')]
  const [row] = queue([skill(1)], dipped)
  assert.equal(row.latestLevel, 1)
  assert.equal(row.attempts, 2)
  assert.equal(row.trend, 'down')
  assert.equal(row.lastAssessedOn, '2026-10-01')
  const fresh = [score(10, 1, 1, 1, '2026-09-01'), score(10, 1, 2, 1, '2026-11-20')]
  assert.equal(queue([skill(1)], fresh).length, 0, 'a recent re-assessment resets the clock')
})

test('row shape carries student, skill, subject, level, attempts, date, days and trend', () => {
  const [row] = queue([skill(1, { subject: 'Reading' })], [score(11, 1, 1, 2, '2026-10-01')])
  assert.deepEqual(row, {
    studentId: id(11), studentName: 'Zoe Adams', skillId: id(101), skillName: 'Skill 1', subject: 'Reading',
    latestLevel: 2, attempts: 1, lastAssessedOn: '2026-10-01', daysSince: 51, trend: 'new',
  })
})

test('never-assessed pairs and archived skills are excluded', () => {
  assert.deepEqual(queue([skill(1)], []), [])
  assert.deepEqual(queue([skill(1, { archived: true })], [score(10, 1, 1, 0, '2026-01-01')]), [])
  const withArchived = queue([skill(1), skill(2, { archived: true })], [score(10, 1, 1, 0, '2026-01-01'), score(10, 2, 1, 0, '2026-01-01')])
  assert.deepEqual(withArchived.map((r) => r.skillId), [id(101)])
})

test('archived skills are excluded even when handed straight to the queue builder', () => {
  const g1 = grid.buildGradebookGrid({ students, skills: [skill(1)], scores: [score(10, 1, 1, 0, '2026-01-01')], now: NOW })
  g1.skills = [{ ...g1.skills[0], archived: true }]
  assert.deepEqual(grid.buildRevisitQueue(g1, { now: NOW }), [])
})

test('future and invalid dates are never revisit; daysSince never goes negative', () => {
  assert.deepEqual(queue([skill(1)], [score(10, 1, 1, 0, '2026-12-25')]), [])
  assert.deepEqual(queue([skill(1)], [score(10, 1, 1, 0, 'not-a-date')]), [])
  assert.deepEqual(queue([skill(1)], [score(10, 1, 1, 0, '')]), [])
  assert.deepEqual(grid.buildRevisitQueue(grid.buildGradebookGrid({ students, skills: [skill(1)], scores: [score(10, 1, 1, 0, '2020-01-01')], now: NOW }), { now: 'garbage' }), [])
  for (const r of queue([skill(1)], [score(10, 1, 1, 0, '2026-11-01')])) assert.ok(r.daysSince >= 0)
})

test('daysSince floors partial days', () => {
  const [row] = grid.buildRevisitQueue(
    grid.buildGradebookGrid({ students, skills: [skill(1)], scores: [score(10, 1, 1, 2, '2026-11-01')], now: '2026-11-21T18:00:00Z' }),
    { now: '2026-11-21T18:00:00Z' },
  )
  assert.equal(row.daysSince, 20)
})

test('ordering: most overdue, then lowest level, then student name, skill name, ids', () => {
  const skills = [skill(1), skill(2), skill(3), skill(4)]
  const scores = [
    score(10, 1, 1, 2, '2026-10-20'), // 32d, level 2
    score(10, 2, 1, 1, '2026-10-20'), // 32d, level 1 -> before level 2
    score(11, 3, 1, 1, '2026-10-20'), // 32d, level 1, Zoe -> after Amir level 1
    score(11, 4, 1, 0, '2026-11-01'), // 20d
    score(11, 1, 1, 0, '2026-09-01'), // oldest
  ]
  const order = queue(skills, scores).map((r) => `${r.studentName}/${r.skillName}`)
  assert.deepEqual(order, ['Zoe Adams/Skill 1', 'Amir Khan/Skill 2', 'Zoe Adams/Skill 3', 'Amir Khan/Skill 1', 'Zoe Adams/Skill 4'])
})

test('full ties are deterministic regardless of input order', () => {
  const twins = [{ id: id(20), name: 'Sam Lee' }, { id: id(21), name: 'Sam Lee' }]
  const skills = [skill(1, { name: 'Same' }), skill(2, { name: 'Same' })]
  const scores = [score(20, 1, 1, 1, '2026-10-01'), score(20, 2, 1, 1, '2026-10-01'), score(21, 1, 1, 1, '2026-10-01'), score(21, 2, 1, 1, '2026-10-01')]
  const a = queue(skills, scores, {}, twins).map((r) => `${r.studentId}:${r.skillId}`)
  const b = queue([...skills].reverse(), [...scores].reverse(), {}, [...twins].reverse()).map((r) => `${r.studentId}:${r.skillId}`)
  assert.deepEqual(a, b)
  assert.equal(new Set(a).size, 4)
})

test('does not mutate its inputs', () => {
  const g1 = grid.buildGradebookGrid({ students, skills: [skill(1)], scores: [score(10, 1, 1, 0, '2026-01-01'), score(11, 1, 1, 0, '2026-02-01')], now: NOW })
  const snapshot = JSON.stringify(g1)
  grid.buildRevisitQueue(g1, { now: NOW })
  assert.equal(JSON.stringify(g1), snapshot)
})

test('custom thresholds: afterDays and belowLevel', () => {
  const scores = [score(10, 1, 1, 3, '2026-11-01'), score(11, 1, 1, 1, '2026-11-17')]
  assert.equal(queue([skill(1)], scores).length, 0, 'defaults 14 days / below 3')
  assert.deepEqual(queue([skill(1)], scores, { afterDays: 4 }).map((r) => r.studentId), [id(11)])
  assert.deepEqual(queue([skill(1)], scores, { belowLevel: 4 }).map((r) => r.studentId), [id(10)])
  assert.deepEqual(queue([skill(1)], scores, { afterDays: 4, belowLevel: 4 }).map((r) => r.studentId), [id(10), id(11)])
  assert.equal(queue([skill(1)], [score(10, 1, 1, 1, '2026-10-30')], { afterDays: 30 }).length, 0)
  assert.equal(queue([skill(1)], [score(10, 1, 1, 1, '2026-10-22')], { afterDays: 30 }).length, 1)
  assert.equal(queue([skill(1)], [score(10, 1, 1, 1, '2026-10-01')], { afterDays: 7, belowLevel: 2 }).length, 1)
  assert.equal(queue([skill(1)], [score(10, 1, 1, 2, '2026-10-01')], { afterDays: 7, belowLevel: 2 }).length, 0)
})

test('the grid tag and the queue always agree for the same thresholds', () => {
  const skills = [skill(1), skill(2), skill(3)]
  const scores = [
    score(10, 1, 1, 0, '2026-11-20'), score(10, 2, 1, 2, '2026-11-01'), score(10, 3, 1, 3, '2026-09-01'),
    score(11, 1, 1, 1, '2026-10-01'), score(11, 2, 1, 4, '2026-08-01'), score(11, 3, 1, 3, '2026-11-10'), score(11, 3, 2, 2, '2026-11-14'),
  ]
  for (const afterDays of grid.REVISIT_AFTER_DAYS_OPTIONS) {
    for (const belowLevel of grid.REVISIT_BELOW_LEVEL_OPTIONS) {
      const v = grid.buildGradebookGrid({ students, skills, scores, now: NOW, afterDays, belowLevel })
      const tagged = v.rows.flatMap((row) => row.cells.filter((c) => c.revisit).map((c) => `${c.studentId}:${c.skillId}`)).sort()
      const queued = grid.buildRevisitQueue(v, { now: NOW, afterDays, belowLevel }).map((r) => `${r.studentId}:${r.skillId}`).sort()
      assert.deepEqual(queued, tagged, `${afterDays}d / below ${belowLevel}`)
    }
  }
})

test('defaults and option lists', () => {
  assert.equal(grid.DEFAULT_REVISIT_AFTER_DAYS, 14)
  assert.equal(grid.DEFAULT_REVISIT_BELOW_LEVEL, 3)
  assert.deepEqual([...grid.REVISIT_AFTER_DAYS_OPTIONS], [7, 14, 21, 30])
  assert.deepEqual([...grid.REVISIT_BELOW_LEVEL_OPTIONS], [2, 3, 4])
})

// ---- grouping --------------------------------------------------------------------------------

const sample = () =>
  queue([skill(1, { subject: 'Maths' }), skill(2, { subject: 'Reading' })], [
    score(10, 1, 1, 1, '2026-09-01'), score(11, 1, 1, 2, '2026-10-01'), score(10, 2, 1, 0, '2026-10-10'),
  ])

test('groupRevisitBySkill groups rows and keeps queue order', () => {
  const groups = grid.groupRevisitBySkill(sample())
  assert.deepEqual(groups.map((x) => [x.title, x.subtitle, x.rows.length]), [['Skill 1', 'Maths', 2], ['Skill 2', 'Reading', 1]])
  assert.deepEqual(groups[0].rows.map((r) => r.studentName), ['Amir Khan', 'Zoe Adams'])
})

test('groupRevisitByStudent groups rows and keeps queue order', () => {
  const groups = grid.groupRevisitByStudent(sample())
  assert.deepEqual(groups.map((x) => [x.title, x.rows.length]), [['Amir Khan', 2], ['Zoe Adams', 1]])
  assert.deepEqual(groups[0].rows.map((r) => r.skillName), ['Skill 1', 'Skill 2'])
})

test('grouping an empty queue gives no groups', () => {
  assert.deepEqual(grid.groupRevisitBySkill([]), [])
  assert.deepEqual(grid.groupRevisitByStudent([]), [])
})

test('empty-state rule text follows the thresholds', () => {
  assert.equal(grid.revisitRuleText(14, 3), 'Every skill was assessed in the last 14 days or is at level 3 and above.')
  assert.match(grid.revisitRuleText(30, 2), /last 30 days or is at level 2 and above/)
})

// ---- source wiring ---------------------------------------------------------------------------

test('grid tag and queue share the same threshold state in the screen', () => {
  const src = read('src/app/(dashboard)/gradebook/GradebookClient.tsx')
  assert.match(src, /useState\(DEFAULT_REVISIT_AFTER_DAYS\)/)
  assert.match(src, /useState\(DEFAULT_REVISIT_BELOW_LEVEL\)/)
  assert.match(src, /buildGradebookGrid\(\{[^}]*now, afterDays, belowLevel \}\)/)
  assert.match(src, /buildRevisitQueue\(grid, \{ now, afterDays, belowLevel \}\)/)
  assert.equal((src.match(/useState\(DEFAULT_REVISIT_AFTER_DAYS\)/g) ?? []).length, 1, 'one source of truth')
  const gridSrc = read('src/lib/gradebook-grid.ts')
  assert.match(gridSrc, /needsRevisit\(scores, \{ now: input\.now, afterDays: input\.afterDays, belowLevel: input\.belowLevel \}\)/)
  assert.match(gridSrc, /needsRevisit\(cell\.scores, options\)/)
  assert.match(gridSrc, /skillSummary\(cell\.scores\)/)
})

test('the queue opens the existing drawer handler in new-attempt mode', () => {
  const src = read('src/app/(dashboard)/gradebook/GradebookClient.tsx')
  assert.match(src, /onAddAttempt=\{addAttemptFor\}/)
  assert.match(src, /function addAttemptFor[\s\S]*?openCell\(r, c, null, `q:\$\{studentId\}:\$\{skillId\}`\)/)
  assert.equal((src.match(/setOpen\(\{/g) ?? []).length, 1, 'only openCell opens the drawer')
  assert.match(src, /<ScoreForm/)
})

test('the screen exposes real tabs with a count badge', () => {
  const src = read('src/app/(dashboard)/gradebook/GradebookClient.tsx')
  for (const s of ['role="tablist"', 'role="tab"', 'role="tabpanel"', 'aria-selected', 'aria-controls', 'ArrowRight', 'ArrowLeft', 'To revisit', '{queue.length}']) {
    assert.ok(src.includes(s), s)
  }
})

test('the queue panel is labelled, accessible and on brand', () => {
  const src = read('src/app/(dashboard)/gradebook/RevisitQueue.tsx')
  assert.match(src, /aria-label=\{`Add another attempt for \$\{row\.studentName\} on \$\{row\.skillName\}`\}/)
  assert.ok(src.includes('Add another attempt'))
  assert.ok(src.includes('Not assessed in'))
  assert.ok(src.includes('Level below'))
  assert.ok(src.includes('focus-visible:ring-[var(--emerald)]'))
  assert.ok(src.includes('rounded-[12px]'))
  assert.ok(src.includes('LEVEL_LABELS[row.latestLevel]'), 'level shown as text')
  assert.ok(src.includes('daysAgo(row.daysSince)'))
  assert.doesNotMatch(src, /Sparkles|Wand|purple|violet/i)
  assert.doesNotMatch(src, /fetch\(/, 'no new request')
})

test('no new API route or migration was added for the queue', () => {
  const apiDir = file('src/app/api/gradebook')
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]))
  const routes = walk(apiDir).filter((f) => /route\.ts$/.test(f)).map((f) => f.slice(apiDir.length + 1).replace(/\\/g, '/')).sort()
  assert.ok(!routes.some((r) => /revisit/i.test(r)), routes.join(', '))
})
