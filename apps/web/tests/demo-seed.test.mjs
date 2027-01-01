// Offline tests for scripts/demo-seed (the fictional Montessori demo school seed and removal script).
// A recording, in-memory fake Supabase client stands in for the real project: nothing here touches
// the network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { buildDemoPlan, runSeed } from '../../../scripts/demo-seed/seed.mjs'
import {
  ACCOUNTS, DEMO, buildCoreRows, demoId,
} from '../../../scripts/demo-seed/plan.mjs'
import { file, loadCopilotRegistry, loadPureLibs } from './helpers/copilot-registry.mjs'
import { loadTypescript } from './helpers/load-typescript.mjs'

const NOW = new Date('2026-11-19T17:00:00Z') // Thursday 12:00 in New York
const ENV = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://demo-ref-abc123.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'ANON-KEY-SENTINEL-111',
  SUPABASE_SERVICE_ROLE_KEY: 'SERVICE-KEY-SENTINEL-222',
}
const FORBIDDEN_AUTH = ['signUp', 'inviteUserByEmail', 'resetPasswordForEmail', 'generateLink', 'signInWithOtp', 'resend']

// ---------------------------------------------------------------------------
// Recording in-memory fake Supabase
// ---------------------------------------------------------------------------

function makeWorld(seed = {}) {
  const tables = structuredClone(seed.tables ?? {})
  const users = (seed.users ?? []).map((u) => ({ ...u }))
  const calls = { writes: [], rpcs: [], authWrites: [], forbidden: [], clients: [], reads: [] }
  const rowsOf = (name) => (tables[name] ??= [])
  const err = (code, message) => ({ error: { code, message }, data: null })

  const dateMs = (v) => (typeof v === 'string' ? Date.parse(v) : v)
  class Query {
    constructor(who, userId, table) {
      Object.assign(this, { who, userId, table, op: 'select', filters: [], desc: [], cols: '*', opts: {}, orders: [], lim: null, mode: null })
    }
    select(cols = '*', opts = {}) {
      if (this.op === 'select') Object.assign(this, { cols, opts })
      else this.returning = true
      return this
    }
    insert(rows) { this.op = 'insert'; this.payload = Array.isArray(rows) ? rows : [rows]; return this }
    update(patch) { this.op = 'update'; this.payload = patch; return this }
    delete() { this.op = 'delete'; return this }
    f(col, kind, value, test) { this.desc.push({ col, kind, value }); this.filters.push(test); return this }
    eq(c, v) { return this.f(c, 'eq', v, (r) => r[c] === v) }
    neq(c, v) { return this.f(c, 'neq', v, (r) => r[c] !== v) }
    is(c, v) { return this.f(c, 'is', v, (r) => (r[c] ?? null) === v) }
    in(c, v) { return this.f(c, 'in', v, (r) => v.includes(r[c])) }
    gte(c, v) { return this.f(c, 'gte', v, (r) => dateMs(r[c]) >= dateMs(v)) }
    lt(c, v) { return this.f(c, 'lt', v, (r) => dateMs(r[c]) < dateMs(v)) }
    contains(c, v) { return this.f(c, 'contains', v, (r) => v.every((x) => (r[c] ?? []).includes(x))) }
    filter(c, op, v) {
      assert.equal(op, 'eq')
      return this.f(c, 'filter', v, (r) => (v === '{}' ? (r[c] ?? []).length === 0 : false))
    }
    order(c, o = {}) { this.orders.push([c, o.ascending !== false]); return this }
    limit(n) { this.lim = n; return this }
    maybeSingle() { this.mode = 'maybe'; return this }
    single() { this.mode = 'single'; return this }
    then(resolve, reject) { return Promise.resolve().then(() => this.run()).then(resolve, reject) }

    match() { return (tables[this.table] ?? []).filter((r) => this.filters.every((t) => t(r))) }
    finish(rows) {
      if (this.mode === 'maybe') return rows.length > 1 ? err('PGRST116', 'many rows') : { data: rows[0] ?? null, error: null }
      if (this.mode === 'single') return rows.length !== 1 ? err('PGRST116', 'not one row') : { data: rows[0], error: null }
      return { data: rows, error: null }
    }
    run() {
      const { table } = this
      if (this.op === 'select') {
        let rows = this.match()
        calls.reads.push({ who: this.who, table, cols: this.cols, desc: this.desc })
        if (this.opts.head) return { data: null, count: rows.length, error: null }
        for (const [c, asc] of [...this.orders].reverse()) rows = [...rows].sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1))
        if (this.lim != null) rows = rows.slice(0, this.lim)
        if (/form_responses\(/.test(this.cols)) {
          rows = rows.map((r) => ({ ...r, form_responses: rowsOf('form_responses').filter((x) => x.form_id === r.id).map(({ student_id, parent_email }) => ({ student_id, parent_email })) }))
        } else if (this.cols !== '*') {
          const keep = this.cols.split(',').map((c) => c.trim())
          rows = rows.map((r) => Object.fromEntries(keep.map((k) => [k, r[k]])))
        }
        return this.finish(structuredClone(rows))
      }
      if (this.op === 'insert') {
        const inserted = []
        for (const row of this.payload) {
          const r = structuredClone(row)
          if (r.id && rowsOf(table).some((x) => x.id === r.id)) return err('23505', `duplicate id in ${table}`)
          r.id ??= randomUUID()
          if (table === 'school_classes') {
            if (this.who !== 'user') return err('42501', 'School owner required by row-level security')
            const school = rowsOf('schools').find((s) => s.id === r.school_id && s.operator_id === this.userId)
            if (!school) return err('42501', 'School owner required by row-level security')
            if (r.guide_ids.length === 0) return err('23514', 'Invalid class roster')
            if (r.guide_ids.some((g) => !rowsOf('staff_members').some((s) => s.id === g && s.school_id === r.school_id && s.role === 'teacher_guide'))) return err('23514', 'People must belong to this school')
            if (r.student_ids.some((g) => !rowsOf('students').some((s) => s.id === g && s.school_id === r.school_id))) return err('23514', 'People must belong to this school')
            if (rowsOf('school_classes').some((c) => c.school_id === r.school_id && !c.archived && c.name.toLowerCase() === r.name.toLowerCase())) return err('23505', 'duplicate class name')
            r.version = 1
          }
          inserted.push(r)
        }
        for (const r of inserted) rowsOf(table).push(r)
        calls.writes.push({ who: this.who, op: 'insert', table, rows: structuredClone(inserted) })
        return this.finish(this.returning ? structuredClone(inserted) : [])
      }
      const rows = this.match()
      if (this.op === 'update') {
        rows.forEach((r) => Object.assign(r, structuredClone(this.payload)))
        calls.writes.push({ who: this.who, op: 'update', table, patch: structuredClone(this.payload), desc: this.desc, matched: rows.length })
        return { data: null, error: null }
      }
      tables[table] = rowsOf(table).filter((r) => !rows.includes(r))
      calls.writes.push({ who: this.who, op: 'delete', table, desc: this.desc, matched: rows.length })
      return { data: null, error: null }
    }
  }

  function rpc(fn, args) {
    // The Montessori seed calls no database functions; any call is recorded and refused.
    calls.rpcs.push({ fn, args: structuredClone(args) })
    return Promise.resolve(err('42883', 'unknown function'))
  }

  function makeClient(who) {
    const state = { userId: null }
    const auth = {
      admin: {
        async createUser(a) {
          calls.authWrites.push({ op: 'createUser', ...structuredClone({ ...a, password: '<hidden>' }) })
          if (users.some((u) => u.email === a.email)) return { data: null, error: { message: 'already registered' } }
          const u = { id: randomUUID(), email: a.email, password: a.password, app_metadata: a.app_metadata ?? {}, user_metadata: a.user_metadata ?? {}, email_confirmed_at: a.email_confirm ? 'now' : null }
          users.push(u)
          return { data: { user: { ...u } }, error: null }
        },
        async listUsers({ page = 1, perPage = 50 } = {}) {
          return { data: { users: users.slice((page - 1) * perPage, page * perPage).map((u) => ({ ...u })) }, error: null }
        },
        async updateUserById(id, patch) {
          calls.authWrites.push({ op: 'updateUserById', id, keys: Object.keys(patch) })
          const u = users.find((x) => x.id === id)
          if (!u) return { data: null, error: { message: 'not found' } }
          Object.assign(u, patch.password ? { password: patch.password } : {}, patch.app_metadata ? { app_metadata: patch.app_metadata } : {})
          return { data: { user: { ...u } }, error: null }
        },
        async deleteUser(id) {
          calls.authWrites.push({ op: 'deleteUser', id })
          const i = users.findIndex((x) => x.id === id)
          if (i >= 0) users.splice(i, 1)
          return { data: null, error: null }
        },
      },
      async signInWithPassword({ email, password }) {
        const u = users.find((x) => x.email === email && x.password === password)
        if (!u) return { data: null, error: { message: 'Invalid login credentials' } }
        state.userId = u.id
        return { data: { user: { id: u.id } }, error: null }
      },
    }
    for (const name of FORBIDDEN_AUTH) {
      auth[name] = () => { calls.forbidden.push(name); throw new Error(`${name} must never be called`) }
      auth.admin[name] = auth[name]
    }
    return {
      auth,
      from: (table) => new Query(who, state.userId, table),
      rpc: (fn, args) => (who === 'admin' ? rpc(fn, args) : Promise.resolve(err('42501', 'rpc not allowed for users'))),
    }
  }

  return {
    tables, users, calls,
    makeAdmin: () => { calls.clients.push('admin'); return makeClient('admin') },
    makeUserClient: () => { calls.clients.push('user'); return makeClient('user') },
    admin: makeClient('admin'),
  }
}

