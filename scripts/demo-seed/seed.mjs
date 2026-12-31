#!/usr/bin/env node
// Demo Montessori school seed and cleanup (fictional Maple Grove Montessori, Toddler and Primary).
//
//   node scripts/demo-seed/seed.mjs                                  dry run (default): prints the plan, no network
//   node scripts/demo-seed/seed.mjs --status                         read-only: does the demo exist, with counts
//   node scripts/demo-seed/seed.mjs --apply --yes-seed-production    create the demo school
//   node scripts/demo-seed/seed.mjs --remove --yes-seed-production  delete ONLY the demo school and demo accounts
//   node scripts/demo-seed/seed.mjs --reset --yes-seed-production    remove, then apply again
//   Extra flags: --reset-passwords  --expect-host=<host>
//
// Safety design (see README.md): a separate, clearly named school owned by its own demo operator;
// reserved `.test` emails; every row is tagged with the demo school id; nothing here calls any email
// sending code; the script never reads another school's rows or any real user's data.
import { readFileSync } from 'node:fs'
import { randomInt } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  ACCOUNTS, ACCOUNT_KEYS, DEMO, DEMO_MARKER, MONTESSORI_MODULES, buildCoreRows, buildDemoPlan,
} from './plan.mjs'

export { buildDemoPlan }

const MODES = ['dry-run', 'status', 'apply', 'remove', 'reset']

/** Tables (all carry school_id) in the order rows must be deleted. */
export const DELETE_ORDER = [
  'attendance', 'daily_feed_entries', 'form_responses', 'forms', 'invoices', 'school_class_history', 'school_classes',
  'students', 'families', 'school_grades', 'staff_members',
]
/** Tables the app (or the Copilot while the demo is used) may add rows to. Missing tables are ignored. */
export const EXTRA_TABLES = [
  'montessori_lesson_records', 'montessori_child_plans', 'invoice_checkouts', 'invitations', 'announcements', 'tuition_plans',
]

const OPTIONAL_COLUMNS = {
  schools: ['philosophy', 'currency', 'monthly_fee', 'invoice_generation_day', 'contact_email', 'setup_class_count'],
  families: ['payment_split_notes'],
  students: ['parent_email', 'grade_id', 'admission_status', 'admitted_at'],
  invoices: ['kind', 'list_amount', 'discount_amount', 'billing_period', 'emailed_at', 'due_reminder_at', 'overdue_reminder_at', 'last_reminder_at'],
  attendance: ['check_in_at', 'check_in_by', 'check_out_at', 'check_out_by'],
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

export function parseArgs(argv) {
  const flags = new Set()
  const values = {}
  const modes = []
  for (const arg of argv) {
    if (!arg.startsWith('--')) return { error: `Unexpected argument: ${arg}` }
    const [name, value] = arg.slice(2).split('=')
    if (MODES.includes(name)) modes.push(name)
    else if (['yes-seed-production', 'reset-passwords', 'help'].includes(name)) flags.add(name)
    else if (name === 'expect-host' && value) values.expectHost = value
    else return { error: `Unknown option: ${arg}` }
  }
  if (new Set(modes).size > 1) return { error: `Choose one mode, not ${modes.map((m) => `--${m}`).join(' and ')}.` }
  return { mode: modes[0] ?? 'dry-run', flags, ...values }
}

export function loadEnvFile(path) {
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

const generatePassword = () => {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%*?-_']
  const all = sets.join('')
  const chars = sets.map((s) => s[randomInt(s.length)])
  while (chars.length < 22) chars.push(all[randomInt(all.length)])
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

const chunk = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size))
const describe = (e) => [e?.code, e?.message].filter(Boolean).join(' ') || 'unknown error'
const isMissingTable = (e) => ['42P01', 'PGRST205'].includes(e?.code)
const isColumnError = (e) => ['42703', 'PGRST204'].includes(e?.code) || /column/i.test(e?.message ?? '')

// ---------------------------------------------------------------------------
// Inspection (read-only)
// ---------------------------------------------------------------------------

async function loadDemoUsers(admin) {
  const wanted = new Map(ACCOUNT_KEYS.map((k) => [ACCOUNTS[k].email, k]))
  const users = Object.fromEntries(ACCOUNT_KEYS.map((k) => [k, null]))
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw new Error(`Could not list auth users: ${describe(error)}`)
    for (const u of data?.users ?? []) {
      const key = wanted.get(String(u.email ?? '').toLowerCase())
      if (key) users[key] = u
    }
    if ((data?.users ?? []).length < 200) break
  }
  return users
}

