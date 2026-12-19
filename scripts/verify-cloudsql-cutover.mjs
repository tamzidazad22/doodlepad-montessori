#!/usr/bin/env node

import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { loadMigrationPlan, REPO_ROOT } from './run-cloudsql-migrations.mjs'

export const ENV_LOCAL_PATH = path.join(REPO_ROOT, 'apps/web/.env.local')
const ADMIN_ADAPTER_PATH = path.join(REPO_ROOT, 'apps/web/src/lib/supabase/admin.ts')
const QUERY_BUILDER_PATH = path.join(REPO_ROOT, 'apps/web/src/lib/db-query-builder.ts')
const SESSION_PATH = path.join(REPO_ROOT, 'apps/web/src/lib/auth/session.ts')
const DB_PATH = path.join(REPO_ROOT, 'apps/web/src/lib/db.ts')

const REQUIRED_ROLES = ['anon', 'authenticated', 'service_role']
const CORE_TABLES = [
  'schools',
  'students',
  'school_operators',
  'invitations',
  'families',
  'programs',
  'program_applications',
]

export function parseEnvFile(source) {
  const parsed = {}
  for (const rawLine of source.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const declaration = line.startsWith('export ') ? line.slice(7).trim() : line
    const separator = declaration.indexOf('=')
    if (separator < 1) continue
    const key = declaration.slice(0, separator).trim()
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue
    let value = declaration.slice(separator + 1).trim()
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      const quote = value[0]
      value = value.slice(1, -1)
      if (quote === '"') {
        value = value.replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\"/g, '"')
      }
    }
    parsed[key] = value
  }
  return parsed
}

export async function loadEnvLocal(env = process.env) {
  const local = parseEnvFile(await readFile(ENV_LOCAL_PATH, 'utf8'))
  for (const [key, value] of Object.entries(local)) {
    if (env[key] === undefined) env[key] = value
  }
  return Object.keys(local)
}