async function run(world, argv, opts = {}) {
  const lines = []
  const code = await runSeed({
    argv, env: opts.env ?? ENV, now: opts.now ?? NOW, log: (l) => lines.push(String(l)),
    makeAdmin: world.makeAdmin, makeUserClient: world.makeUserClient,
  })
  return { code, lines, text: lines.join('\n') }
}

/** A real, unrelated school with data in it, to prove the seed never touches it. */
function realSchoolSeed() {
  const op = randomUUID()
  const school = randomUUID()
  return {
    users: [{ id: op, email: 'real.owner@example.org', app_metadata: {}, user_metadata: {} }],
    tables: {
      schools: [{ id: school, name: 'Birch Lane Montessori', operator_id: op }],
      students: [{ id: randomUUID(), school_id: school, first_name: 'Real', last_name: 'Child', status: 'active' }],
      invoices: [{ id: randomUUID(), school_id: school, amount: 500, status: 'sent' }],
      attendance: [{ id: randomUUID(), school_id: school, student_id: randomUUID(), date: '2026-11-18', status: 'present' }],
    },
    school,
  }
}

const APPLY = ['--apply', '--yes-seed-production']
const REMOVE = ['--remove', '--yes-seed-production']

// ---------------------------------------------------------------------------
// Dry run and flags
// ---------------------------------------------------------------------------

