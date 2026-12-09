// Runs the school settings migration against a throwaway Postgres (PGlite), the same way the
// invitation database test does. Needs @electric-sql/pglite (set PGLITE_MODULE to its path).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite')
const migration = (name) =>
  readFileSync(fileURLToPath(new URL(`../../../supabase/migrations/${name}`, import.meta.url)), 'utf8')
const sql = migration('20261107_school_settings.sql')
const profileSql = migration('20261108_school_profile.sql')

async function database() {
  const db = new PGlite()
  await db.exec(`
    CREATE TABLE schools (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL);
    CREATE TABLE learning_sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid, timezone text, starts_at timestamptz);
  `)
  return db
}

test('new columns get safe defaults and existing schools keep the zone their sessions use', async () => {
  const db = await database()
  await db.exec(`
    INSERT INTO schools (id, name) VALUES
      ('00000000-0000-4000-8000-000000000001', 'London'),
      ('00000000-0000-4000-8000-000000000002', 'No sessions');
    INSERT INTO learning_sessions (school_id, timezone, starts_at) VALUES
      ('00000000-0000-4000-8000-000000000001', 'Europe/London', '2026-01-01'),
      ('00000000-0000-4000-8000-000000000001', 'Europe/London', '2026-02-01');
  `)
  await db.exec(sql)
  const { rows } = await db.query('SELECT name, time_zone, currency, payment_instructions FROM schools ORDER BY name')
  assert.deepEqual(rows, [
    { name: 'London', time_zone: 'Europe/London', currency: 'USD', payment_instructions: null },
    { name: 'No sessions', time_zone: 'America/Toronto', currency: 'USD', payment_instructions: null },
  ])
})

test('it can be applied twice, and rejects unsupported currencies and oversized instructions', async () => {
  const db = await database()
  await db.exec(sql)
  await db.exec(sql)
  await db.exec(`INSERT INTO schools (name) VALUES ('ok')`)
  await assert.rejects(db.exec(`UPDATE schools SET currency = 'JPY'`))
  await assert.rejects(db.exec(`UPDATE schools SET payment_instructions = repeat('x', 1001)`))
  await db.exec(`UPDATE schools SET currency = 'EUR', payment_instructions = repeat('x', 1000)`)
})

test('the school profile migration adds optional contact fields with length limits', async () => {
  const db = await database()
  await db.exec(sql)
  await db.exec(profileSql)
  await db.exec(profileSql)
  await db.exec(`INSERT INTO schools (name) VALUES ('ok')`)
  const { rows } = await db.query('SELECT contact_email, phone, address, website, logo_path FROM schools')
  assert.deepEqual(rows[0], { contact_email: null, phone: null, address: null, website: null, logo_path: null })
  await assert.rejects(db.exec(`UPDATE schools SET phone = repeat('1', 41)`))
  await assert.rejects(db.exec(`UPDATE schools SET address = repeat('x', 301)`))
  await db.exec(`UPDATE schools SET contact_email = 'a@b.co', phone = '555', address = 'x', website = 'https://b.co', logo_path = 'id/logo.png'`)
})
