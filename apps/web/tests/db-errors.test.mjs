import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { isVersionConflictCode } from '../src/lib/db-errors.ts'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const read = (p) => readFileSync(file(p), 'utf8').replace(/\r\n/g, '\n')

test('isVersionConflictCode accepts PT409 and the legacy 40001', () => {
  assert.equal(isVersionConflictCode('PT409'), true)
  assert.equal(isVersionConflictCode('40001'), true)
})

test('isVersionConflictCode rejects other codes and non-strings', () => {
  for (const v of ['23514', '42501', '23505', '', 'pt409', undefined, null, 40001, 409, {}]) {
    assert.equal(isVersionConflictCode(v), false, String(v))
  }
})

const MIGRATIONS = [
  '../../supabase/migrations/20261203_gradebook_skills.sql',
  '../../supabase/migrations/20261206_weekly_themes.sql',
  '../../supabase/migrations/20261207_newsletters.sql',
]

test('new migrations never raise 40001 and raise PT409 for every version conflict', () => {
  for (const m of MIGRATIONS) {
    const sql = read(m)
    assert.doesNotMatch(sql, /ERRCODE\s*=\s*'40001'/, m)
    const raises = sql.match(/RAISE EXCEPTION[^;]*;/g) || []
    const conflicts = raises.filter((r) => /changed\. (Refresh|Review|Reopen)/.test(r))
    assert.ok(conflicts.length >= 2, m)
    for (const r of conflicts) assert.match(r, /ERRCODE\s*=\s*'PT409'/, `${m}: ${r}`)
  }
})

test('servers map version conflicts through the shared helper', () => {
  for (const p of ['src/lib/gradebook-server.ts', 'src/lib/weekly-theme-server.ts', 'src/lib/newsletter-server.ts']) {
    const s = read(p)
    assert.match(s, /from '@\/lib\/db-errors'/, p)
    assert.doesNotMatch(s, /'40001'/, p)
  }
})
