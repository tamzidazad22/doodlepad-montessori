// Offline tests for scripts/demo-seed (the demo school seed and removal script). A recording,
// in-memory fake Supabase client stands in for the real project: nothing here touches the network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { buildDemoPlan, runSeed } from '../../../scripts/demo-seed/seed.mjs'
import {
  ACCOUNTS, DEMO, REPORT_PRIVATE_MARKER, buildCoreRows, buildSessionRows, demoId, sessionPayload,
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
            r.assignments = r.assignments.map((a) => {
              const plan = rowsOf('curriculum_plans').find((p) => p.id === a.plan_id && p.school_id === r.school_id)
              if (!plan) throw Object.assign(new Error('Invalid curriculum assignment'), { code: '23514' })
              return { ...a, snapshot: structuredClone(plan) }
            })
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
    calls.rpcs.push({ fn, args: structuredClone(args) })
    if (fn !== 'save_learning_session') return Promise.resolve(err('42883', 'unknown function'))
    const { p_actor: actor, p_school: school, p_data: d } = args
    const c = rowsOf('school_classes').find((x) => x.id === d.class_id && x.school_id === school)
    const operator = rowsOf('schools').find((s) => s.id === school)?.operator_id
    const staff = rowsOf('staff_members').find((s) => s.user_id === actor && s.status === 'active' && s.role === 'teacher_guide' && c?.guide_ids.includes(s.id))
    if (!c || c.archived || !(operator === actor || staff)) return Promise.resolve(err('42501', 'Class access denied'))
    const a = rowsOf('learning_activities').find((x) => x.id === d.activity_id && x.school_id === school)
    const assignment = c.assignments.find((x) => x.plan_id === a?.plan_id)
    if (!a || a.archived || !assignment || assignment.snapshot.units[a.unit_index]?.title !== a.unit_title) return Promise.resolve(err('23514', 'Choose an activity from an assigned curriculum unit'))
    const learners = d.student_ids
    const guides = d.guide_ids
    if (!learners.length || !guides.length || !learners.every((x) => c.student_ids.includes(x)) || !guides.every((x) => c.guide_ids.includes(x))) return Promise.resolve(err('23514', 'Choose active students and guides from this class'))
    if (learners.some((x) => !rowsOf('students').some((s) => s.id === x && s.school_id === school && s.status === 'active'))) return Promise.resolve(err('23514', 'inactive student'))
    const s0 = Date.parse(d.starts_at)
    const e0 = Date.parse(d.ends_at)
    if (!(e0 > s0) || e0 - s0 > 86_400_000) return Promise.resolve(err('23514', 'Check session dates'))
    const clash = rowsOf('learning_sessions').find((x) => x.school_id === school && x.status !== 'cancelled' && Date.parse(x.starts_at) < e0 && Date.parse(x.ends_at) > s0 && (x.student_ids.some((y) => learners.includes(y)) || x.guide_ids.some((y) => guides.includes(y))))
    if (d.status !== 'cancelled' && clash) return Promise.resolve(err('23P01', 'A student or guide already has a session at this time'))
    const row = { id: randomUUID(), school_id: school, class_id: c.id, activity_id: a.id, activity_snapshot: structuredClone(a), student_ids: learners, guide_ids: guides, adaptations: d.adaptations ?? {}, starts_at: new Date(s0).toISOString(), ends_at: new Date(e0).toISOString(), timezone: d.timezone, status: d.status, private_notes: d.private_notes ?? '', version: 1, updated_by: actor }
    rowsOf('learning_sessions').push(row)
    calls.writes.push({ who: 'admin', op: 'rpc-insert', table: 'learning_sessions', rows: [structuredClone(row)] })
    return Promise.resolve({ data: structuredClone(row), error: null })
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
      schools: [{ id: school, name: 'Maple Hill Microschool', operator_id: op }],
      students: [{ id: randomUUID(), school_id: school, first_name: 'Real', last_name: 'Child', status: 'active' }],
      invoices: [{ id: randomUUID(), school_id: school, amount: 500, status: 'sent' }],
      learning_sessions: [{ id: randomUUID(), school_id: school, class_id: randomUUID(), student_ids: [], guide_ids: [], starts_at: '2026-11-18T14:00:00.000Z', ends_at: '2026-11-18T15:00:00.000Z', status: 'planned' }],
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
    assert.match(text, /double-booking/)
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
      assert.ok(w.desc.some((d) => d.col === 'school_id' && d.value === schoolId) || w.desc.some((d) => d.col === 'id' && d.value === schoolId), 'update must be filtered to the demo school')
      assert.ok(['schools', 'learning_sessions'].includes(w.table))
    }
  }
  for (const r of world.calls.rpcs) assert.equal(r.args.p_school, schoolId)
  assert.ok(world.calls.rpcs.every((r) => r.fn === 'save_learning_session'))

  // Classes are written by the signed-in demo operator only; the admin client never touches them.
  const classWrites = world.calls.writes.filter((w) => w.table === 'school_classes')
  assert.equal(classWrites.length, 3)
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
  assert.equal(n('school_classes'), 3)
  assert.equal(n('curriculum_plans'), 3)
  assert.equal(n('learning_activities'), 36)
  assert.equal(n('learning_sessions'), plan.counts.sessions)
  assert.equal(n('learning_records'), plan.counts.learningRecords)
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
  assert.equal(school.module_visibility.school_model, 'microschool')
  assert.equal(school.setup_class_count, 3)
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
    const rpc = c.rpc
    c.rpc = () => Promise.resolve({ data: null, error: { code: '23514', message: 'boom' } })
    void rpc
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
  assert.ok(order.indexOf('learning_records') < order.indexOf('learning_sessions'))
  assert.ok(order.indexOf('learning_sessions') < order.indexOf('school_classes'))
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
const classesLib = loadTypescript(file('src/lib/classes.ts'), { './curriculum': libs.curriculum })
const billingProfile = loadTypescript(file('src/lib/family-billing-profile.ts'), { '@/lib/billing': libs.billing })

