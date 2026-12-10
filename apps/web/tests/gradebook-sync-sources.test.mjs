import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const read = (p) => fs.readFileSync(file(p), 'utf8').replace(/\r\n/g, '\n')

test('gradebook-server: exports listCurriculumTopicCandidates', () => {
  const src = read('src/lib/gradebook-server.ts')
  assert.match(src, /export async function listCurriculumTopicCandidates/)
  assert.match(src, /curriculum_plans/)
  assert.match(src, /curriculum_subjects/)
})

test('gradebook-server: exports listWeeklyThemeCandidates', () => {
  const src = read('src/lib/gradebook-server.ts')
  assert.match(src, /export async function listWeeklyThemeCandidates/)
  assert.match(src, /weekly_themes/)
})

test('gradebook-server: listWeeklyThemeCandidates harvests focus skills and falls back to question/summary', () => {
  const src = read('src/lib/gradebook-server.ts')
  const themeFuncMatch = src.match(/listWeeklyThemeCandidates[\s\S]+?syncSkillsFromCurriculumTopics/)
  assert.ok(themeFuncMatch, 'listWeeklyThemeCandidates found')
  const code = themeFuncMatch[0]
  assert.match(code, /f\.focus/)
  assert.match(code, /th\.question\s*\?\?\s*th\.summary/)
  assert.match(code, /f\.lessons/)
})

test('gradebook-server: exports syncSkillsFromCurriculumTopics', () => {
  const src = read('src/lib/gradebook-server.ts')
  assert.match(src, /export async function syncSkillsFromCurriculumTopics/)
  assert.match(src, /source: 'curriculum_topics'/)
})

test('gradebook-server: exports syncSkillsFromWeeklyThemes', () => {
  const src = read('src/lib/gradebook-server.ts')
  assert.match(src, /export async function syncSkillsFromWeeklyThemes/)
  assert.match(src, /source: 'weekly_themes'/)
})

test('gradebook-server: syncSkillsFromCurriculumTopics uses planIdsFromAssignments', () => {
  const src = read('src/lib/gradebook-server.ts')
  assert.match(src, /syncSkillsFromCurriculumTopics[\s\S]{0,1200}planIdsFromAssignments/)
})

test('gradebook-server: skills inserted with source custom (respects CHECK constraint)', () => {
  const src = read('src/lib/gradebook-server.ts')
  const topicsMatch = src.match(/syncSkillsFromCurriculumTopics[\s\S]+?syncSkillsFromWeeklyThemes/)
  assert.ok(topicsMatch, 'function body found')
  assert.match(topicsMatch[0], /source: 'custom'/)
})

test('sync route: handles curriculum_topics and weekly_themes sources', () => {
  const src = read('src/app/api/gradebook/skills/sync/route.ts')
  assert.match(src, /curriculum_topics/)
  assert.match(src, /weekly_themes/)
  assert.match(src, /syncSkillsFromCurriculumTopics/)
  assert.match(src, /syncSkillsFromWeeklyThemes/)
  assert.match(src, /syncSkillsFromGoals/)
  assert.match(src, /else\s*\{[\s\S]{0,100}syncSkillsFromGoals/)
})

test('gradebook-empty-state: SyncCounts has source field', () => {
  const src = read('src/lib/gradebook-empty-state.ts')
  assert.match(src, /source\?.*curriculum_topics.*weekly_themes/)
})

test('gradebook-empty-state: syncResultMessage uses source for labels', () => {
  const src = read('src/lib/gradebook-empty-state.ts')
  assert.match(src, /curriculum topics/)
  assert.match(src, /weekly themes/)
})

test('gradebook-empty-state: syncResultMessage source-aware messages', () => {
  const { syncResultMessage } = loadTypescript(file('src/lib/gradebook-empty-state.ts'))

  const r1 = syncResultMessage({ created: 3, goalsFound: 3, source: 'curriculum_topics' })
  assert.equal(r1.tone, 'success')
  assert.match(r1.text, /curriculum topics/)

  const r2 = syncResultMessage({ created: 1, goalsFound: 1, source: 'weekly_themes' })
  assert.equal(r2.tone, 'success')
  assert.match(r2.text, /weekly themes/)

  const r3 = syncResultMessage({ created: 2, goalsFound: 2 })
  assert.equal(r3.tone, 'success')
  assert.match(r3.text, /class goals/)

  const r4 = syncResultMessage({ created: 0, alreadyPresent: 4, goalsFound: 4, source: 'curriculum_topics' })
  assert.equal(r4.tone, 'info')
  assert.match(r4.text, /Curriculum topics already up to date/)

  const r5 = syncResultMessage({ created: 0, alreadyPresent: 2, goalsFound: 2, source: 'weekly_themes' })
  assert.equal(r5.tone, 'info')
  assert.match(r5.text, /Weekly themes already up to date/)

  const r6 = syncResultMessage({ created: 0, goalsFound: 0, source: 'weekly_themes' })
  assert.equal(r6.tone, 'info')
  assert.equal(r6.text, 'No weekly themes or focus skills were found for this school, so no skills were added.')
})

test('GradebookClient: sync menu has three source options', () => {
  const src = read('src/app/(dashboard)/gradebook/GradebookClient.tsx')
  assert.match(src, /curriculum_topics/)
  assert.match(src, /weekly_themes/)
  assert.match(src, /From Curriculum Topics/)
  assert.match(src, /From Weekly Themes/)
  assert.match(src, /From Class Goals/)
})

test('GradebookClient: sync posts source in the request body', () => {
  const src = read('src/app/(dashboard)/gradebook/GradebookClient.tsx')
  assert.match(src, /JSON\.stringify\(\{[^}]*classId[^}]*source/)
})

test('existing gradebook-empty-state tests still pass: backward compat', () => {
  const { syncResultMessage } = loadTypescript(file('src/lib/gradebook-empty-state.ts'))
  assert.equal(syncResultMessage({ created: 1, goalsFound: 1 }).text, 'Added 1 skill from class goals.')
  assert.equal(syncResultMessage({ created: 3, goalsFound: 3 }).text, 'Added 3 skills from class goals.')
})