test('dry run is the default: prints the plan and host, makes no client and no writes', async () => {
  for (const argv of [[], ['--dry-run']]) {
    const world = makeWorld()
    const { code, text } = await run(world, argv)
    assert.equal(code, 0)
    assert.deepEqual(world.calls.clients, [], 'no Supabase client may be created in a dry run')
    assert.equal(world.calls.writes.length + world.calls.authWrites.length + world.calls.rpcs.length + world.calls.reads.length, 0)
    assert.match(text, /demo-ref-abc123\.supabase\.co/)
    assert.ok(text.includes(DEMO.schoolName))
    assert.match(text, /Students \(14\)/)
    assert.match(text, /Environments \(2\): Toddler Community \(5 children\), Primary Environment \(8 children\)/)
    assert.match(text, /Attendance \(\d+\) over \d+ school days/)
    assert.doesNotMatch(text, /curriculum|session|assignment|gradebook|program/i)
    assert.ok(!text.includes('SENTINEL'), 'keys must never be printed')
  }
})

test('apply, remove and reset refuse without --yes-seed-production, and unknown input is rejected', async () => {
  for (const mode of ['--apply', '--remove', '--reset']) {
    const world = makeWorld()
    const { code, text } = await run(world, [mode])
    assert.equal(code, 2)
    assert.match(text, /yes-seed-production/)
    assert.match(text, /demo-ref-abc123\.supabase\.co/)
    assert.deepEqual(world.calls.clients, [])
  }
  assert.equal((await run(makeWorld(), ['--apply', '--remove', '--yes-seed-production'])).code, 2)
  assert.equal((await run(makeWorld(), ['--nope'])).code, 2)
  const wrongHost = await run(makeWorld(), [...APPLY, '--expect-host=other.supabase.co'])
  assert.equal(wrongHost.code, 2)
})

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------