async function countRows(admin, table, schoolId) {
  const { count, error } = await admin.from(table).select('*', { count: 'exact', head: true }).eq('school_id', schoolId)
  if (error) return isMissingTable(error) ? null : Promise.reject(new Error(`${table}: ${describe(error)}`))
  return count ?? 0
}

export async function inspect(admin) {
  const users = await loadDemoUsers(admin)
  const operator = users.operator
  let school = null
  if (operator) {
    const { data, error } = await admin.from('schools').select('id,name,operator_id,module_visibility').eq('operator_id', operator.id)
    if (error) throw new Error(`schools: ${describe(error)}`)
    school = (data ?? [])[0] ?? null
    if ((data ?? []).length > 1) throw new Error('The demo operator owns more than one school. Refusing to continue.')
  }
  const { data: sameName, error: nameError } = await admin.from('schools').select('id,operator_id').eq('name', DEMO.schoolName)
  if (nameError) throw new Error(`schools: ${describe(nameError)}`)
  const foreign = (sameName ?? []).filter((s) => !operator || s.operator_id !== operator.id)
  const counts = {}
  if (school) for (const t of DELETE_ORDER) counts[t] = await countRows(admin, t, school.id)
  const complete = Boolean(school?.name === DEMO.schoolName && school?.module_visibility?.onboarding_completed_at)
  return { users, operator, school, foreign, counts, complete }
}

function printState(log, state) {
  log(`Demo accounts: ${ACCOUNT_KEYS.map((k) => `${ACCOUNTS[k].email}=${state.users[k] ? 'exists' : 'missing'}`).join(', ')}`)
  if (!state.school) log('Demo school: not found.')
  else {
    log(`Demo school: "${state.school.name}" (${state.complete ? 'complete' : 'INCOMPLETE: an earlier apply did not finish; use --reset'}).`)
    for (const [t, n] of Object.entries(state.counts)) log(`  ${t}: ${n ?? 'table missing'}`)
  }
  if (state.foreign.length) log(`WARNING: ${state.foreign.length} other school(s) already use the exact demo name and are owned by someone else. They are never touched.`)
}

// ---------------------------------------------------------------------------
// Dry run
// ---------------------------------------------------------------------------

function printPlan(log, plan, target) {
  const c = plan.counts
  log('')
  log('DRY RUN: nothing is written and no network call is made.')
  log(`Target Supabase project: ${target.host}${target.ref ? ` (ref ${target.ref})` : ''}`)
  log(`Demo school: "${DEMO.schoolName}" (${DEMO.timeZone}, ${DEMO.currency}, ${DEMO.monthlyFee}/month per child)`)
  log(`Data is built relative to today (${plan.today}, week of ${plan.monday}).`)
  log('')
  log('Would create:')
  log(`  Auth users (${c.accounts}): ${plan.accounts.map((a) => `${a.email} [${a.role ?? 'operator'}]`).join(', ')}`)
  log(`  Staff members (${c.staff}): ${plan.staff.map((s) => s.name).join(', ')}`)
  log(`  Age ranges (${c.ageRanges}): ${plan.ageRanges.map((g) => g.name).join(', ')} (admission fee ${DEMO.admissionFee} each)`)
  log(`  Environments (${c.environments}): ${plan.environments.map((k) => `${k.name} (${k.studentKeys.length} children)`).join(', ')}`)
  log(`  Families (${c.families}): ${plan.families.map((f) => f.name).join(', ')}`)
  log(`  Students (${c.students}): ${plan.children.map((s) => `${s.first} ${s.last} [${s.gradeName}]${s.pending ? ' [admission pending]' : ''}`).join(', ')}`)
  log(`  Attendance (${c.attendance}) over ${c.schoolDays} school days, ${c.absences} absences or excused days, with check-in and check-out times`)
  log(`  Daily feed entries (${c.feedEntries}), invoices (${c.invoices}), forms (${c.forms}), form responses (${c.formResponses})`)
  log('')
  log('Safety: reserved .test emails only; no email is sent; invoice reminders are off for the demo school.')
  log('Run with --status to inspect, or --apply --yes-seed-production to create it.')
}

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------

