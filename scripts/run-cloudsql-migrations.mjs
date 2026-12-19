#!/usr/bin/env node

import { createHash } from 'node:crypto'
import { access, readFile, readdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = path.resolve(SCRIPT_DIR, '..')
export const SCHEMA_PATH = path.join(REPO_ROOT, 'apps/web/src/lib/supabase/schema.sql')
export const MIGRATIONS_DIR = path.join(REPO_ROOT, 'supabase/migrations')
export const SCHEMA_MIGRATION = '00000000_schema.sql'

const LOCK_KEY = 'doodlepad-cloudsql-migrations-v1'

// Filename order is the default. These edges fix dependencies that filenames alone cannot
// express (especially the migrations sharing the 20261008 prefix) and document later RPC/table
// dependencies so future changes fail closed if a prerequisite disappears.
export const MIGRATION_DEPENDENCIES = Object.freeze({
  '20261008_create_classes.sql': ['20261008_create_curriculum.sql'],
  '20261008_learning_workflow.sql': [
    '20261008_create_curriculum.sql',
    '20261008_create_classes.sql',
  ],
  '20261008_curriculum_catalog.sql': [
    '20261008_create_curriculum.sql',
    '20261008_learning_workflow.sql',
  ],
  '20261008_learning_identity_permissions.sql': ['20261008_learning_workflow.sql'],
  '20261104_families.sql': ['20261103_invitations_and_student_accounts.sql'],
  '20261112_student_work_username_login.sql': ['20261008_learning_workflow.sql'],
  '20261115_enrolment.sql': ['20261104_families.sql'],
  '20261125_decouple_sessions_curriculum.sql': ['20261008_learning_workflow.sql'],
  '20261128_class_materials.sql': [
    '20261008_create_classes.sql',
    '20261008_learning_workflow.sql',
  ],
  '20261201_sage_family_credit.sql': [
    '20261104_families.sql',
    '20261109_recurring_invoices.sql',
    '20261130_sage_offline_payments.sql',
  ],
  '20261203_gradebook_skills.sql': [
    '20261008_create_classes.sql',
    '20261008_learning_workflow.sql',
  ],
  '20261203_school_operators.sql': ['20261103_invitations_and_student_accounts.sql'],
  '20261204_learning_sessions_nullable_activity.sql': ['20261008_learning_workflow.sql'],
  '20261206_create_montessori_curriculum.sql': ['20261203_school_operators.sql'],
  '20261206_weekly_themes.sql': [
    '20261008_create_classes.sql',
    '20261008_learning_workflow.sql',
    '20261203_school_operators.sql',
  ],
  '20261207_newsletters.sql': [
    '20261008_create_classes.sql',
    '20261203_school_operators.sql',
  ],
  '20261208_fix_classes_service_role_trigger.sql': ['20261203_school_operators.sql'],
  '20261208_version_conflict_pt409_legacy.sql': ['20261008_learning_workflow.sql'],
  '20261209_newsletter_section_photos.sql': ['20261207_newsletters.sql'],
  '20261211_assignments_and_activities.sql': [
    '20261008_create_classes.sql',
    '20261008_learning_workflow.sql',
  ],
  '20261212_payroll_hr_profiles.sql': ['20261120_payroll_adp.sql'],
  '20261215_newsletter_schedule_send.sql': ['20261207_newsletters.sql'],
  '20261216_form_sends.sql': ['20261104_families.sql'],
  '20261216_weekly_theme_simple.sql': ['20261206_weekly_themes.sql'],
  '20261217_whiteboard_shared_board.sql': ['20261210_whiteboard_boards.sql'],
  '20261220_multi_program_support.sql': [
    '20261008_create_classes.sql',
    '20261203_school_operators.sql',
  ],
  '20261221_program_application_caregiver_waiver.sql': ['20261220_multi_program_support.sql'],
  '20261222_program_form_builder_deposit.sql': [
    '20261220_multi_program_support.sql',
    '20261221_program_application_caregiver_waiver.sql',
  ],
})

export const COMPATIBILITY_BOOTSTRAP_SQL = String.raw`
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
  ELSE
    ALTER ROLE service_role NOLOGIN BYPASSRLS;
  END IF;
END
$roles$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

CREATE SCHEMA IF NOT EXISTS auth;
REVOKE ALL ON SCHEMA auth FROM PUBLIC;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text,
  encrypted_password text,
  email_confirmed_at timestamptz,
  confirmation_token text,
  confirmation_sent_at timestamptz,
  recovery_token text,
  recovery_sent_at timestamptz,
  email_change text,
  email_change_token_new text,
  raw_app_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  raw_user_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_sign_in_at timestamptz
);

ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS encrypted_password text;
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS email_confirmed_at timestamptz;
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS confirmation_token text;
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS confirmation_sent_at timestamptz;
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS recovery_token text;
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS recovery_sent_at timestamptz;
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS email_change text;
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS email_change_token_new text;
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS raw_app_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS raw_user_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS last_sign_in_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS auth_users_email_lower_key
  ON auth.users (lower(email)) WHERE email IS NOT NULL;

REVOKE ALL ON TABLE auth.users FROM anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $function$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$function$;

CREATE OR REPLACE FUNCTION auth.role()
RETURNS text
LANGUAGE sql
STABLE
AS $function$
  SELECT nullif(current_setting('request.jwt.claim.role', true), '')::text
$function$;

REVOKE ALL ON FUNCTION auth.uid(), auth.role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth.uid(), auth.role() TO anon, authenticated, service_role;

CREATE SCHEMA IF NOT EXISTS storage;
REVOKE ALL ON SCHEMA storage FROM PUBLIC;
GRANT USAGE ON SCHEMA storage TO service_role;

CREATE TABLE IF NOT EXISTS storage.buckets (
  id text PRIMARY KEY,
  name text NOT NULL UNIQUE,
  public boolean NOT NULL DEFAULT false,
  file_size_limit bigint,
  allowed_mime_types text[],
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS storage.objects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_id text NOT NULL REFERENCES storage.buckets(id) ON DELETE CASCADE,
  name text NOT NULL,
  content bytea NOT NULL,
  content_type text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (bucket_id, name)
);

ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE storage.buckets, storage.objects FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE storage.buckets TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE storage.objects TO service_role;

CREATE TABLE IF NOT EXISTS public.cloudsql_schema_migrations (
  name text PRIMARY KEY,
  checksum text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now(),
  execution_order integer NOT NULL UNIQUE
);
`

export function checksum(text) {
  return createHash('sha256').update(text).digest('hex')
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
    throw new Error(`Refusing migrations: expected database campus, received ${name || '(empty)'}`)
  }
  return name
}