test('apply writes only demo-owned rows, in a demo school, with confirmed .test accounts', async () => {
  const real = realSchoolSeed()
  const world = makeWorld(real)
  const before = JSON.stringify(world.tables)
  const plan = buildDemoPlan(NOW)
  const { code, text, lines } = await run(world, APPLY)
  assert.equal(code, 0, text)

  // Accounts: exactly the four demo users, confirmed, on the reserved .test domain, tagged.
  const created = world.calls.authWrites.filter((w) => w.op === 'createUser')
  assert.deepEqual(created.map((c) => c.email).sort(), Object.values(ACCOUNTS).map((a) => a.email).sort())
  for (const c of created) {
    assert.equal(c.email_confirm, true)
    assert.ok(c.email.endsWith('@doodlepad-demo.test'))
    assert.equal(c.app_metadata.demo_seed, true)
  }
  assert.equal(world.calls.authWrites.length, 4, 'no other auth writes')
  assert.equal(world.users.find((u) => u.email === ACCOUNTS.teacher.email).app_metadata.role, 'teacher_guide')
  assert.equal(world.users.find((u) => u.email === ACCOUNTS.parent.email).app_metadata.role, 'parent')
  assert.equal(world.users.find((u) => u.email === ACCOUNTS.operator.email).app_metadata.role, undefined)

  // Every write is tagged with the demo school id; nothing is updated or deleted except the school finish.
  const schoolId = plan.schoolId
  for (const w of world.calls.writes) {
    if (w.op === 'insert' || w.op === 'rpc-insert') {
      for (const r of w.rows) {
        if (w.table === 'schools') assert.equal(r.id, schoolId)
        else if (w.table === 'form_responses' || 'school_id' in r) assert.equal(r.school_id, schoolId, `${w.table} row has another school_id`)
        else assert.fail(`${w.table} row without school_id`)
      }
    } else {
      assert.equal(w.op, 'update')
      assert.ok(w.desc.some((d) => d.col === 'id' && d.value === schoolId), 'update must be filtered to the demo school')
      assert.equal(w.table, 'schools')
    }
  }
  assert.equal(world.calls.rpcs.length, 0, 'no database functions are called')

  // Only the kept Montessori operations tables are written: nothing for removed microschool features.
  const written = new Set(world.calls.writes.map((w) => w.table))
  assert.deepEqual([...written].sort(), ['attendance', 'daily_feed_entries', 'families', 'form_responses', 'forms', 'invoices', 'school_classes', 'school_grades', 'schools', 'staff_members', 'students'])

  // Environments are written by the signed-in demo operator only; the admin client never touches them.
  const classWrites = world.calls.writes.filter((w) => w.table === 'school_classes')
  assert.equal(classWrites.length, 2)
  assert.ok(classWrites.every((w) => w.who === 'user'))
  assert.ok(world.calls.writes.filter((w) => w.who === 'user').every((w) => w.table === 'school_classes'))

  // Real data is untouched.
  for (const [t, rows] of Object.entries(JSON.parse(before))) {
    for (const row of rows) assert.deepEqual(world.tables[t].find((r) => r.id === row.id), row, `${t} row of the real school changed`)
  }

  // Counts.
  const n = (t) => world.tables[t].filter((r) => r.school_id === schoolId).length
  assert.equal(n('families'), 8)
  assert.equal(n('students'), 14)
  assert.equal(n('school_classes'), 2)
  assert.equal(n('school_grades'), 2)
  assert.equal(n('attendance'), plan.counts.attendance)
  assert.equal(n('daily_feed_entries'), plan.counts.feedEntries)
  assert.equal(n('forms'), 4)
  assert.equal(n('invoices'), plan.counts.invoices)
  assert.equal(world.tables.staff_members.length, 2)

  // Credentials: each password is printed exactly once, in one block; no key is ever printed.
  const block = lines.findIndex((l) => l.includes('DEMO ACCOUNT CREDENTIALS'))
  assert.ok(block >= 0)
  for (const u of world.users.filter((x) => x.email.endsWith('.test'))) {
    assert.equal(lines.filter((l) => l.includes(u.password)).length, 1)
  }
  assert.ok(!text.includes('SENTINEL'))

  // The demo operator lands on a normal dashboard.
  const school = world.tables.schools.find((s) => s.id === schoolId)
  assert.equal(school.name, DEMO.schoolName)
  assert.equal(school.operator_id, world.users.find((u) => u.email === ACCOUNTS.operator.email).id)
  assert.ok(Number.isFinite(Date.parse(school.module_visibility.onboarding_completed_at)))
  assert.equal(school.module_visibility.school_model, 'childcare')
  assert.equal(school.module_visibility['curriculum.montessori'], true)
  assert.equal(school.module_visibility.daily_care, true)
  assert.equal(school.setup_class_count, 2)
  assert.equal(school.invoice_reminders, false)
  assert.equal(school.recurring_enabled, false)
  assert.deepEqual(world.calls.forbidden, [])
})

test('a second apply creates nothing', async () => {
  const world = makeWorld()
  assert.equal((await run(world, APPLY)).code, 0)
  const snapshot = JSON.stringify(world.tables)
  const usersBefore = JSON.stringify(world.users)
  world.calls.writes.length = 0
  world.calls.authWrites.length = 0
  world.calls.rpcs.length = 0
  const second = await run(world, APPLY)
  assert.equal(second.code, 0)
  assert.match(second.text, /already exists/)
  assert.equal(world.calls.writes.length + world.calls.authWrites.length + world.calls.rpcs.length, 0)
  assert.equal(JSON.stringify(world.tables), snapshot)
  assert.equal(JSON.stringify(world.users), usersBefore, 'passwords must not be reset')
  assert.ok(!/password:/.test(second.text))
})

