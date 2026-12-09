import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { buildPlan, stableId, ACCOUNTS } from '../../../scripts/seed-giving-gardens.mjs'

test('dry run prints the plan without needing the network', () => {
  const res = spawnSync(process.execPath, ['../../scripts/seed-giving-gardens.mjs'], { encoding: 'utf8', timeout: 20000, env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: '' } })
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /DRY RUN/)
  assert.match(res.stdout, /Giving Gardens of Indiana/)
  assert.match(res.stdout, /teacher1@givinggardens\.demo/)
})

test('plan is deterministic, demo-only and has one open and one edited shift', () => {
  const now = new Date('2026-11-24T15:00:00Z')
  const a = buildPlan(now)
  const b = buildPlan(now)
  assert.deepEqual(a.entries, b.entries)
  assert.ok(ACCOUNTS.every((x) => x.email.endsWith('@givinggardens.demo')))
  assert.equal(a.counts.openEntries, 1)
  assert.equal(a.counts.editedEntries, 1)
  assert.ok(a.entries.every((e) => !e.clock_out_at || e.clock_out_at >= e.clock_in_at))
  assert.equal(new Set(a.entries.map((e) => e.id)).size, a.entries.length)
  assert.equal(stableId('school'), stableId('school'))
})