export function prepareSql(sql) {
  const withoutTransactionWrappers = sql
    .replace(/^\s*BEGIN\s*;\s*(?:--.*)?$/gim, '')
    .replace(/^\s*COMMIT\s*;\s*(?:--.*)?$/gim, '')

  // The baseline schema and July migrations overlap. PostgreSQL has no CREATE POLICY IF NOT
  // EXISTS, so make policy replacement deterministic while retaining the latest definition.
  return withoutTransactionWrappers.replace(
    /CREATE\s+POLICY\s+("[^"]+"|[a-z_][a-z0-9_]*)\s+ON\s+((?:public\.)?[a-z_][a-z0-9_]*)/gi,
    (_match, policy, table) =>
      `DROP POLICY IF EXISTS ${policy} ON ${table};\nCREATE POLICY ${policy} ON ${table}`,
  )
}

export function topologicalSort(names, dependencies = MIGRATION_DEPENDENCIES) {
  const available = new Set(names)
  const incoming = new Map(names.map((name) => [name, new Set()]))
  const outgoing = new Map(names.map((name) => [name, new Set()]))

  for (const [name, required] of Object.entries(dependencies)) {
    if (!available.has(name)) continue
    for (const dependency of required) {
      if (!available.has(dependency)) {
        throw new Error(`Migration ${name} depends on missing migration ${dependency}`)
      }
      incoming.get(name).add(dependency)
      outgoing.get(dependency).add(name)
    }
  }

  const ready = names.filter((name) => incoming.get(name).size === 0).sort()
  const ordered = []
  while (ready.length > 0) {
    const name = ready.shift()
    ordered.push(name)
    for (const dependent of [...outgoing.get(name)].sort()) {
      const edges = incoming.get(dependent)
      edges.delete(name)
      if (edges.size === 0) {
        ready.push(dependent)
        ready.sort()
      }
    }
  }

  if (ordered.length !== names.length) {
    const blocked = names.filter((name) => !ordered.includes(name))
    throw new Error(`Migration dependency cycle detected: ${blocked.join(', ')}`)
  }
  return ordered
}

