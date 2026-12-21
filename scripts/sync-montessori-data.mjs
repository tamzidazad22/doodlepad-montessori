#!/usr/bin/env node
// Sync Supabase Auth users and Sage Montessori school data to Cloud SQL.
//
// Usage:
//   node --env-file=apps/web/.env.local scripts/sync-montessori-data.mjs
//
// Requires: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL

import { createRequire } from 'node:module'
const require = createRequire(import.meta.url.replace(/\/scripts\/.*$/, '/apps/web/package.json'))
const { createClient } = require('@supabase/supabase-js')
const pg = require('pg')

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
const DATABASE_URL = process.env.DATABASE_URL?.trim()

if (!SUPABASE_URL || !SUPABASE_KEY) { console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY'); process.exit(1) }
if (!DATABASE_URL) { console.error('Missing DATABASE_URL'); process.exit(1) }

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { autoRefreshToken: false, persistSession: false } })
const pool = new pg.Pool({ connectionString: DATABASE_URL, ssl: { rejectUnauthorized: false } })

const SAGE_SCHOOL_ID = 'dbe2b722-28d9-4591-b948-93badc967287'

const arrayColumnCache = new Map()

async function getArrayColumns(table) {
  const schema = table.includes('.') ? table.split('.')[0] : 'public'
  const name = table.includes('.') ? table.split('.')[1] : table
  if (arrayColumnCache.has(table)) return arrayColumnCache.get(table)
  const { rows } = await pool.query(
    `SELECT column_name FROM information_schema.columns WHERE table_schema=$1 AND table_name=$2 AND data_type='ARRAY'`,
    [schema, name],
  )
  const set = new Set(rows.map(r => r.column_name))
  arrayColumnCache.set(table, set)
  return set
}

async function fetchAllAuthUsers() {
  const users = []
  let page = 1
  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw error
    if (!data.users?.length) break
    users.push(...data.users)
    if (data.users.length < 1000) break
    page++
  }
  return users
}

async function syncAuthUsers(users) {
  console.log(`\nSyncing ${users.length} auth users to Cloud SQL...`)
  let synced = 0
  for (const u of users) {
    await pool.query(
      `INSERT INTO auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, last_sign_in_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET
         email = EXCLUDED.email,
         email_confirmed_at = EXCLUDED.email_confirmed_at,
         raw_app_meta_data = EXCLUDED.raw_app_meta_data,
         raw_user_meta_data = EXCLUDED.raw_user_meta_data,
         updated_at = EXCLUDED.updated_at,
         last_sign_in_at = EXCLUDED.last_sign_in_at`,
      [
        u.id,
        u.email || null,
        u.email_confirmed_at || null,
        JSON.stringify(u.app_metadata || {}),
        JSON.stringify(u.user_metadata || {}),
        u.created_at,
        u.updated_at || new Date().toISOString(),
        u.last_sign_in_at || null,
      ],
    )
    synced++
  }
  console.log(`  Upserted ${synced} auth users.`)
}

async function fetchSupabaseTable(table, filter) {
  let query = supabase.from(table).select('*')
  if (filter) query = filter(query)
  const { data, error } = await query
  if (error) throw new Error(`Failed to fetch ${table}: ${error.message}`)
  return data || []
}

async function getTableColumns(table) {
  const schema = table.includes('.') ? table.split('.')[0] : 'public'
  const name = table.includes('.') ? table.split('.')[1] : table
  const { rows } = await pool.query(
    `SELECT column_name FROM information_schema.columns WHERE table_schema=$1 AND table_name=$2 ORDER BY ordinal_position`,
    [schema, name],
  )
  return new Set(rows.map(r => r.column_name))
}

async function upsertRows(table, rows, conflictColumn = 'id') {
  if (!rows.length) { console.log(`  ${table}: 0 rows (skipped)`); return }
  const arrayCols = await getArrayColumns(table)
  const validColumns = await getTableColumns(table)
  const columns = Object.keys(rows[0]).filter(c => validColumns.has(c))
  const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ')
  const updates = columns.filter(c => c !== conflictColumn).map(c => `${c} = EXCLUDED.${c}`).join(', ')
  const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})
    ON CONFLICT (${conflictColumn}) DO UPDATE SET ${updates}`
  let count = 0
  for (const row of rows) {
    const values = columns.map(c => {
      const v = row[c]
      if (v === null || v === undefined) return null
      if (arrayCols.has(c)) return Array.isArray(v) ? v : null
      if (typeof v === 'object' && !(v instanceof Date)) return JSON.stringify(v)
      return v
    })
    try {
      await pool.query(sql, values)
      count++
    } catch (err) {
      console.warn(`  Warning: ${table} row ${row[conflictColumn]}: ${err.message}`)
    }
  }
  console.log(`  ${table}: upserted ${count}/${rows.length} rows`)
}

async function syncSchoolData() {
  console.log(`\nSyncing Sage Montessori (${SAGE_SCHOOL_ID}) data to Cloud SQL...`)
  const bySchool = (q) => q.eq('school_id', SAGE_SCHOOL_ID)

  const school = await fetchSupabaseTable('schools', (q) => q.eq('id', SAGE_SCHOOL_ID))
  await upsertRows('schools', school)

  const grades = await fetchSupabaseTable('school_grades', bySchool)
  await upsertRows('school_grades', grades)

  const operators = await fetchSupabaseTable('school_operators', bySchool)
  await upsertRows('school_operators', operators)

  const staff = await fetchSupabaseTable('staff_members', bySchool)
  await upsertRows('staff_members', staff)

  const families = await fetchSupabaseTable('families', bySchool)
  await upsertRows('families', families)

  const students = await fetchSupabaseTable('students', bySchool)
  await upsertRows('students', students)

  const accounts = await fetchSupabaseTable('student_accounts', (q) => q.eq('school_id', SAGE_SCHOOL_ID))
  await upsertRows('student_accounts', accounts, 'student_id')

  const classes = await fetchSupabaseTable('school_classes', bySchool)
  await upsertRows('school_classes', classes)

  const invoices = await fetchSupabaseTable('invoices', bySchool)
  await upsertRows('invoices', invoices)

  const announcements = await fetchSupabaseTable('announcements', bySchool)
  await upsertRows('announcements', announcements)
}

async function main() {
  console.log('=== Montessori Data Sync ===')

  const users = await fetchAllAuthUsers()
  console.log(`Fetched ${users.length} users from Supabase Auth.`)
  await syncAuthUsers(users)
  await syncSchoolData()

  const { rows: [{ count: userCount }] } = await pool.query('SELECT count(*) FROM auth.users')
  const { rows: [{ count: schoolCount }] } = await pool.query('SELECT count(*) FROM schools')
  console.log(`\n=== Verification ===`)
  console.log(`Cloud SQL auth.users: ${userCount}`)
  console.log(`Cloud SQL schools: ${schoolCount}`)

  await pool.end()
  console.log('\nSync complete.')
}

main().catch((err) => { console.error('Sync failed:', err); process.exit(1) })
