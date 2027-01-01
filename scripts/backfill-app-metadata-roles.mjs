#!/usr/bin/env node
/**
 * Backfill app_metadata.role for accounts that only carry a role in user_metadata (or none).
 *
 * Why: role resolution (apps/web/src/lib/auth/roles.ts) now trusts only server-controlled
 * app_metadata for privileged roles. user_metadata is editable by the signed-in user, so a value
 * of 'operator' / 'admin' / 'super_admin' there is ignored. Accounts provisioned before this
 * change (notably operators created by the admin "create school" flow, which wrote the role only
 * to user_metadata) would otherwise resolve to the least-privileged 'parent' role.
 *
 * What it does:
 *   - Reads every auth user plus the school membership tables (schools.operator_id,
 *     school_operators, staff_members, families, student_accounts).
 *   - For each user WITHOUT an app_metadata.role, derives the role from verified DB membership:
 *       operator      schools.operator_id = user, or an active school_operators row for the user
 *       teacher_guide an active staff_members row with role teacher_guide
 *       parent        an active families row
 *       student       a student_accounts row (hidden kiosk identity; still refused at sign-in)
 *     The highest of these wins (operator > teacher_guide > parent). Rows are matched by user_id;
 *     email matches count only when the account's email is confirmed.
 *   - With no membership, a legacy NON-privileged user_metadata role (parent, teacher_guide,
 *     teacher) is copied. A privileged user_metadata role with no membership behind it is NOT
 *     copied; it is listed for manual review.
 *   - Never assigns admin or super_admin. Never changes an existing app_metadata.role.
 *   - Only sets app_metadata.role; every other app_metadata / user_metadata key is kept.
 *
 * Usage (from the repo root; dry-run by default, nothing is written):
 *   node --env-file=apps/web/.env.local scripts/backfill-app-metadata-roles.mjs
 *   node --env-file=apps/web/.env.local scripts/backfill-app-metadata-roles.mjs --apply
 *
 * Options:
 *   --apply                 Write the planned changes. Without it the script only reports.
 *   --target=auto|cloudsql|supabase
 *                           Where auth users live. auto (default) mirrors lib/supabase/admin.ts:
 *                           Supabase Auth when NEXT_PUBLIC_SUPABASE_URL and
 *                           SUPABASE_SERVICE_ROLE_KEY are set, otherwise Cloud SQL auth.users.
 *   --verbose               Print every planned change, not only the summary.
 *
 * Environment:
 *   DATABASE_URL            Cloud SQL connection (membership tables; auth.users for cloudsql).
 *   DATABASE_SSL            Optional, as in apps/web/src/lib/db.ts.
 *   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   For --target=supabase.
 *
 * Run it (dry-run, then --apply) BEFORE deploying the role-resolution change, so no operator
 * loses access. The previous code already prefers app_metadata.role, so backfilling first is safe.
 */

import { pathToFileURL } from 'node:url'

export const PRIVILEGED_ROLES = new Set(['super_admin', 'admin', 'operator', 'school_admin'])
const LEGACY_SAFE_USER_ROLES = { parent: 'parent', teacher_guide: 'teacher_guide', teacher: 'teacher_guide' }
const KIOSK_ROLE = 'student'
const KIOSK_DOMAIN = '@students.doodlepad.invalid'
const ROLE_RANK = { operator: 3, teacher_guide: 2, parent: 1, [KIOSK_ROLE]: 0 }

const lower = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '')
const str = (value) => (typeof value === 'string' && value.trim() ? value.trim() : '')
const isActive = (row) => !row.status || row.status === 'active'

/**
 * Pure planner: decides the app_metadata.role for every user missing one.
 * @returns {{ changes: Array<{userId:string,email:string,role:string,source:string}>,
 *             review: Array<{userId:string,email:string,claimedRole:string,reason:string}>,
 *             summary: Record<string, number> }}
 */
export function planRoleBackfill({
  users = [],
  schools = [],
  operators = [],
  staff = [],
  families = [],
  studentAccounts = [],
}) {
  const changes = []
  const review = []
  const summary = {
    users: users.length,
    already_set: 0,
    to_update: 0,
    operator: 0,
    teacher_guide: 0,
    parent: 0,
    student: 0,
    from_membership: 0,
    from_legacy_user_metadata: 0,
    unverified_privileged_claim: 0,
    no_role_found: 0,
  }

  const ownerIds = new Set(schools.map((s) => s.operator_id).filter(Boolean))
  const kioskIds = new Set(studentAccounts.map((a) => a.user_id).filter(Boolean))

  for (const user of users) {
    const appRole = str(user.app_metadata?.role)
    if (appRole) {
      summary.already_set += 1
      continue
    }

    const email = user.email_confirmed_at || user.confirmed_at ? lower(user.email) : ''
    const matches = (row) => (row.user_id && row.user_id === user.id) || (email && lower(row.email) === email)

    const candidates = []
    if (ownerIds.has(user.id) || operators.some((o) => isActive(o) && matches(o))) candidates.push('operator')
    if (staff.some((s) => isActive(s) && (s.role ?? 'teacher_guide') === 'teacher_guide' && matches(s))) {
      candidates.push('teacher_guide')
    }
    if (families.some((f) => isActive(f) && matches(f))) candidates.push('parent')
    if (kioskIds.has(user.id) || lower(user.email).endsWith(KIOSK_DOMAIN)) candidates.push(KIOSK_ROLE)

    let role = ''
    let source = ''
    if (candidates.length) {
      role = candidates.sort((a, b) => ROLE_RANK[b] - ROLE_RANK[a])[0]
      source = 'membership'
    } else {
      const claimed = str(user.user_metadata?.role)
      if (LEGACY_SAFE_USER_ROLES[claimed]) {
        role = LEGACY_SAFE_USER_ROLES[claimed]
        source = 'legacy_user_metadata'
      } else if (claimed === KIOSK_ROLE) {
        role = KIOSK_ROLE
        source = 'legacy_user_metadata'
      } else if (PRIVILEGED_ROLES.has(claimed)) {
        summary.unverified_privileged_claim += 1
        review.push({
          userId: user.id,
          email: user.email ?? '',
          claimedRole: claimed,
          reason: 'user_metadata claims a privileged role with no school membership behind it',
        })
        continue
      } else {
        summary.no_role_found += 1
        continue
      }
    }

    // Defence in depth: this script must never create a platform admin.
    if (role === 'admin' || role === 'super_admin') throw new Error(`Refusing to assign ${role}`)

    changes.push({ userId: user.id, email: user.email ?? '', role, source })
    summary.to_update += 1
    summary[role] += 1
    summary[source === 'membership' ? 'from_membership' : 'from_legacy_user_metadata'] += 1
  }

  return { changes, review, summary }
}