test('apply refuses when another owner already has a school with the demo name', async () => {
  const real = realSchoolSeed()
  real.tables.schools.push({ id: randomUUID(), name: DEMO.schoolName, operator_id: real.users[0].id })
  const world = makeWorld(real)
  const { code, text } = await run(world, APPLY)
  assert.equal(code, 1)
  assert.match(text, /belongs to someone other than the demo operator/)
  assert.equal(world.calls.writes.length + world.calls.authWrites.length, 0)
})

test('apply refuses to take over a demo-named account that this script did not create', async () => {
  const world = makeWorld({ users: [{ id: randomUUID(), email: ACCOUNTS.operator.email, app_metadata: {}, user_metadata: {} }] })
  const { code, text } = await run(world, APPLY)
  assert.equal(code, 1)
  assert.match(text, /not created by this script/)
  assert.equal(world.calls.writes.length, 0)
})

test('a failed apply reports how to clean up', async () => {
  const world = makeWorld()
  const broken = world.makeAdmin
  world.makeAdmin = () => {
    const c = broken()
    const from = c.from
    c.from = (table) => (table === 'attendance'
      ? { insert: () => Promise.resolve({ data: null, error: { code: '23514', message: 'boom' } }) }
      : from(table))
    return c
  }
  const { code, text } = await run(world, APPLY)
  assert.equal(code, 1)
  assert.match(text, /--remove --yes-seed-production/)
  assert.ok(!text.includes('SENTINEL'))
})

// ---------------------------------------------------------------------------
// Status and removal
// ---------------------------------------------------------------------------

test('status is read-only', async () => {
  const world = makeWorld()
  await run(world, APPLY)
  world.calls.writes.length = 0
  world.calls.authWrites.length = 0
  world.calls.rpcs.length = 0
  const { code, text } = await run(world, ['--status'])
  assert.equal(code, 0)
  assert.match(text, /complete/)
  assert.match(text, /students: 14/)
  assert.equal(world.calls.writes.length + world.calls.authWrites.length + world.calls.rpcs.length, 0)
})

test('remove deletes only the demo school and accounts, and verifies', async () => {
  const real = realSchoolSeed()
  const world = makeWorld(real)
  await run(world, APPLY)
  const plan = buildDemoPlan(NOW)
  const realBefore = JSON.stringify(real.tables)
  world.calls.writes.length = 0
  const { code, text } = await run(world, REMOVE)
  assert.equal(code, 0, text)
  assert.match(text, /students: 14/, 'counts are printed before deleting')
  assert.match(text, /Verified/)
  assert.equal(world.users.filter((u) => u.email.endsWith('@doodlepad-demo.test')).length, 0)
  assert.equal(JSON.stringify(world.tables.schools), JSON.stringify(real.tables.schools))
  for (const [t, rows] of Object.entries(world.tables)) assert.ok(rows.every((r) => r.school_id !== plan.schoolId), `${t} still has demo rows`)
  for (const [t, rows] of Object.entries(JSON.parse(realBefore))) assert.deepEqual(world.tables[t], rows, `${t} (real school) changed`)
  // Every delete is scoped to the demo school (or the exact demo operator for the school row).
  for (const w of world.calls.writes) {
    assert.equal(w.op, 'delete')
    const scoped = w.desc.some((d) => d.col === 'school_id' && d.value === plan.schoolId) ||
      (w.table === 'schools' && w.desc.some((d) => d.col === 'id' && d.value === plan.schoolId) && w.desc.some((d) => d.col === 'operator_id')) ||
      (w.table === 'portal_seen' && w.desc.some((d) => d.col === 'user_id'))
    assert.ok(scoped, `unscoped delete on ${w.table}`)
  }
  // Deleting children before parents.
  const order = world.calls.writes.map((w) => w.table)
  assert.ok(order.indexOf('attendance') < order.indexOf('students'))
  assert.ok(order.indexOf('school_classes') < order.indexOf('schools'))
  assert.ok(order.indexOf('students') < order.indexOf('families'))
  // Removing twice is harmless.
  assert.equal((await run(world, REMOVE)).code, 0)
})

