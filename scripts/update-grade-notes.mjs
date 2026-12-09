#!/usr/bin/env node
// One-off: update grade_notes for the 5 Everroot classes in the live DB.
// Uses direct Postgres + JWT impersonation to satisfy the school-owner RLS policy.
// Usage: node scripts/update-grade-notes.mjs

import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import pg from 'pg'

const SCHOOL_ID = 'ebf28897-84dc-5184-b951-21147220f3bd'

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

const envPath = new URL('../apps/web/.env.local', import.meta.url).pathname
const env = loadEnv(envPath)

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, SUPABASE_DB_URL: dbUrl } = env
if (!url || !key) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local')
  process.exit(1)
}
if (!dbUrl) {
  console.error('Missing SUPABASE_DB_URL in .env.local')
  process.exit(1)
}

// Find the school operator's user_id via admin API
const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
const { data: opRows, error: opErr } = await admin
  .from('school_operators')
  .select('user_id')
  .eq('school_id', SCHOOL_ID)
  .not('user_id', 'is', null)
  .limit(1)

if (opErr || !opRows?.length) {
  console.error('Could not find school operator:', opErr?.message ?? 'no rows')
  process.exit(1)
}
const operatorId = opRows[0].user_id
console.log(`Using operator user_id: ${operatorId}`)

const updates = [
  { prefix: 'Studio 3', grade_notes: 'Grades 3–5' },
  { prefix: 'Studio 6', grade_notes: 'Grades 6–8' },
  { prefix: 'Tutoring: Foundational', grade_notes: 'Levels 1–2' },
  { prefix: 'Tutoring: Intermediate', grade_notes: 'Levels 3–5' },
  { prefix: 'Friday', grade_notes: 'All Grades (3–8)' },
]

const pool = new pg.Pool({ connectionString: dbUrl, max: 1, ssl: { rejectUnauthorized: false } })
const client = await pool.connect()

let failed = false
try {
  for (const { prefix, grade_notes } of updates) {
    try {
      await client.query('BEGIN')
      await client.query(
        `SELECT set_config('request.jwt.claims', $1, true)`,
        [JSON.stringify({ sub: operatorId, role: 'authenticated' })]
      )
      const result = await client.query(
        `UPDATE public.school_classes
         SET grade_notes = $1
         WHERE school_id = $2 AND name LIKE $3
         RETURNING id, name, grade_notes`,
        [grade_notes, SCHOOL_ID, `${prefix}%`]
      )
      await client.query('COMMIT')
      if (result.rows.length === 0) {
        console.warn(`  WARN [${prefix}%]: no rows matched`)
      } else {
        for (const row of result.rows) {
          console.log(`  OK  "${row.name}" → grade_notes: "${row.grade_notes}"`)
        }
      }
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      console.error(`  FAIL [${prefix}%]: ${err.message}`)
      failed = true
    }
  }
} finally {
  client.release()
  await pool.end()
}

process.exit(failed ? 1 : 0)