test('generated classes and sessions satisfy the product validators', () => {
  const plan = buildDemoPlan(NOW)
  const userIds = Object.fromEntries(Object.keys(ACCOUNTS).map((k) => [k, randomUUID()]))
  const rows = buildCoreRows(plan, userIds)
  for (const c of rows.school_classes) {
    const draft = classesLib.validateClass({ ...c, assignments: c.assignments })
    assert.ok(draft.guide_ids.length >= 1)
    assert.equal(draft.assignments.length, c.assignments.length)
  }
  // Only the demo teacher or a guide in the class may lead a session; one plan per subject per class.
  for (const s of plan.sessions) libs.learningWorkflow.validateSession(sessionPayload(plan, s, userIds))
  const staffIds = new Set(rows.staff_members.map((s) => s.id))
  assert.ok(rows.school_classes.every((c) => c.guide_ids.every((g) => staffIds.has(g))))
  assert.ok(rows.school_classes.every((c) => c.assignments.every((a) => a.approach === 'together' && a.overrides.length === 0)))
  const staff = rows.staff_members.map((s) => s.id)
  assert.deepEqual(staff.sort(), [userIds.teacher, userIds.teacher2].sort())
  // Same unit-title rule the save_learning_session RPC applies.
  const acts = new Map(plan.activities.map((a) => [a.id, a]))
  for (const s of plan.sessions) {
    const a = acts.get(s.activityId)
    const planRow = plan.plans.find((p) => p.id === a.planId)
    assert.equal(planRow.units[a.unitIndex].title, a.unitTitle)
    assert.ok(plan.classes.find((c) => c.id === s.classId).plans.includes(a.planKey))
  }
})