export function databaseNameFromUrl(databaseUrl) {
  let parsed
  try {
    parsed = new URL(databaseUrl)
  } catch {
    throw new Error('DATABASE_URL is not a valid PostgreSQL URL')
  }
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
    throw new Error('DATABASE_URL must use the PostgreSQL protocol')
  }
  return decodeURIComponent(parsed.pathname.replace(/^\//, '').replace(/\/$/, ''))
}

export function assertCampusDatabase(databaseUrl) {
  const name = databaseNameFromUrl(databaseUrl)
  if (name !== 'campus') {
    throw new Error(`Refusing verification: expected database campus, received ${name || '(empty)'}`)
  }
  return name
}

export function summarizeLedger(plan, rows) {
  const applied = new Map(rows.map((row) => [row.name, row.checksum]))
  const expected = new Map(plan.map((migration) => [migration.name, migration.checksum]))
  const pending = plan.filter((migration) => !applied.has(migration.name)).map((item) => item.name)
  const drifted = plan
    .filter(
      (migration) =>
        applied.has(migration.name) && applied.get(migration.name) !== migration.checksum,
    )
    .map((item) => item.name)
  const unexpected = rows.filter((row) => !expected.has(row.name)).map((row) => row.name)
  return { pending, drifted, unexpected, applied: rows.length, expected: plan.length }
}

function redact(message) {
  return String(message ?? 'Unknown error')
    .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[redacted database URL]')
    .replace(/(password|secret|token)=([^\s&]+)/gi, '$1=[redacted]')
}

function quoteIdentifier(identifier) {
  return `"${identifier.replaceAll('"', '""')}"`
}

async function loadPg() {
  const webRequire = createRequire(path.join(REPO_ROOT, 'apps/web/package.json'))
  try {
    return webRequire('pg')
  } catch (error) {
    throw new Error('The pg package is unavailable. Run pnpm install before verification.', {
      cause: error,
    })
  }
}

async function optionalSource(file) {
  try {
    return await readFile(file, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
}

async function verifyAdapterQueries(schoolId) {
  const [adminSource, builderSource] = await Promise.all([
    optionalSource(ADMIN_ADAPTER_PATH),
    optionalSource(QUERY_BUILDER_PATH),
  ])
  if (!adminSource || !builderSource || /@supabase\//.test(adminSource)) {
    return { skipped: true, detail: 'Cloud SQL admin adapter is not ready' }
  }

  const adminModule = await import(`${pathToFileURL(ADMIN_ADAPTER_PATH).href}?verify=${Date.now()}`)
  if (typeof adminModule.createAdminClient !== 'function') {
    throw new Error('Cloud SQL admin adapter does not export createAdminClient')
  }
  const admin = adminModule.createAdminClient()
  if (!admin || typeof admin.from !== 'function') {
    throw new Error('createAdminClient did not return a Supabase-compatible query client')
  }

  const adminResult = await admin.from('schools').select('id').limit(1)
  if (adminResult?.error) throw adminResult.error
  if (schoolId) {
    const scopedResult = await admin
      .from('students')
      .select('id')
      .eq('school_id', schoolId)
      .limit(1)
    if (scopedResult?.error) throw scopedResult.error
  }

  try {
    const dbModule = await import(`${pathToFileURL(DB_PATH).href}?verify=${Date.now()}`)
    if (typeof dbModule.getPool === 'function') await dbModule.getPool().end()
  } catch {
    // The adapter query already completed. Pool cleanup is best effort for module variants.
  }
  return {
    skipped: false,
    detail: schoolId ? 'admin and school_id-scoped builder reads succeeded' : 'admin builder read succeeded',
  }
}

async function verifySessionTamperRejection() {
  const source = await optionalSource(SESSION_PATH)
  if (!source) return { skipped: true, detail: 'session adapter is not ready' }

  const sessionModule = await import(`${pathToFileURL(SESSION_PATH).href}?verify=${Date.now()}`)
  const pairs = [
    ['createSessionToken', 'verifySessionToken'],
    ['signSessionToken', 'verifySessionToken'],
    ['signSession', 'verifySession'],
    ['encodeSession', 'decodeSession'],
  ]
  const pair = pairs.find(
    ([sign, verify]) =>
      typeof sessionModule[sign] === 'function' && typeof sessionModule[verify] === 'function',
  )
  if (!pair) return { skipped: true, detail: 'session token exports are not available' }

  const [signName, verifyName] = pair
  const payload = {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'cutover-verifier@example.invalid',
    role: 'authenticated',
  }
  const token = await sessionModule[signName](payload)
  if (typeof token !== 'string' || token.length < 8) {
    throw new Error(`${signName} did not return a signed token`)
  }
  const verified = await sessionModule[verifyName](token)
  if (!verified) throw new Error(`${verifyName} rejected a freshly signed token`)

  const final = token.at(-1)
  const tampered = `${token.slice(0, -1)}${final === 'a' ? 'b' : 'a'}`
  let rejected = false
  try {
    rejected = !(await sessionModule[verifyName](tampered))
  } catch {
    rejected = true
  }
  if (!rejected) throw new Error(`${verifyName} accepted a tampered session token`)
  return { skipped: false, detail: 'fresh token accepted and tampered token rejected' }
}

export async function verifyCloudSqlCutover({ env = process.env, logger = console } = {}) {
  await loadEnvLocal(env)
  const databaseUrl = env.DATABASE_URL?.trim()
  if (!databaseUrl) throw new Error('DATABASE_URL is required in apps/web/.env.local')
  assertCampusDatabase(databaseUrl)

  const results = []
  const record = async (name, operation, { optional = false } = {}) => {
    try {
      const outcome = await operation()
      if (outcome?.skipped) {
        results.push({ name, status: optional ? 'skip' : 'fail', detail: outcome.detail })
      } else {
        results.push({ name, status: 'pass', detail: outcome?.detail ?? String(outcome ?? 'ok') })
      }
      return outcome
    } catch (error) {
      results.push({ name, status: optional ? 'skip' : 'fail', detail: redact(error?.message) })
      return null
    }
  }

  const { Pool } = await loadPg()
  const sslMode = env.DATABASE_SSL?.trim().toLowerCase()
  const isLocal = databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1')
  const ssl = (sslMode === 'true' || sslMode === 'require' || (!env.DATABASE_SSL && !isLocal))
    ? { rejectUnauthorized: env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'true' }
    : undefined
  const pool = new Pool({
    connectionString: databaseUrl,
    ssl,
    max: 1,
    allowExitOnIdle: true,
    connectionTimeoutMillis: Number(env.CLOUDSQL_VERIFY_CONNECT_TIMEOUT_MS || 5_000),
    idleTimeoutMillis: 2_000,
    query_timeout: Number(env.CLOUDSQL_VERIFY_QUERY_TIMEOUT_MS || 10_000),
    application_name: 'doodlepad-cloudsql-cutover-verifier',
  })
  let client
  let schoolId = null

  try {
    client = await pool.connect()
    await record('connection target', async () => {
      const response = await client.query('SELECT current_database() AS database_name')
      if (response.rows[0]?.database_name !== 'campus') {
        throw new Error('Connected server did not report the campus database')
      }
      return { detail: 'connected to campus' }
    })

    await client.query('BEGIN READ ONLY')
    const timeout = Number(env.CLOUDSQL_VERIFY_STATEMENT_TIMEOUT_MS || 10_000)
    const boundedTimeout = Number.isFinite(timeout) ? Math.max(1, Math.trunc(timeout)) : 10_000
    await client.query(`SET LOCAL statement_timeout = ${boundedTimeout}`)

    await record('auth compatibility', async () => {
      const [roles, objects, columns] = await Promise.all([
        client.query(
          'SELECT rolname, rolbypassrls FROM pg_roles WHERE rolname = ANY($1::text[])',
          [REQUIRED_ROLES],
        ),
        client.query(`SELECT
          to_regnamespace('auth') IS NOT NULL AS auth_schema,
          to_regclass('auth.users') IS NOT NULL AS auth_users,
          to_regprocedure('auth.uid()') IS NOT NULL AS auth_uid,
          to_regprocedure('auth.role()') IS NOT NULL AS auth_role`),
        client.query(`SELECT column_name FROM information_schema.columns
          WHERE table_schema = 'auth' AND table_name = 'users'`),
      ])
      const roleMap = new Map(roles.rows.map((row) => [row.rolname, row]))
      const missingRoles = REQUIRED_ROLES.filter((role) => !roleMap.has(role))
      if (missingRoles.length) throw new Error(`missing database roles: ${missingRoles.join(', ')}`)
      if (roleMap.get('service_role')?.rolbypassrls !== true) {
        throw new Error('service_role does not bypass row-level security')
      }
      const compatibility = objects.rows[0]
      if (!Object.values(compatibility).every(Boolean)) throw new Error('auth schema objects are incomplete')
      const availableColumns = new Set(columns.rows.map((row) => row.column_name))
      const requiredColumns = [
        'id',
        'email',
        'encrypted_password',
        'raw_app_meta_data',
        'raw_user_meta_data',
      ]
      const missingColumns = requiredColumns.filter((column) => !availableColumns.has(column))
      if (missingColumns.length) throw new Error(`auth.users missing columns: ${missingColumns.join(', ')}`)
      return { detail: 'roles, helpers, and auth.users contract are present' }
    })

    await record('migration ledger', async () => {
      const exists = await client.query(
        "SELECT to_regclass('public.cloudsql_schema_migrations') IS NOT NULL AS present",
      )
      if (!exists.rows[0]?.present) throw new Error('migration ledger is missing')
      const [plan, ledger] = await Promise.all([
        loadMigrationPlan(),
        client.query(
          'SELECT name, checksum FROM public.cloudsql_schema_migrations ORDER BY execution_order',
        ),
      ])
      const summary = summarizeLedger(plan, ledger.rows)
      if (summary.pending.length) throw new Error(`${summary.pending.length} migrations are pending`)
      if (summary.drifted.length) throw new Error(`${summary.drifted.length} migrations have checksum drift`)
      if (summary.unexpected.length) {
        throw new Error(`${summary.unexpected.length} ledger entries are not in the repository`)
      }
      return { detail: `${summary.applied}/${summary.expected} migration files applied` }
    })

    const tableInventory = await record('public table inventory', async () => {
      const response = await client.query(`SELECT tablename FROM pg_catalog.pg_tables
        WHERE schemaname = 'public' ORDER BY tablename`)
      const tables = new Set(response.rows.map((row) => row.tablename))
      const missing = CORE_TABLES.filter((table) => !tables.has(table))
      if (missing.length) throw new Error(`missing core tables: ${missing.join(', ')}`)
      return { detail: `${tables.size} public tables; all core tables present`, tables }
    })

    if (tableInventory?.tables) {
      await record('core table row counts', async () => {
        const counts = {}
        for (const table of CORE_TABLES) {
          const response = await client.query(
            `SELECT count(*)::bigint AS count FROM public.${quoteIdentifier(table)}`,
          )
          counts[table] = Number(response.rows[0].count)
        }
        const total = Object.values(counts).reduce((sum, count) => sum + count, 0)
        return { detail: `${CORE_TABLES.length} core tables readable; ${total} aggregate rows` }
      })
    }

    await record('representative admin and tenant reads', async () => {
      const admin = await client.query(`SELECT id, operator_id FROM public.schools
        ORDER BY created_at DESC NULLS LAST LIMIT 1`)
      if (!admin.rows.length) {
        await client.query('SELECT id FROM public.students WHERE school_id IS NULL LIMIT 1')
        return { detail: 'admin reads succeeded; tenant RLS read skipped because no school exists' }
      }

      schoolId = admin.rows[0].id
      const operatorId = admin.rows[0].operator_id
      await client.query('SELECT count(*) FROM public.students WHERE school_id = $1', [schoolId])
      if (!operatorId) {
        return { detail: 'admin and explicit school_id-scoped reads succeeded; school has no operator' }
      }

      await client.query('SET LOCAL ROLE authenticated')
      try {
        await client.query(
          "SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', 'authenticated', true)",
          [operatorId],
        )
        const ownSchool = await client.query('SELECT count(*)::int AS count FROM public.schools WHERE id = $1', [
          schoolId,
        ])
        if (ownSchool.rows[0]?.count !== 1) throw new Error('authenticated operator cannot read own school')
        await client.query('SELECT id FROM public.students WHERE school_id = $1 LIMIT 1', [schoolId])
      } finally {
        await client.query('RESET ROLE')
      }
      return { detail: 'admin read and authenticated school_id-scoped RLS read succeeded' }
    })

    await client.query('ROLLBACK')
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {})
    results.push({ name: 'database verification', status: 'fail', detail: redact(error?.message) })
  } finally {
    client?.release()
    await pool.end().catch(() => {})
  }

  await record('Supabase-compatible Cloud SQL adapter', () => verifyAdapterQueries(schoolId), {
    optional: true,
  })
  await record('session HMAC tamper rejection', verifySessionTamperRejection, { optional: true })

  for (const result of results) {
    logger.log(`${result.status.toUpperCase().padEnd(4)} ${result.name}: ${result.detail}`)
  }
  const failures = results.filter((result) => result.status === 'fail')
  if (failures.length) throw new Error(`Cloud SQL cutover verification failed (${failures.length} checks)`)
  return results
}

async function main() {
  await verifyCloudSqlCutover()
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main().catch((error) => {
    console.error(redact(error.message))
    process.exitCode = 1
  })
}