export async function loadMigrationPlan() {
  const entries = (await readdir(MIGRATIONS_DIR, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
  const orderedNames = topologicalSort(entries)
  const plan = [
    {
      name: SCHEMA_MIGRATION,
      path: SCHEMA_PATH,
      dependencies: [],
    },
    ...orderedNames.map((name) => ({
      name,
      path: path.join(MIGRATIONS_DIR, name),
      dependencies: MIGRATION_DEPENDENCIES[name] ?? [],
    })),
  ]

  return Promise.all(
    plan.map(async (migration) => {
      const source = await readFile(migration.path, 'utf8')
      const sql = prepareSql(source)
      return { ...migration, sql, checksum: checksum(sql) }
    }),
  )
}

async function loadPg() {
  const webRequire = createRequire(path.join(REPO_ROOT, 'apps/web/package.json'))
  try {
    return webRequire('pg')
  } catch (error) {
    throw new Error('The pg package is unavailable. Run pnpm install before migrations.', {
      cause: error,
    })
  }
}

function safePgError(error) {
  const details = [error?.message, error?.code && `code=${error.code}`].filter(Boolean).join(' ')
  return details || 'Unknown PostgreSQL error'
}

export async function runMigrations({
  databaseUrl,
  dryRun = false,
  logger = console,
  pool: providedPool,
  plan: providedPlan,
} = {}) {
  const plan = providedPlan ?? (await loadMigrationPlan())
  if (dryRun) {
    logger.log(`Migration plan: ${plan.length} files`)
    for (const [index, migration] of plan.entries()) {
      const suffix = migration.dependencies.length
        ? ` (after ${migration.dependencies.join(', ')})`
        : ''
      logger.log(`${String(index + 1).padStart(2, '0')}. ${migration.name}${suffix}`)
    }
    return { planned: plan.length, applied: 0, skipped: 0 }
  }

  if (!databaseUrl) throw new Error('DATABASE_URL is required')
  assertCampusDatabase(databaseUrl)
  let pool = providedPool
  if (!pool) {
    const { Pool } = await loadPg()
    const sslMode = process.env.DATABASE_SSL?.trim().toLowerCase()
    const isLocal = databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1')
    const ssl = (sslMode === 'true' || sslMode === 'require' || (!process.env.DATABASE_SSL && !isLocal))
      ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'true' }
      : undefined
    pool = new Pool({
      connectionString: databaseUrl,
      ssl,
      max: 1,
      connectionTimeoutMillis: Number(process.env.PGCONNECT_TIMEOUT_MS || 10_000),
      idleTimeoutMillis: 5_000,
      application_name: 'doodlepad-cloudsql-migrations',
    })
  }
  let client
  let locked = false
  let applied = 0
  let skipped = 0

  try {
    client = await pool.connect()
    const target = await client.query('SELECT current_database() AS database_name')
    if (target.rows[0]?.database_name !== 'campus') {
      throw new Error('Connected server did not report the campus database; no migrations ran')
    }
    const lock = await client.query('SELECT pg_try_advisory_lock(hashtext($1)) AS acquired', [
      LOCK_KEY,
    ])
    locked = lock.rows[0]?.acquired === true
    if (!locked) throw new Error('Another Cloud SQL migration runner is active')
    await client.query('BEGIN')
    try {
      await client.query(COMPATIBILITY_BOOTSTRAP_SQL)
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK')
      throw new Error(`Compatibility bootstrap failed: ${safePgError(error)}`, { cause: error })
    }

    const prior = await client.query(
      'SELECT name, checksum, execution_order FROM public.cloudsql_schema_migrations ORDER BY execution_order',
    )
    const completed = new Map(prior.rows.map((row) => [row.name, row]))
    let executionOrder = prior.rows.reduce(
      (maximum, row) => Math.max(maximum, Number(row.execution_order)),
      0,
    )

    for (const migration of plan) {
      const existing = completed.get(migration.name)
      if (existing) {
        if (existing.checksum !== migration.checksum) {
          throw new Error(
            `Migration checksum drift for ${migration.name}; create a new migration instead of editing an applied file`,
          )
        }
        skipped += 1
        logger.log(`skip  ${migration.name}`)
        continue
      }

      for (const dependency of migration.dependencies) {
        if (!completed.has(dependency)) {
          throw new Error(`Cannot apply ${migration.name}; dependency ${dependency} is not applied`)
        }
      }

      await client.query('BEGIN')
      try {
        const configuredTimeout = Number(process.env.MIGRATION_STATEMENT_TIMEOUT_MS || 120_000)
        const statementTimeout = Number.isFinite(configuredTimeout)
          ? Math.max(1, Math.trunc(configuredTimeout))
          : 120_000
        await client.query(`SET LOCAL statement_timeout = ${statementTimeout}`)
        await client.query(migration.sql)
        executionOrder += 1
        await client.query(
          `INSERT INTO public.cloudsql_schema_migrations(name, checksum, execution_order)
           VALUES ($1, $2, $3)`,
          [migration.name, migration.checksum, executionOrder],
        )
        await client.query('COMMIT')
      } catch (error) {
        await client.query('ROLLBACK')
        throw new Error(`Migration ${migration.name} failed: ${safePgError(error)}`, { cause: error })
      }
      completed.set(migration.name, {
        name: migration.name,
        checksum: migration.checksum,
        execution_order: executionOrder,
      })
      applied += 1
      logger.log(`apply ${migration.name}`)
    }

    return { planned: plan.length, applied, skipped }
  } finally {
    if (client && locked) {
      await client.query('SELECT pg_advisory_unlock(hashtext($1))', [LOCK_KEY]).catch(() => {})
    }
    client?.release()
    await pool.end().catch(() => {})
  }
}

async function main() {
  const args = new Set(process.argv.slice(2))
  const known = new Set(['--dry-run'])
  const unknown = [...args].filter((arg) => !known.has(arg))
  if (unknown.length) throw new Error(`Unknown argument(s): ${unknown.join(', ')}`)
  await access(SCHEMA_PATH)
  await access(MIGRATIONS_DIR)

  if (!process.env.DATABASE_URL) {
    for (const file of ['apps/web/.env.local', '.env.local']) {
      try {
        const raw = await readFile(path.join(REPO_ROOT, file), 'utf8')
        for (const line of raw.split(/\r?\n/)) {
          const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(?:["']?)(.*?)(?:["']?)\s*$/)
          if (match && !process.env[match[1]]) {
            process.env[match[1]] = match[2]
          }
        }
      } catch {}
    }
  }

  const result = await runMigrations({
    databaseUrl: process.env.DATABASE_URL,
    dryRun: args.has('--dry-run'),
  })
  console.log(
    `Migrations complete: ${result.applied} applied, ${result.skipped} skipped, ${result.planned} planned`,
  )
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
