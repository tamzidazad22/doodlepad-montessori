import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Regression guard: a plain `node --test tests/*.test.mjs` must never touch live systems.
// Any test file that loads .env.local, or imports the Supabase client or pg, must contain
// the RUN_LIVE_E2E opt-in gate so its live tests are skipped by default.
const dir = path.dirname(fileURLToPath(import.meta.url))
const GATE = 'RUN_LIVE_E2E'
const self = path.basename(fileURLToPath(import.meta.url))
const files = readdirSync(dir).filter((f) => f.endsWith('.test.mjs') && f !== self)

const risky = (src) =>
  /loadEnvFile/.test(src) ||
  /from\s+['"]@supabase\/supabase-js['"]/.test(src) ||
  /from\s+['"]pg['"]/.test(src) ||
  /require\(\s*['"](?:@supabase\/supabase-js|pg)['"]\s*\)/.test(src)

test('tests that could reach live systems are gated behind RUN_LIVE_E2E', () => {
  const offenders = files.filter((f) => {
    const src = readFileSync(path.join(dir, f), 'utf8')
    return risky(src) && !src.includes(GATE)
  })
  assert.deepEqual(offenders, [], `Ungated live-capable tests: ${offenders.join(', ')}`)
})

test('every gated file only reads the flag as an explicit opt-in', () => {
  for (const f of files) {
    const src = readFileSync(path.join(dir, f), 'utf8')
    if (!risky(src)) continue
    assert.match(src, /RUN_LIVE_E2E\s*===\s*'1'/, `${f} must compare RUN_LIVE_E2E to '1'`)
  }
})