export function parseArgs(argv) {
  const options = { apply: false, target: 'auto', verbose: false }
  for (const arg of argv) {
    if (arg === '--apply') options.apply = true
    else if (arg === '--verbose') options.verbose = true
    else if (arg.startsWith('--target=')) options.target = arg.slice('--target='.length)
    else throw new Error(`Unknown argument: ${arg}`)
  }
  if (!['auto', 'cloudsql', 'supabase'].includes(options.target)) {
    throw new Error(`--target must be auto, cloudsql or supabase (got ${options.target})`)
  }
  return options
}

export function resolveTarget(target, env = process.env) {
  if (target !== 'auto') return target
  return env.NEXT_PUBLIC_SUPABASE_URL?.trim() && env.SUPABASE_SERVICE_ROLE_KEY?.trim() ? 'supabase' : 'cloudsql'
}

async function connectCloudSql() {
  const { default: pg } = await import('pg')
  const connectionString = process.env.DATABASE_URL?.trim()
  if (!connectionString) throw new Error('DATABASE_URL is required.')
  const sslMode = process.env.DATABASE_SSL?.trim().toLowerCase()
  const isLocal = connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
  const ssl =
    sslMode === 'true' || sslMode === 'require' || (!process.env.DATABASE_SSL && !isLocal)
      ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'true' }
      : undefined
  const pool = new pg.Pool({ connectionString, ssl, max: 2, application_name: 'doodlepad-role-backfill' })
  return pool
}

async function loadMemberships(pool) {
  const q = async (sql) => (await pool.query(sql)).rows
  const [schools, operators, staff, families, studentAccounts] = await Promise.all([
    q('SELECT id, operator_id FROM schools'),
    q('SELECT school_id, user_id, email, status FROM school_operators'),
    q('SELECT school_id, user_id, email, role, status FROM staff_members'),
    q('SELECT school_id, user_id, email, status FROM families'),
    q('SELECT school_id, user_id FROM student_accounts'),
  ])
  return { schools, operators, staff, families, studentAccounts }
}

async function supabaseAdmin() {
  const { createClient } = await import('@supabase/supabase-js')
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL.trim(), process.env.SUPABASE_SERVICE_ROLE_KEY.trim(), {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

async function loadUsers(target, pool) {
  if (target === 'cloudsql') {
    const { rows } = await pool.query(
      `SELECT id, email, email_confirmed_at, raw_app_meta_data AS app_metadata,
              raw_user_meta_data AS user_metadata
         FROM auth.users`,
    )
    return rows
  }
  const supabase = await supabaseAdmin()
  const users = []
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw error
    users.push(...data.users)
    if (data.users.length < 1000) break
  }
  return users
}

async function applyChange(target, pool, change, supabase) {
  if (target === 'cloudsql') {
    // Conditional write: never overwrite a role set since the plan was made.
    const result = await pool.query(
      `UPDATE auth.users
          SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', $2::text),
              updated_at = now()
        WHERE id = $1
          AND COALESCE(raw_app_meta_data ->> 'role', '') = ''`,
      [change.userId, change.role],
    )
    return result.rowCount > 0
  }
  const { data, error } = await supabase.auth.admin.getUserById(change.userId)
  if (error) throw error
  if (str(data.user?.app_metadata?.role)) return false
  const { error: updateError } = await supabase.auth.admin.updateUserById(change.userId, {
    app_metadata: { ...(data.user?.app_metadata ?? {}), role: change.role },
  })
  if (updateError) throw updateError
  return true
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const target = resolveTarget(options.target)
  console.log(`[role-backfill] mode=${options.apply ? 'APPLY' : 'dry-run'} target=${target}`)

  const pool = await connectCloudSql()
  try {
    const memberships = await loadMemberships(pool)
    const users = await loadUsers(target, pool)
    const { changes, review, summary } = planRoleBackfill({ users, ...memberships })

    console.log('[role-backfill] summary', summary)
    if (options.verbose) for (const change of changes) console.log('  would set', change)
    for (const item of review) console.log('  REVIEW (not changed)', item)

    if (!options.apply) {
      console.log('[role-backfill] dry-run only. Re-run with --apply to write these changes.')
      return
    }

    const supabase = target === 'supabase' ? await supabaseAdmin() : null
    let written = 0
    let skipped = 0
    for (const change of changes) {
      if (await applyChange(target, pool, change, supabase)) written += 1
      else skipped += 1
    }
    console.log(`[role-backfill] wrote ${written}, skipped ${skipped} (role set concurrently)`)
  } finally {
    await pool.end()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error('[role-backfill] failed:', error)
    process.exitCode = 1
  })
}