async function insertRows(admin, table, rows, log) {
  const list = Array.isArray(rows) ? rows : [rows]
  if (!list.length) return
  let optional = OPTIONAL_COLUMNS[table] ?? []
  for (const part of chunk(list, 200)) {
    let res = await admin.from(table).insert(part)
    if (res.error && optional.length && isColumnError(res.error)) {
      log(`  note: ${table} is missing a newer column (${describe(res.error)}); retrying without ${optional.join(', ')}`)
      const strip = (row) => Object.fromEntries(Object.entries(row).filter(([k]) => !optional.includes(k)))
      res = await admin.from(table).insert(part.map(strip))
      optional = []
    }
    if (res.error) throw new Error(`${table}: ${describe(res.error)}`)
  }
  log(`  ${table}: ${list.length}`)
}

async function ensureUsers(admin, state, flags, log) {
  const passwords = {}
  const ids = {}
  const resetAll = flags.has('reset-passwords') || !state.school
  for (const key of ACCOUNT_KEYS) {
    const acct = ACCOUNTS[key]
    const app_metadata = { [DEMO_MARKER]: true, ...(acct.role ? { role: acct.role } : {}) }
    const existing = state.users[key]
    if (existing) {
      if (!existing.app_metadata?.[DEMO_MARKER]) {
        throw new Error(`${acct.email} already exists but was not created by this script. Refusing to touch it.`)
      }
      ids[key] = existing.id
      if (resetAll) {
        const password = generatePassword()
        const { error } = await admin.auth.admin.updateUserById(existing.id, { password, email_confirm: true, app_metadata })
        if (error) throw new Error(`Could not reset the password for ${acct.email}: ${describe(error)}`)
        passwords[key] = password
        log(`  ${acct.email}: existing demo account, password reset`)
      } else log(`  ${acct.email}: existing demo account, password unchanged`)
      continue
    }
    const password = generatePassword()
    const { data, error } = await admin.auth.admin.createUser({
      email: acct.email, password, email_confirm: true, app_metadata, user_metadata: { full_name: acct.name },
    })
    if (error || !data?.user) throw new Error(`Could not create ${acct.email}: ${describe(error)}`)
    ids[key] = data.user.id
    passwords[key] = password
    log(`  ${acct.email}: created`)
  }
  return { ids, passwords }
}