test('remove refuses a school whose owner is not the demo operator, and a demo-named school it does not own', async () => {
  const real = realSchoolSeed()
  real.tables.schools.push({ id: randomUUID(), name: DEMO.schoolName, operator_id: real.users[0].id })
  const world = makeWorld(real)
  const { code, text } = await run(world, REMOVE)
  assert.equal(code, 0)
  assert.match(text, /left untouched|Nothing to remove/)
  assert.equal(world.calls.writes.length, 0, 'nothing may be deleted')
  assert.equal(world.tables.schools.length, 2)

  // A demo-named school owned by the demo operator but with another name is also left alone.
  const opId = randomUUID()
  const odd = makeWorld({
    users: [{ id: opId, email: ACCOUNTS.operator.email, app_metadata: { demo_seed: true }, user_metadata: {} }],
    tables: { schools: [{ id: randomUUID(), name: 'Something Else', operator_id: opId }] },
  })
  const res = await run(odd, REMOVE)
  assert.equal(res.code, 1)
  assert.match(res.text, /Refusing to delete/)
  assert.equal(odd.calls.writes.length + odd.calls.authWrites.length, 0)

  // An account with a demo email but no demo marker is never deleted.
  const stray = makeWorld({ users: [{ id: randomUUID(), email: ACCOUNTS.parent.email, app_metadata: {}, user_metadata: {} }] })
  const res2 = await run(stray, REMOVE)
  assert.equal(res2.code, 1)
  assert.equal(stray.calls.authWrites.length, 0)
  assert.equal(stray.users.length, 1)
})

test('reset removes and rebuilds with new passwords', async () => {
  const world = makeWorld()
  await run(world, APPLY)
  const firstPassword = world.users.find((u) => u.email === ACCOUNTS.operator.email).password
  const { code, text } = await run(world, ['--reset', '--yes-seed-production'])
  assert.equal(code, 0, text)
  assert.match(text, /Verified/)
  assert.match(text, /DEMO ACCOUNT CREDENTIALS/)
  assert.notEqual(world.users.find((u) => u.email === ACCOUNTS.operator.email).password, firstPassword)
  assert.equal(world.tables.students.length, 14)
  assert.equal(world.tables.schools.length, 1)
})

// ---------------------------------------------------------------------------
// No email, no secrets
// ---------------------------------------------------------------------------

