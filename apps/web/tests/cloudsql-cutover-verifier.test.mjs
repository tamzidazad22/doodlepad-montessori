import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import {
  assertCampusDatabase,
  databaseNameFromUrl,
  parseEnvFile,
  summarizeLedger,
} from '../../../scripts/verify-cloudsql-cutover.mjs'

const scriptPath = fileURLToPath(
  new URL('../../../scripts/verify-cloudsql-cutover.mjs', import.meta.url),
)

test('env parser handles comments, export syntax, quoted values, and embedded equals', () => {
  const parsed = parseEnvFile(`
# comment
export DATABASE_URL="postgresql://example.invalid:5432/campus?sslmode=require"
ADMIN_SECRET_TOKEN='value=with=equals'
INVALID-KEY=nope
`)
  assert.equal(parsed.DATABASE_URL, 'postgresql://example.invalid:5432/campus?sslmode=require')
  assert.equal(parsed.ADMIN_SECRET_TOKEN, 'value=with=equals')
  assert.equal(parsed['INVALID-KEY'], undefined)
})

test('database guard accepts only an exact campus database name', () => {
  assert.equal(databaseNameFromUrl('postgresql://user:pass@example.invalid:5432/campus'), 'campus')
  assert.equal(assertCampusDatabase('postgres://example.invalid/campus'), 'campus')
  assert.throws(
    () => assertCampusDatabase('postgresql://example.invalid/production'),
    /expected database campus/,
  )
  assert.throws(() => assertCampusDatabase('https://example.invalid/campus'), /PostgreSQL protocol/)
})

test('ledger summary reports pending, drifted, and unexpected entries without SQL execution', () => {
  const plan = [
    { name: 'a.sql', checksum: 'aaa' },
    { name: 'b.sql', checksum: 'bbb' },
    { name: 'c.sql', checksum: 'ccc' },
  ]
  const rows = [
    { name: 'a.sql', checksum: 'aaa' },
    { name: 'b.sql', checksum: 'changed' },
    { name: 'old.sql', checksum: 'old' },
  ]
  assert.deepEqual(summarizeLedger(plan, rows), {
    pending: ['c.sql'],
    drifted: ['b.sql'],
    unexpected: ['old.sql'],
    applied: 3,
    expected: 3,
  })
})

test('verifier is read-only, bounded, and does not embed deployment credentials', async () => {
  const source = await readFile(scriptPath, 'utf8')
  assert.match(source, /BEGIN READ ONLY/)
  assert.match(source, /statement_timeout/)
  assert.match(source, /connectionTimeoutMillis/)
  assert.match(source, /expected database campus/)
  assert.match(source, /request\.jwt\.claim\.sub/)
  assert.doesNotMatch(source, /DoodlepadNew|34\.121\.167\.64|doodlepad-admin-2026/)
  assert.doesNotMatch(source, /\b(INSERT|UPDATE|DELETE|ALTER|CREATE|DROP|TRUNCATE)\s+(?:TABLE|INTO|FROM)/i)
})