async function doApply({ admin, makeUserClient, env, plan, flags, now, log }) {
  const state = await inspect(admin)
  if (state.foreign.length) {
    log(`Refusing to continue: a school named "${DEMO.schoolName}" already exists and belongs to someone other than the demo operator.`)
    return 1
  }
  if (state.school && state.school.name !== DEMO.schoolName) {
    log('Refusing to continue: the demo operator owns a school with a different name.')
    return 1
  }
  if (state.school) {
    if (state.complete) {
      log('The demo school already exists. Nothing was created.')
      printState(log, state)
      log('Use --reset --yes-seed-production to rebuild it from scratch.')
      return 0
    }
    log('A partial demo school exists from an earlier run. Run --reset --yes-seed-production to rebuild it.')
    printState(log, state)
    return 1
  }

  log('Creating demo accounts...')
  const { ids: userIds, passwords } = await ensureUsers(admin, state, flags, log)
  const rows = buildCoreRows(plan, userIds)
  const schoolId = plan.schoolId

  log('Creating the school...')
  await insertRows(admin, 'schools', rows.schools, log)
  log('Creating age ranges, staff, families and students...')
  for (const table of ['school_grades', 'staff_members', 'families', 'students']) {
    await insertRows(admin, table, rows[table], log)
  }

  log('Creating environments as the demo operator (the class trigger needs the school owner)...')
  const user = await makeUserClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  const signIn = await user.auth.signInWithPassword({ email: ACCOUNTS.operator.email, password: passwords.operator })
  if (signIn.error) throw new Error(`Could not sign in as the demo operator: ${describe(signIn.error)}`)
  for (const row of rows.school_classes) {
    const { error } = await user.from('school_classes').insert(row).select('id').maybeSingle()
    if (error) throw new Error(`school_classes ${row.name}: ${describe(error)}`)
  }
  log(`  school_classes: ${rows.school_classes.length}`)

  log('Creating attendance, feed, invoices and forms...')
  for (const table of ['attendance', 'daily_feed_entries', 'invoices', 'forms', 'form_responses']) await insertRows(admin, table, rows[table], log)

  const { error: finishError } = await admin
    .from('schools')
    .update({ module_visibility: { ...MONTESSORI_MODULES, onboarding_completed_at: now.toISOString() } })
    .eq('id', schoolId)
    .eq('operator_id', userIds.operator)
  if (finishError) throw new Error(`schools finish: ${describe(finishError)}`)

  log('')
  log(`Done. "${DEMO.schoolName}" is ready.`)
  printCredentials(log, passwords)
  return 0
}

function printCredentials(log, passwords) {
  const shown = ACCOUNT_KEYS.filter((k) => passwords[k])
  if (!shown.length) return
  log('')
  log('================ DEMO ACCOUNT CREDENTIALS (shown once, store them somewhere safe) ================')
  for (const k of shown) log(`${ACCOUNTS[k].label}\n  email:    ${ACCOUNTS[k].email}\n  password: ${passwords[k]}`)
  log('===================================================================================================')
}

// ---------------------------------------------------------------------------
// Remove
// ---------------------------------------------------------------------------

async function deleteWhere(admin, table, column, value, { ignoreErrors = false } = {}) {
  const { error } = await admin.from(table).delete().eq(column, value)
  if (error && !(ignoreErrors || isMissingTable(error))) throw new Error(`${table}: ${describe(error)}`)
}

