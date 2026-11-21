import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const read = (p) => fs.readFileSync(file(p), 'utf8').replace(/\r\n/g, '\n')
const { gradebookEmptyState, syncResultMessage } = loadTypescript(file('src/lib/gradebook-empty-state.ts'))

const GENERIC = "Sync skills from this class's lesson goals, or add one yourself."

test('empty state: no plan assigned links to Curriculum', () => {
  const m = gradebookEmptyState({ hasPlans: false, goalCount: null, skillCount: 0 })
  assert.equal(m.title, 'No skills to score yet')
  assert.match(m.body, /no curriculum plan yet\. Assign one in Curriculum/)
  assert.deepEqual(m.action, { label: 'Open Curriculum', href: '/curriculum' })
})

test('empty state: plans without goals', () => {
  const m = gradebookEmptyState({ hasPlans: true, goalCount: 0, skillCount: 0 })
  assert.match(m.body, /don't have learning goals yet\. Add goals to an activity/)
  assert.equal(m.action, undefined)
})

test('empty state: plans with goals not yet synced, and unknown inputs, use the generic message', () => {
  assert.equal(gradebookEmptyState({ hasPlans: true, goalCount: 4, skillCount: 0 }).body, GENERIC)
  assert.equal(gradebookEmptyState({}).body, GENERIC)
  assert.equal(gradebookEmptyState({ hasPlans: undefined, goalCount: undefined }).body, GENERIC)
  assert.equal(gradebookEmptyState({ hasPlans: true, goalCount: null }).body, GENERIC)
  assert.equal(gradebookEmptyState({ hasPlans: true, goalCount: -3 }).body, GENERIC)
  assert.equal(gradebookEmptyState({ hasPlans: true, goalCount: Number.NaN }).body, GENERIC)
})

test('empty state: a fresh sync result overrides the page payload', () => {
  const m = gradebookEmptyState({ hasPlans: true, goalCount: 5, sync: { hasPlans: false, goalsFound: 0 } })
  assert.match(m.body, /no curriculum plan yet/)
})

test('sync: created skills, singular and plural', () => {
  assert.equal(syncResultMessage({ created: 1, goalsFound: 1 }).text, 'Added 1 skill from class goals.')
  assert.equal(syncResultMessage({ created: 3, goalsFound: 3 }).text, 'Added 3 skills from class goals.')
  assert.equal(syncResultMessage({ created: 3, goalsFound: 3 }).tone, 'success')
})

test('sync: created plus archived mentions the archived ones', () => {
  assert.equal(
    syncResultMessage({ created: 2, archivedSkipped: 1, goalsFound: 3 }).text,
    'Added 2 skills from class goals. 1 archived skill was left as it is.',
  )
  assert.match(syncResultMessage({ created: 1, archivedSkipped: 4, goalsFound: 5 }).text, /4 archived skills were left as they are\./)
})

test('sync: all goals already skills', () => {
  const m = syncResultMessage({ created: 0, alreadyPresent: 6, archivedSkipped: 0, goalsFound: 6, hasPlans: true })
  assert.equal(m.text, 'Already up to date. All 6 goals from this class are skills.')
  assert.equal(m.tone, 'info')
  assert.equal(syncResultMessage({ created: 0, alreadyPresent: 1, goalsFound: 1 }).text, 'Already up to date. The 1 goal from this class is already a skill.')
})

test('sync: already up to date with some archived skills', () => {
  assert.equal(
    syncResultMessage({ created: 0, alreadyPresent: 4, archivedSkipped: 2, goalsFound: 6 }).text,
    'Already up to date. All 6 goals from this class are skills. 2 archived skills were left as they are.',
  )
})

test('sync: archived-only goals are not claimed as active skills', () => {
  const m = syncResultMessage({ created: 0, alreadyPresent: 0, archivedSkipped: 3, goalsFound: 3 })
  assert.match(m.text, /^Nothing new to add\. All 3 goals from this class match skills you archived/)
  assert.match(syncResultMessage({ archivedSkipped: 1, goalsFound: 1 }).text, /The 1 goal from this class matches skills you archived, so it was left as it is\./)
})

test('sync: no goals explains why, by plan state', () => {
  assert.match(syncResultMessage({ created: 0, goalsFound: 0, hasPlans: false }).text, /no curriculum plan yet/)
  assert.match(syncResultMessage({ created: 0, goalsFound: 0, hasPlans: true }).text, /don't have learning goals yet/)
  assert.match(syncResultMessage({ created: 0, goalsFound: 0 }).text, /No goals were found/)
})

test('sync: zero, undefined and junk values never print NaN or undefined', () => {
  for (const r of [undefined, null, {}, { created: Number.NaN, goalsFound: -1 }, { created: null, alreadyPresent: null }]) {
    const t = syncResultMessage(r).text
    assert.ok(t.length > 0)
    assert.doesNotMatch(t, /NaN|undefined|null|-\d/)
  }
})

test('sync response carries the counts and the page payload carries the plan facts', () => {
  const route = read('src/app/api/gradebook/skills/sync/route.ts')
  assert.match(route, /NextResponse\.json\(result\)/)
  const server = read('src/lib/gradebook-server.ts')
  for (const key of ['created', 'alreadyPresent', 'archivedSkipped', 'goalsFound', 'hasPlans']) {
    assert.match(server, new RegExp(`^[ ]+${key}: (number|boolean)`, 'm'), key)
  }
  const gr = read('src/lib/gradebook-route.ts')
  assert.match(gr, /hasPlans: planIds\.length > 0/)
  assert.match(gr, /goalCount/)
  // Goal lookups stay school scoped and read only.
  assert.match(server, /from\('learning_activities'\)[\s\S]{0,120}\.eq\('school_id', schoolId\)/)
})

test('sync handler shows the result in a polite live region and clears it on class change', () => {
  const src = read('src/app/(dashboard)/gradebook/GradebookClient.tsx')
  assert.match(src, /syncResultMessage\(counts\)/)
  assert.match(src, /role="status" aria-live="polite"[^>]*>\s*\{status && <p>\{status\}<\/p>\}\s*\{syncResult && /)
  const from = src.indexOf('setClassId(e.target.value)')
  assert.ok(from > 0)
  const change = src.slice(from, src.indexOf('void load(e.target.value)', from))
  assert.match(change, /setSyncResult\(null\)/)
  // The real API error still reaches the user.
  assert.match(src, /setError\(e instanceof Error \? e\.message : 'Skills could not be synced/)
  assert.match(src, /gradebookEmptyState\(\{ hasPlans: data\?\.hasPlans/)
})