test('the sliding-scale family has a billing profile the parser understands, and a matching invoice', () => {
  const plan = buildDemoPlan(NOW)
  const rows = buildCoreRows(plan, Object.fromEntries(Object.keys(ACCOUNTS).map((k) => [k, randomUUID()])))
  const fam = rows.families.find((f) => f.payment_split_notes)
  assert.ok(fam)
  const profile = billingProfile.parseFamilyBillingProfile(fam.payment_split_notes, fam.id)
  assert.equal(profile.tier, 'tier_2')
  assert.equal(profile.voucherProgram, 'private_scholarship')
  const net = billingProfile.calculateFamilyNetTuition({ profile, totalBaseTuition: 1800, currency: 'USD' })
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
  test(`child reports and schedule summaries read the seeded data correctly: ${label}`, async () => {
    const { world, schoolId, plan } = await seeded(now)
    const admin = world.admin
    const timeZone = DEMO.timeZone
    const classRows = world.tables.school_classes.filter((c) => c.school_id === schoolId)

    // Child reports through the real loader.
    const reports = []
    for (const s of plan.students.filter((x) => !x.pending)) {
      const mine = classRows.filter((c) => c.student_ids.includes(s.id)).map((c) => ({ id: c.id, name: c.name }))
      const data = await report.loadChildReportData(admin, { schoolId, studentId: s.id, days: 30, timeZone, now, classes: mine, restrictToClassIds: null })
      assert.ok(data, `report for ${s.first}`)
      reports.push({ s, data })
    }
    const low = reports.filter((r) => r.data.attendance.ratePercent !== null && r.data.attendance.ratePercent < 85)
    assert.ok(low.length >= 2, `students below 85% attendance: ${low.length}`)
    const rising = reports.filter((r) => r.data.mastery.skills.some((k) => k.change !== null && k.change > 0))
    assert.ok(rising.length >= 2, `students with an upward mastery change: ${rising.length}`)
    const withUpdates = reports.filter((r) => r.data.updates.total > 0)
    assert.ok(withUpdates.length >= 8, 'most children have something shared with the family')
    assert.ok(reports.filter((r) => r.data.work.total > 0).length >= 8, 'most children have work')

    // Privacy: no private note, unpublished draft, feedback or care log ever reaches a report.
    const drafts = plan.records.filter((r) => r.familyUpdate && !plan.updates.some((u) => u.sessionKey === r.sessionKey && u.studentKey === r.studentKey)).map((r) => r.familyUpdate)
    assert.ok(drafts.length > 0, 'the demo has unpublished drafts to leak-test')
    const everything = JSON.stringify(reports.map((r) => r.data))
    assert.ok(!everything.includes(REPORT_PRIVATE_MARKER), 'a private note leaked into a report')
    for (const d of drafts) assert.ok(!everything.includes(d), 'an unpublished draft leaked into a report')
    for (const f of plan.feed.filter((e) => e.type === 'meal' || e.type === 'nap')) assert.ok(!everything.includes(f.description), `care log leaked: ${f.title}`)
    for (const r of plan.records.filter((x) => x.studentFeedback)) assert.ok(!everything.includes(r.studentFeedback), 'student feedback leaked')
    assert.ok(plan.records.some((r) => r.privateNote.includes(REPORT_PRIVATE_MARKER)), 'private notes exist so filtering is meaningful')
    const selected = world.calls.reads.filter((r) => ['learning_records', 'learning_work', 'family_learning_updates', 'daily_feed_entries'].includes(r.table)).map((r) => r.cols).join(',')
    assert.ok(!/private_note|student_feedback|family_update\b/.test(selected))

    // Schedule summaries: this week is clean; next week has a guide double-booking and a class with nothing.
    const activeClasses = classRows.map((c) => ({ id: c.id, name: c.name }))
    const guideNames = new Map(world.tables.staff_members.map((s) => [s.id, s.name]))
    const weekOf = async (from) => {
      const range = report.resolveScheduleRange({ from, to: report.resolveScheduleRange({ from }, timeZone, now).to }, timeZone, now)
      const { sessions, failed } = await report.loadScheduleSessions(admin, { schoolId, range, restrictToClassIds: null })
      assert.equal(failed, false)
      const agg = report.aggregateSchedule(sessions, range, timeZone, guideNames)
      return { agg, conflicts: report.detectConflicts(agg.live), gaps: report.findScheduleGaps(activeClasses, agg.live) }
    }
    const thisWeek = await weekOf(plan.monday)
    assert.equal(thisWeek.conflicts.length, 0)
    assert.equal(thisWeek.gaps.length, 0)
    assert.equal(thisWeek.agg.totals.sessions, 8)
    const nextMonday = new Date(Date.parse(`${plan.monday}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10)
    const nextWeek = await weekOf(nextMonday)
    assert.ok(nextWeek.conflicts.length >= 1, 'next week must contain a double-booking')
    assert.ok(nextWeek.conflicts.every((c) => c.kind === 'guide'))
    assert.deepEqual(nextWeek.gaps.map((g) => g.className), ['Maker Studio'])
    assert.equal(nextWeek.agg.totals.sessions, 7)
    assert.ok(nextWeek.agg.totals.scheduledHours > 0)

    // Past weeks are completed sessions with hours for payroll.
    const hours = await libs.staffHours.getStaffWeeklyHours(admin, schoolId)
    assert.ok(hours.staff.length >= 1)
    assert.ok(hours.staff.every((s) => ['Priya Raman', 'Marcus Bell'].includes(s.name) && s.hours > 0), JSON.stringify(hours))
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
  assert.equal(a.schoolId, demoId('school:sunflower'))
  const later = buildDemoPlan(new Date('2026-12-30T15:00:00Z'))
  assert.notEqual(later.monday, a.monday)
  assert.equal(later.counts.sessions, a.counts.sessions)
  assert.ok(later.sessions.some((s) => s.status === 'planned') && later.sessions.some((s) => s.status === 'completed'))
  // The planned/completed split follows the clock, and records exist only for completed sessions.
  const done = new Set(later.sessions.filter((s) => s.status === 'completed').map((s) => s.key))
  assert.ok(later.records.every((r) => done.has(r.sessionKey)))
  const ids = buildSessionRows(a, Object.fromEntries(Object.keys(ACCOUNTS).map((k) => [k, randomUUID()])), Object.fromEntries(a.sessions.map((s) => [s.key, s.nominalId])))
  assert.equal(ids.learning_records.length, a.records.length)
})