async function doRemove({ admin, log }) {
  const state = await inspect(admin)
  if (state.foreign.length) {
    log(`Note: ${state.foreign.length} school(s) named "${DEMO.schoolName}" belong to someone else and are left untouched.`)
  }
  const demoUsers = ACCOUNT_KEYS.map((k) => state.users[k]).filter(Boolean)
  if (!state.school && !demoUsers.length) {
    log('Nothing to remove: no demo school or demo accounts found.')
    return 0
  }
  if (state.school) {
    if (!state.operator || state.school.operator_id !== state.operator.id || state.school.name !== DEMO.schoolName) {
      log('Refusing to delete: the school is not owned by the demo operator or does not have the exact demo name.')
      return 1
    }
    log(`Will delete the school "${state.school.name}" and its rows:`)
    for (const [t, n] of Object.entries(state.counts)) log(`  ${t}: ${n ?? 'table missing'}`)
  }
  for (const u of demoUsers) {
    if (!u.app_metadata?.[DEMO_MARKER]) {
      log(`Refusing to delete: ${u.email} was not created by this script.`)
      return 1
    }
  }
  log(`Will delete ${demoUsers.length} demo account(s): ${demoUsers.map((u) => u.email).join(', ')}`)

  if (state.school) {
    const schoolId = state.school.id
    for (const t of DELETE_ORDER) await deleteWhere(admin, t, 'school_id', schoolId)
    for (const t of EXTRA_TABLES) await deleteWhere(admin, t, 'school_id', schoolId, { ignoreErrors: true })
    const { error } = await admin.from('schools').delete().eq('id', schoolId).eq('operator_id', state.operator.id)
    if (error) throw new Error(`schools: ${describe(error)}`)
    log('  school rows deleted')
  }
  for (const u of demoUsers) {
    const { data: owned } = await admin.from('schools').select('id').eq('operator_id', u.id)
    if ((owned ?? []).length) {
      log(`Not deleting ${u.email}: it still owns a school.`)
      continue
    }
    await deleteWhere(admin, 'portal_seen', 'user_id', u.id, { ignoreErrors: true })
    const { error } = await admin.auth.admin.deleteUser(u.id)
    if (error) throw new Error(`Could not delete ${u.email}: ${describe(error)}`)
  }

  const after = await inspect(admin)
  const leftover = Object.entries(after.counts).filter(([, n]) => n)
  const usersLeft = ACCOUNT_KEYS.filter((k) => after.users[k])
  if (after.school || leftover.length || usersLeft.length) {
    log(`Verification FAILED: school=${Boolean(after.school)}, tables with rows=${leftover.map(([t]) => t).join(',') || 'none'}, accounts left=${usersLeft.join(',') || 'none'}`)
    return 1
  }
  log('Verified: the demo school, its rows and the demo accounts are gone.')
  return 0
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

export async function runSeed({ argv = [], env = process.env, now = new Date(), log = console.log, makeAdmin, makeUserClient } = {}) {
  const parsed = parseArgs(argv)
  if (parsed.error) {
    log(parsed.error)
    return 2
  }
  const { mode, flags } = parsed
  if (flags.has('help')) {
    log('Usage: node scripts/demo-seed/seed.mjs [--status | --apply | --remove | --reset] [--yes-seed-production] [--reset-passwords] [--expect-host=<host>]')
    return 0
  }
  const url = env.NEXT_PUBLIC_SUPABASE_URL
  let host = '(NEXT_PUBLIC_SUPABASE_URL is not set)'
  let ref = ''
  try {
    const u = new URL(url)
    host = u.host
    ref = u.host.split('.')[0]
  } catch { /* leave the placeholder */ }

  const plan = buildDemoPlan(now)
  if (mode === 'dry-run') {
    printPlan(log, plan, { host, ref })
    return 0
  }

  log(`Target Supabase project: ${host}${ref ? ` (ref ${ref})` : ''}`)
  log(`Demo school: "${DEMO.schoolName}"`)
  const destructive = ['apply', 'remove', 'reset'].includes(mode)
  if (destructive && !flags.has('yes-seed-production')) {
    log(`Refusing to run --${mode}: this writes to the Supabase project above. Re-run with --yes-seed-production to confirm.`)
    return 2
  }
  if (parsed.expectHost && parsed.expectHost !== host) {
    log(`Refusing to run: --expect-host=${parsed.expectHost} does not match the target host.`)
    return 2
  }
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || ((mode === 'apply' || mode === 'reset') && !env.NEXT_PUBLIC_SUPABASE_ANON_KEY)) {
    log('Missing NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY (loaded from .env.local).')
    return 2
  }

  const userFactory = async (...args) => (makeUserClient ?? defaultClient)(...args)
  try {
    const admin = await (makeAdmin ?? defaultClient)(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY)
    if (mode === 'status') {
      printState(log, await inspect(admin))
      return 0
    }
    if (mode === 'remove') return await doRemove({ admin, log })
    if (mode === 'reset') {
      const removed = await doRemove({ admin, log })
      if (removed !== 0) return removed
    }
    return await doApply({ admin, makeUserClient: userFactory, env, plan, flags, now, log })
  } catch (e) {
    log(`Failed: ${e instanceof Error ? e.message : String(e)}`)
    if (mode === 'apply' || mode === 'reset') log('Partial data may exist. Run --remove --yes-seed-production to clean it up, then try again.')
    return 1
  }
}

const authOptions = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
async function defaultClient(url, key) {
  const { createClient } = await import('@supabase/supabase-js')
  return createClient(url, key, authOptions)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = fileURLToPath(new URL('../../', import.meta.url))
  const env = { ...loadEnvFile(`${root}apps/web/.env.local`), ...process.env }
  process.exit(await runSeed({ argv: process.argv.slice(2), env }))
}