test('no code path in the seed can send email or call a mail-sending auth method', () => {
  const sources = ['seed.mjs', 'plan.mjs'].map((f) => readFileSync(new URL(`../../../scripts/demo-seed/${f}`, import.meta.url), 'utf8'))
  for (const src of sources) {
    for (const word of ['sendEmail', 'resend', 'RESEND', 'EMAIL_FROM', 'inviteUserByEmail', 'resetPasswordForEmail', 'generateLink', 'signInWithOtp', '.signUp(', 'invoice-mail', 'api.resend.com']) {
      assert.ok(!src.includes(word), `seed source mentions ${word}`)
    }
    assert.ok(!/from '(\.\.\/)+src\//.test(src), 'the seed must not import application code')
  }
  const plan = buildDemoPlan(NOW)
  const rows = buildCoreRows(plan, Object.fromEntries(Object.keys(ACCOUNTS).map((k) => [k, randomUUID()])))
  const emails = [...rows.families.map((f) => f.email), ...rows.students.map((s) => s.parent_email), ...rows.invoices.map((i) => i.parent_email), ...plan.accounts.map((a) => a.email), DEMO.contactEmail]
  assert.ok(emails.every((e) => e.endsWith('@doodlepad-demo.test')), 'every address is on the reserved .test domain')
  for (const i of rows.invoices.filter((x) => x.status === 'sent')) {
    assert.ok(i.emailed_at && i.due_reminder_at && i.overdue_reminder_at && i.last_reminder_at, 'open invoices are marked as already emailed')
  }
  assert.equal(rows.schools.invoice_reminders, false)
})

// ---------------------------------------------------------------------------
// The data actually satisfies the Copilot tools
// ---------------------------------------------------------------------------

const libs = loadPureLibs()
const report = libs.reportData
const classesLib = loadTypescript(file('src/lib/classes.ts'))
const billingProfile = loadTypescript(file('src/lib/family-billing-profile.ts'), { '@/lib/billing': libs.billing })

test('generated environments satisfy the class validator', () => {
  const plan = buildDemoPlan(NOW)
  const userIds = Object.fromEntries(Object.keys(ACCOUNTS).map((k) => [k, randomUUID()]))
  const rows = buildCoreRows(plan, userIds)
  for (const c of rows.school_classes) {
    const draft = classesLib.validateClass(c)
    assert.ok(draft.guide_ids.length >= 1)
    assert.equal(draft.grouping, 'mixed_age')
    assert.ok(!('assignments' in c), 'environments carry no curriculum assignments')
  }
  const staffIds = new Set(rows.staff_members.map((s) => s.id))
  assert.ok(rows.school_classes.every((c) => c.guide_ids.every((g) => staffIds.has(g))))
  const staff = rows.staff_members.map((s) => s.id)
  assert.deepEqual(staff.sort(), [userIds.teacher, userIds.teacher2].sort())
  assert.deepEqual(rows.school_classes.map((c) => c.name), ['Toddler Community', 'Primary Environment'])
  assert.deepEqual(rows.school_grades.map((g) => g.name), ['Toddler', 'Primary'])
})

test('children are 18 months to 6 years old and sit in the environment for their age range', () => {
  const plan = buildDemoPlan(NOW)
  const months = (dob) => {
    const [y, m, d] = dob.split('-').map(Number)
    const [ty, tm, td] = plan.today.split('-').map(Number)
    return (ty - y) * 12 + (tm - m) - (td < d ? 1 : 0)
  }
  for (const c of plan.children) {
    const age = months(c.dob)
    assert.ok(age >= 18 && age < 72, `${c.first} is ${age} months old`)
    if (c.gradeName === 'Toddler') assert.ok(age < 36, `${c.first} (Toddler) is ${age} months old`)
    else assert.ok(age >= 36, `${c.first} (Primary) is ${age} months old`)
    if (!c.pending) assert.equal(c.cls, c.age)
  }
})

test('attendance covers past school days with door times, a few absences, and nothing for the pending child', () => {
  const plan = buildDemoPlan(NOW)
  const rows = buildCoreRows(plan, Object.fromEntries(Object.keys(ACCOUNTS).map((k) => [k, randomUUID()])))
  const keys = new Set(rows.attendance.map((a) => `${a.student_id}:${a.date}`))
  assert.equal(keys.size, rows.attendance.length, 'one row per child per day')
  const kofi = plan.children.find((c) => c.pending)
  assert.ok(!rows.attendance.some((a) => a.student_id === kofi.id))
  for (const a of rows.attendance) {
    assert.ok(a.date <= plan.today)
    assert.ok([1, 2, 3, 4, 5].includes(new Date(`${a.date}T00:00:00Z`).getUTCDay()), `${a.date} is a weekday`)
    assert.ok(['present', 'absent', 'excused'].includes(a.status))
    if (a.status === 'present') {
      assert.ok(a.check_in_at && a.check_in_by)
      if (a.check_out_at) assert.ok(Date.parse(a.check_out_at) > Date.parse(a.check_in_at))
    } else assert.equal(a.check_in_at, null)
  }
  const rate = (key) => {
    const id = plan.children.find((c) => c.key === key).id
    const mine = rows.attendance.filter((a) => a.student_id === id)
    return mine.filter((a) => a.status === 'present').length / mine.length
  }
  assert.ok(rate('elsa') < 0.8 && rate('layla') < 0.8, 'two children have low attendance')
  assert.ok(rate('chidi') > 0.9)
  // Thursday noon in New York: today's arrivals are already checked in, nobody has left yet.
  const todays = rows.attendance.filter((a) => a.date === plan.today)
  assert.ok(todays.length >= 8 && todays.every((a) => a.check_in_at && !a.check_out_at))
})

test('the sliding-scale family has a billing profile the parser understands, and a matching invoice', () => {
  const plan = buildDemoPlan(NOW)
  const rows = buildCoreRows(plan, Object.fromEntries(Object.keys(ACCOUNTS).map((k) => [k, randomUUID()])))
  const fam = rows.families.find((f) => f.payment_split_notes)
  assert.ok(fam)
  const profile = billingProfile.parseFamilyBillingProfile(fam.payment_split_notes, fam.id)
  assert.equal(profile.tier, 'tier_2')
  assert.equal(profile.voucherProgram, 'private_scholarship')
  const net = billingProfile.calculateFamilyNetTuition({ profile, totalBaseTuition: DEMO.monthlyFee * 2, currency: 'USD' })
  const inv = rows.invoices.find((i) => i.family_id === fam.id && i.kind === 'tuition')
  assert.equal(inv.amount, net.netParentDue)
})

async function seeded(now) {
  const world = makeWorld()
  const { code } = await run(world, APPLY, { now })
  assert.equal(code, 0)
  const schoolId = buildDemoPlan(now).schoolId
  return { world, schoolId, plan: buildDemoPlan(now) }
}

for (const [label, now] of [
  ['Thursday midday', new Date('2026-11-19T17:00:00Z')],
  ['Monday before school (DST week behind us)', new Date('2026-11-16T11:00:00Z')],
  ['Sunday evening', new Date('2026-11-22T23:30:00Z')],
]) {
  test(`child reports read the seeded Montessori data safely: ${label}`, async () => {
    const { world, schoolId, plan } = await seeded(now)
    const admin = world.admin
    const classRows = world.tables.school_classes.filter((c) => c.school_id === schoolId)

    const reports = []
    for (const c of plan.children.filter((x) => !x.pending)) {
      const mine = classRows.filter((k) => k.student_ids.includes(c.id)).map((k) => ({ id: k.id, name: k.name }))
      assert.equal(mine.length, 1, `${c.first} is in one environment`)
      const data = await report.loadChildReportData(admin, { schoolId, studentId: c.id, days: 30, timeZone: DEMO.timeZone, now, classes: mine, restrictToClassIds: null })
      assert.ok(data, `report for ${c.first}`)
      reports.push({ c, data })
    }
    // Classroom moments reach every child's report through their environment.
    assert.ok(reports.every((r) => r.data.updates.total > 0), 'every child has something shared with the family')
    // The report is still built on microschool sessions (a Phase 1 follow-up), so it holds no
    // attendance yet; it must say so instead of inventing numbers.
    for (const { data } of reports) {
      assert.equal(data.attendance.sessionsHeld, 0)
      assert.equal(data.attendance.ratePercent, null)
      assert.ok(data.dataGaps.some((g) => /No sessions were held/.test(g)))
    }
    // Care logs are never part of a report.
    const everything = JSON.stringify(reports.map((r) => r.data))
    for (const f of plan.feed.filter((e) => e.type === 'meal' || e.type === 'nap')) assert.ok(!everything.includes(f.description), `care log leaked: ${f.title}`)
  })
}

test('missing_forms has a real answer, invoices show an unpaid balance, and one admission is pending', async () => {
  const { world, schoolId, plan } = await seeded(NOW)
  const { createDefaultRegistry } = loadCopilotRegistry({})
  const tool = createDefaultRegistry().get('missing_forms')
  const students = world.tables.students.filter((s) => s.school_id === schoolId)
  const result = await tool.run({}, { admin: world.admin, schoolId, school: { schoolName: DEMO.schoolName, currency: 'USD', timeZone: DEMO.timeZone, families: [], activeClasses: [], curriculumPlans: [], invoicesCount: 0, unpaidInvoicesCount: 0, unpaidTotal: 0, schoolId }, role: 'operator' })
  assert.ok(result.card, 'a missing-forms card is produced')
  const summaryText = JSON.stringify(result)
  assert.match(summaryText, /missing/i)
  assert.ok(!/all (required )?forms (are )?(complete|submitted)/i.test(summaryText))
  assert.ok(students.length === 14)

  const invoices = world.tables.invoices.filter((i) => i.school_id === schoolId)
  const open = invoices.filter((i) => i.status === 'sent')
  assert.ok(open.length >= 5)
  assert.ok(invoices.some((i) => i.status === 'paid'))
  assert.ok(open.reduce((n, i) => n + Number(i.amount), 0) > 5000)
  assert.ok(open.some((i) => i.due_date < plan.today), 'some open invoices are overdue')

  const pending = students.filter((s) => s.admission_status === 'pending_payment')
  assert.equal(pending.length, 1)
  const adm = invoices.filter((i) => i.kind === 'admission')
  assert.equal(adm.length, 1)
  assert.equal(adm[0].student_id, pending[0].id)
  assert.ok(!world.tables.school_classes.some((c) => c.student_ids.includes(pending[0].id)))
})

test('the plan is deterministic and stays current for any day', () => {
  const a = buildDemoPlan(NOW)
  const b = buildDemoPlan(NOW)
  assert.deepEqual(a.counts, b.counts)
  assert.deepEqual(a.attendance, b.attendance)
  assert.equal(a.schoolId, demoId('school:maple-grove-montessori'))
  const later = buildDemoPlan(new Date('2026-12-30T15:00:00Z'))
  assert.notEqual(later.monday, a.monday)
  assert.equal(later.counts.students, a.counts.students)
  assert.ok(later.attendance.every((r) => r.date <= later.today))
  assert.ok(later.attendance.some((r) => r.date > a.today), 'attendance moves with the clock')
})

test('the demo is fictional and Montessori: no real client names, no removed microschool data', () => {
  const sources = ['seed.mjs', 'plan.mjs'].map((f) => readFileSync(new URL(`../../../scripts/demo-seed/${f}`, import.meta.url), 'utf8')).join('\n')
  for (const word of ['Sunflower', 'Everroot', 'Giving Gardens', 'Sage', 'Wild Willow', 'curriculum_plans', 'learning_sessions', 'learning_records', 'save_learning_session', 'gradebook', 'assignments']) {
    assert.ok(!sources.includes(word), `seed source mentions ${word}`)
  }
  assert.match(DEMO.schoolName, /Montessori \(DEMO\)$/)
})
