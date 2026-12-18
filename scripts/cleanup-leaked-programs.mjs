#!/usr/bin/env node
// Cleanup script: delete leaked Giving Gardens programs from schools that are NOT Giving Gardens.
//
// Usage:
//   node scripts/cleanup-leaked-programs.mjs           dry run (default): prints what would be deleted
//   node scripts/cleanup-leaked-programs.mjs --apply   actually delete the rows

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const require = createRequire(path.join(__dirname, '..', 'apps', 'web', 'package.json'))
const { createClient } = require('@supabase/supabase-js')

function loadEnv(path) {
  const out = {}
  let text
  try { text = readFileSync(path, 'utf8') } catch { return out }
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line)
    if (!m || line.trim().startsWith('#')) continue
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return out
}

const env = { ...loadEnv('apps/web/.env.local'), ...loadEnv('.env.local'), ...process.env }
const url = env.NEXT_PUBLIC_SUPABASE_URL
const key = env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const apply = process.argv.includes('--apply')
const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })

const GIVING_GARDENS_ID = 'd8457f50-a9c3-5e6c-ac1d-dbb0ae68b838'
const LEAKED_NAMES = ['Wild Willow', 'Farm & Forest', 'Little Willows', 'Teen Collective', 'Summer Camps']

const { data: leaked, error } = await admin
  .from('programs')
  .select('id, school_id, name')
  .neq('school_id', GIVING_GARDENS_ID)
  .in('name', LEAKED_NAMES)

if (error) {
  console.error('Error querying leaked programs:', error.message)
  process.exit(1)
}

if (!leaked || leaked.length === 0) {
  console.log('No leaked programs found. Nothing to clean up.')
  process.exit(0)
}

console.log(`Found ${leaked.length} leaked program(s):`)
for (const p of leaked) {
  console.log(`  - [${p.name}] in school ${p.school_id} (id: ${p.id})`)
}

if (!apply) {
  console.log('\nDry run. Pass --apply to delete these rows.')
  process.exit(0)
}

const ids = leaked.map((p) => p.id)
const { error: delError, count } = await admin
  .from('programs')
  .delete({ count: 'exact' })
  .in('id', ids)

if (delError) {
  console.error('Error deleting leaked programs:', delError.message)
  process.exit(1)
}

console.log(`\nDeleted ${count ?? ids.length} leaked program(s).`)
