import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const require = createRequire(import.meta.url)
const zod = require('zod')
const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))

const billing = loadTypescript(file('src/lib/billing.ts'))
const formTemplates = loadTypescript(file('src/lib/form-templates.ts'))
const familyBillingProfile = loadTypescript(file('src/lib/family-billing-profile.ts'), { '@/lib/billing': billing })
const families = loadTypescript(file('src/lib/families.ts'))
const enrollment = loadTypescript(file('src/lib/copilot/enrollment.ts'), { '@/lib/families': families })
const tools = loadTypescript(file('src/lib/copilot/tools.ts'), {
  '@/lib/invoice-coverage': loadTypescript(file('src/lib/invoice-coverage.ts')),
  '@/lib/recurring-billing': loadTypescript(file('src/lib/recurring-billing.ts')),
  '@/lib/billing': billing,
  './enrollment': enrollment,
  '@/lib/form-templates': formTemplates,
  '@/lib/family-billing-profile': familyBillingProfile,
})
const curriculum = loadTypescript(file('src/lib/curriculum.ts'))
const workflow = loadTypescript(file('src/lib/learning-workflow.ts'), { './curriculum': curriculum })
const { defineTool } = loadTypescript(file('src/lib/copilot/registry/define-tool.ts'))
const { createRegistry } = loadTypescript(file('src/lib/copilot/registry/registry.ts'))
const result = loadTypescript(file('src/lib/copilot/registry/tools/result.ts'))

const sanitizeLib = loadTypescript(file('src/lib/copilot/sanitize.ts'))
const lookupLib = loadTypescript(file('src/lib/copilot/lookup.ts'), { '@/lib/copilot/sanitize': sanitizeLib })
const configureLib = loadTypescript(file('src/lib/copilot/configure.ts'), { '@/lib/copilot/lookup': lookupLib, '@/lib/curriculum': curriculum })
// Fixed clock so the future-dated sessions below stay valid.
configureLib.clock.now = () => new Date('2029-12-01T12:00:00Z')

const state = { workspace: null, tzCalls: [] }
const deps = {
  '@/lib/copilot/configure': configureLib,
  '@/lib/copilot/lookup': lookupLib,
  zod,
  '../define-tool': { defineTool },
  './result': result,
  '@/lib/copilot/tools': tools,
  '@/lib/copilot/enrollment': enrollment,
  '@/lib/curriculum': curriculum,
  '@/lib/learning-workflow': workflow,
  '@/lib/school-week': {
    getSchoolTimeZone: async (_admin, schoolId) => (state.tzCalls.push(schoolId), 'America/New_York'),
  },
  '@/lib/portal-server': { getTeacherWorkspace: async () => state.workspace },
}
const dir = 'src/lib/copilot/registry/tools/'
const { draftInvoicesTool } = loadTypescript(file(dir + 'draft-invoices.ts'), deps)
const { quickEnrollTool } = loadTypescript(file(dir + 'quick-enroll.ts'), deps)
const { scheduleSessionTool } = loadTypescript(file(dir + 'schedule-session.ts'), deps)
const registry = createRegistry([draftInvoicesTool, quickEnrollTool, scheduleSessionTool])

const FAM = '11111111-1111-4111-8111-111111111111'
const OTHER_FAM = '22222222-2222-4222-8222-222222222222'
const CLASS = '33333333-3333-4333-8333-333333333333'
const OTHER_CLASS = '44444444-4444-4444-8444-444444444444'
const ACT = '55555555-5555-4555-8555-555555555555'
const STU = '66666666-6666-4666-8666-666666666666'
const GUIDE = '77777777-7777-4777-8777-777777777777'
const PLAN = '99999999-9999-4999-8999-999999999999'

// Fake admin that records every query (table, filters, insert rows, rpc args).
function fakeAdmin(tables, opts = {}) {
  const log = []
  const admin = {
    log,
    from(table) {
      const entry = { table, eq: {}, insert: null }
      log.push(entry)
      const q = {
        select: () => q,
        insert: (row) => ((entry.insert = row), q),
        eq: (k, v) => ((entry.eq[k] = v), q),
        in: (k, v) => ((entry.in = { ...entry.in, [k]: v }), q),
        maybeSingle: () => ((entry.single = true), q),
        then: (resolve) => {
          if (entry.insert) {
            const err = opts.insertError?.[table]
            return Promise.resolve(resolve({ data: err ? null : { id: `new-${table}`, ...entry.insert }, error: err || null }))
          }
          const rows = (tables[table] || []).filter((r) => Object.entries(entry.eq).every(([k, v]) => r[k] === v) && Object.entries(entry.in || {}).every(([k, v]) => v.includes(r[k])))
          return Promise.resolve(resolve({ data: entry.single ? rows[0] || null : rows, error: null }))
        },
      }
      return q
    },
    rpc(name, args) {
      log.push({ rpc: name, args })
      return Promise.resolve(opts.rpc ? opts.rpc(args) : { data: { id: 'sess-1' }, error: null })
    },
  }
  return admin
}

function school(over = {}) {
  return {
    schoolId: 'school-1',
    schoolName: 'Acorn',
    currency: 'USD',
    timeZone: 'America/New_York',
    families: [{ id: FAM, name: 'Smith Family', email: 'S@x.com', notes: null }],
    activeClasses: [{ id: CLASS, name: 'Oaks', studentIds: [STU], guideIds: [GUIDE] }],
    curriculumPlans: [],
    invoicesCount: 0,
    unpaidInvoicesCount: 0,
    unpaidTotal: 0,
    ...over,
  }
}
function ctxFor(role, admin, schoolOver) {
  return { user: { id: 'u1' }, role, userId: 'u1', schoolId: 'school-1', admin, school: school(schoolOver) }
}
const tables = {
  families: [
    { id: FAM, school_id: 'school-1', status: 'active', email: 'S@x.com' },
    { id: OTHER_FAM, school_id: 'school-2', status: 'active', email: 'o@x.com' },
    { id: '88888888-8888-4888-8888-888888888888', school_id: 'school-1', status: 'active', email: 'known@x.com' },
  ],
  school_classes: [
    {
      id: CLASS, school_id: 'school-1', archived: false, student_ids: [STU], guide_ids: [GUIDE],
      assignments: [{ plan_id: PLAN, approach: 'together', overrides: [], snapshot: { title: 'Science Plan', units: [{ title: 'Water' }] } }],
    },
    { id: OTHER_CLASS, school_id: 'school-2', archived: false, student_ids: [], guide_ids: [] },
  ],
  learning_activities: [{ id: ACT, school_id: 'school-1', plan_id: PLAN, unit_index: 0, unit_title: 'Water', title: 'Rain Gauge', archived: false }],
  staff_members: [{ id: GUIDE, school_id: 'school-1', name: 'Ms Khan' }],
}
function assertScoped(log) {
  for (const q of log) {
    if (q.rpc) {
      assert.equal(q.args.p_school, 'school-1')
      continue
    }
    assert.equal(q.eq.school_id ?? q.insert?.school_id, 'school-1', `${q.table} must be school scoped`)
  }
}

// ---- role gates ----
test('teachers see only schedule_session', () => {
  assert.deepEqual(registry.forRole('teacher_guide').map((t) => t.name), ['schedule_session'])
  assert.deepEqual(registry.forRole('operator').map((t) => t.name).sort(), ['draft_invoices', 'quick_enroll', 'schedule_session'])
})

test('tool metadata', () => {
  for (const t of [draftInvoicesTool, quickEnrollTool, scheduleSessionTool]) assert.equal(t.kind, 'write')
  assert.equal(draftInvoicesTool.risk, 'high')
  assert.equal(quickEnrollTool.risk, 'low')
  assert.equal(scheduleSessionTool.risk, 'low')
})

// ---- schemas ----
test('schemas accept valid and reject invalid input; no identity fields', () => {
  assert.equal(draftInvoicesTool.input.safeParse({ familyId: FAM, baseTuition: 900 }).success, true)
  assert.equal(draftInvoicesTool.input.safeParse({ baseTuition: 900 }).success, false)
  assert.equal(draftInvoicesTool.input.safeParse({ familyId: FAM, discountType: 'bogus' }).success, false)
  assert.equal(draftInvoicesTool.input.safeParse({ familyId: FAM, discountPercent: 101 }).success, false)
  assert.equal(quickEnrollTool.input.safeParse({ firstName: 'Ada', lastName: 'Lovelace', parentEmail: 'a@b.com' }).success, true)
  assert.equal(quickEnrollTool.input.safeParse({ firstName: 'Ada' }).success, false)
  const sched = { classId: CLASS, activityId: ACT, startsAt: '2030-01-07T09:00:00Z' }
  assert.equal(scheduleSessionTool.input.safeParse(sched).success, true)
  assert.equal(scheduleSessionTool.input.safeParse({ ...sched, durationMinutes: 0 }).success, false)
  assert.equal(scheduleSessionTool.input.safeParse({ ...sched, durationMinutes: 1441 }).success, false)
  assert.equal(scheduleSessionTool.input.safeParse({ classId: CLASS }).success, false)
  for (const t of [draftInvoicesTool, quickEnrollTool, scheduleSessionTool]) {
    assert.ok(!('schoolId' in t.input.shape) && !('userId' in t.input.shape))
  }
})

// ---- draft_invoices ----
test('draft_invoices preview matches the existing builder', () => {
  const ctx = ctxFor('operator', fakeAdmin(tables))
  const input = { familyId: FAM, baseTuition: 1000, title: 'March' }
  const expected = tools.buildDraftInvoicesCard({ ...input, period: 'monthly' }, ctx.school)
  const card = draftInvoicesTool.preview(input, ctx)
  assert.deepEqual(card, expected)
  assert.equal(card.id, 'draft_invoices')
  assert.equal(card.payload.familyId, FAM)
  assert.equal(card.payload.amount, 1000)
})

test('draft_invoices preview refuses unknown family and missing amount', () => {
  const ctx = ctxFor('operator', fakeAdmin(tables))
  const r1 = draftInvoicesTool.preview({ familyId: OTHER_FAM, baseTuition: 100 }, ctx)
  assert.match(r1.reply, /Which active family/)
  assert.equal(r1.type, undefined)
  const r2 = draftInvoicesTool.preview({ familyId: FAM }, ctx)
  assert.match(r2.reply, /base tuition/i)
})

test('draft_invoices run inserts a scoped invoice', async () => {
  const admin = fakeAdmin(tables)
  const ctx = ctxFor('operator', admin)
  const payload = draftInvoicesTool.preview({ familyId: FAM, baseTuition: 500 }, ctx).payload
  const res = await draftInvoicesTool.run(payload, ctx)
  assert.equal(res.ok, true)
  assert.equal(res.href, '/billing')
  assert.match(res.message, /\$500\.00 sent to s@x\.com/)
  const insert = admin.log.find((q) => q.table === 'invoices').insert
  assert.equal(insert.school_id, 'school-1')
  assert.equal(insert.family_id, FAM)
  assert.equal(insert.parent_email, 's@x.com')
  assert.equal(insert.status, 'sent')
  assertScoped(admin.log)
})

test('draft_invoices run rejects other-school family, bad id, teacher, db error', async () => {
  const admin = fakeAdmin(tables)
  const ctx = ctxFor('operator', admin)
  assert.deepEqual(await draftInvoicesTool.run({ familyId: OTHER_FAM, amount: 5 }, ctx), { ok: false, status: 403, error: 'Choose an active family in this school.' })
  assert.equal(admin.log.some((q) => q.insert), false)
  assert.equal((await draftInvoicesTool.run({ familyId: 'nope' }, ctx)).status, 400)
  assert.equal((await draftInvoicesTool.run({}, ctx)).status, 400)
  assert.equal((await draftInvoicesTool.run({ familyId: FAM }, ctxFor('teacher_guide', fakeAdmin(tables)))).status, 403)
  const failing = fakeAdmin(tables, { insertError: { invoices: { message: 'boom' } } })
  await assert.rejects(() => draftInvoicesTool.run({ familyId: FAM, amount: 5 }, ctxFor('operator', failing)), /Failed to issue invoice: boom/)
  assertScoped(admin.log)
})

// ---- quick_enroll ----
test('quick_enroll preview matches builder and refuses bad names/email', () => {
  const ctx = ctxFor('operator', fakeAdmin(tables))
  const input = { firstName: 'Ada', lastName: 'Lovelace', parentEmail: 'Mom@Home.com', gradeLevel: 'Grade 3' }
  const card = quickEnrollTool.preview(input, ctx)
  assert.deepEqual(card, tools.buildEnrollStudentCard(input))
  assert.equal(card.id, 'quick_enroll')
  assert.equal(card.payload.parentEmail, 'mom@home.com')
  for (const bad of [
    { firstName: 'New', lastName: 'Student', parentEmail: 'a@b.com' },
    { firstName: 'Ada', lastName: '', parentEmail: 'a@b.com' },
    { firstName: 'Ada', lastName: 'L', parentEmail: 'a@example.com' },
    { firstName: 'Ada', lastName: 'L', parentEmail: 'not-an-email' },
  ]) {
    const r = quickEnrollTool.preview(bad, ctx)
    assert.match(r.reply, /first and last name and a valid parent/)
  }
})

test('quick_enroll run creates family and student, scoped', async () => {
  const admin = fakeAdmin(tables)
  const ctx = ctxFor('operator', admin)
  const payload = quickEnrollTool.preview({ firstName: 'Ada', lastName: 'Lovelace', parentEmail: 'new@home.com' }, ctx).payload
  const res = await quickEnrollTool.run(payload, ctx)
  assert.equal(res.ok, true)
  assert.equal(res.href, '/families')
  assert.match(res.message, /Ada Lovelace enrolled into Lovelace Family/)
  const fam = admin.log.find((q) => q.table === 'families' && q.insert)
  assert.equal(fam.insert.school_id, 'school-1')
  const stu = admin.log.find((q) => q.table === 'students')
  assert.equal(stu.insert.school_id, 'school-1')
  assert.equal(stu.insert.family_id, 'new-families')
  assert.equal(stu.insert.admission_status, 'admitted')
  assertScoped(admin.log)
})

test('quick_enroll run reuses an existing family and rejects bad payloads', async () => {
  const admin = fakeAdmin(tables)
  const ctx = ctxFor('operator', admin)
  const res = await quickEnrollTool.run({ firstName: 'Ada', lastName: 'Lovelace', parentEmail: 'known@x.com' }, ctx)
  assert.equal(res.ok, true)
  assert.equal(admin.log.some((q) => q.table === 'families' && q.insert), false)
  assert.equal(admin.log.find((q) => q.table === 'students').insert.family_id, '88888888-8888-4888-8888-888888888888')
  assert.equal((await quickEnrollTool.run({ firstName: 'Ada' }, ctx)).status, 400)
  assert.equal((await quickEnrollTool.run({ firstName: 'Ada', lastName: 'L', parentEmail: 'a@b.com' }, ctxFor('teacher_guide', admin))).status, 403)
  assertScoped(admin.log)
})

// ---- schedule_session ----
const sched = { classId: CLASS, activityId: ACT, startsAt: '2030-01-07T09:00:00Z', durationMinutes: 45, notes: 'bring paint' }

test('schedule_session preview shows names and the school-zone time, payload is UTC', async () => {
  const ctx = ctxFor('operator', fakeAdmin(tables))
  const card = await scheduleSessionTool.preview(sched, ctx)
  assert.equal(card.id, 'schedule_session')
  assert.equal(card.payload.startsAt, '2030-01-07T09:00:00.000Z')
  assert.equal(card.payload.endsAt, '2030-01-07T09:45:00.000Z')
  assert.equal(card.payload.classId, CLASS)
  assert.equal(card.payload.activityId, ACT)
  const text = JSON.stringify(card.breakdown)
  assert.match(text, /Oaks/)
  assert.match(text, /Rain Gauge/)
  assert.match(text, /Ms Khan/)
  assert.match(text, /4:00 AM EST/)
  assert.doesNotMatch(text, new RegExp(`${ACT}|${CLASS}|${GUIDE}`))
})

test('schedule_session preview refusals', async () => {
  const ctx = ctxFor('operator', fakeAdmin(tables))
  const ask = /Open the Calendar/
  assert.match((await scheduleSessionTool.preview({ ...sched, classId: OTHER_CLASS }, ctx)).reply, ask)
  assert.match((await scheduleSessionTool.preview({ ...sched, activityId: 'not-a-uuid' }, ctx)).reply, ask)
  assert.match((await scheduleSessionTool.preview({ ...sched, startsAt: 'next tuesday-ish' }, ctx)).reply, /could not read that start time/)
  assert.match((await scheduleSessionTool.preview({ ...sched, durationMinutes: 2000 }, ctx)).reply, /between 1 and 1440/)
  const teacher = ctxFor('teacher_guide', fakeAdmin(tables), { activeClasses: [] })
  assert.match((await scheduleSessionTool.preview(sched, teacher)).reply, /assign you to a class/)
})

test('schedule_session run (operator) saves via rpc, scoped', async () => {
  const admin = fakeAdmin(tables)
  const ctx = ctxFor('operator', admin)
  state.tzCalls.length = 0
  const payload = (await scheduleSessionTool.preview(sched, ctx)).payload
  const res = await scheduleSessionTool.run(payload, ctx)
  assert.equal(res.ok, true)
  assert.equal(res.href, '/sessions')
  assert.deepEqual(res.session, { id: 'sess-1' })
  const rpc = admin.log.find((q) => q.rpc === 'save_learning_session')
  assert.equal(rpc.args.p_actor, 'u1')
  assert.equal(rpc.args.p_data.class_id, CLASS)
  assert.deepEqual(rpc.args.p_data.student_ids, [STU])
  assert.deepEqual(state.tzCalls, ['school-1'])
  assertScoped(admin.log)
})

test('schedule_session run rejects class from another school before rpc', async () => {
  const admin = fakeAdmin(tables)
  const res = await scheduleSessionTool.run({ ...sched, classId: OTHER_CLASS, endsAt: '2030-01-07T10:00:00Z' }, ctxFor('operator', admin))
  assert.deepEqual(res, { ok: false, status: 403, error: 'Choose an active class you manage.' })
  assert.equal(admin.log.some((q) => q.rpc), false)
  assertScoped(admin.log)
})

test('schedule_session run validation failures', async () => {
  const ctx = ctxFor('operator', fakeAdmin(tables))
  assert.equal((await scheduleSessionTool.run({ classId: 'x', activityId: ACT }, ctx)).status, 400)
  assert.equal((await scheduleSessionTool.run({ ...sched, startsAt: 'garbage' }, ctx)).status, 400)
  assert.equal((await scheduleSessionTool.run({ ...sched, durationMinutes: 5000 }, ctx)).status, 400)
  // endsAt before start -> validateSession throws -> 400
  assert.equal((await scheduleSessionTool.run({ ...sched, endsAt: '2029-01-01T00:00:00Z' }, ctx)).status, 400)
})

test('schedule_session run maps rpc error codes', async () => {
  const cases = [
    ['42501', 403],
    ['23P01', 409],
    ['23514', 400],
    ['XX000', 500],
  ]
  for (const [code, status] of cases) {
    const admin = fakeAdmin(tables, { rpc: () => ({ data: null, error: { code } }) })
    const res = await scheduleSessionTool.run(sched, ctxFor('operator', admin))
    assert.equal(res.ok, false)
    assert.equal(res.status, status, code)
  }
  const conflict = await scheduleSessionTool.run(sched, ctxFor('operator', fakeAdmin(tables, { rpc: () => ({ data: null, error: { code: '23P01' } }) })))
  assert.equal(conflict.error, 'A participant already has a session at this time.')
})

test('schedule_session run for teachers uses the workspace class only', async () => {
  const admin = fakeAdmin(tables)
  const ctx = ctxFor('teacher_guide', admin)
  state.workspace = { schoolId: 'school-1', classes: [{ id: CLASS, archived: false, student_ids: [STU], guide_ids: [GUIDE] }] }
  const ok = await scheduleSessionTool.run(sched, ctx)
  assert.equal(ok.ok, true)
  assert.equal(admin.log.some((q) => q.table === 'school_classes'), false, 'teachers do not query school_classes')

  // class not in the teacher's workspace
  assert.equal((await scheduleSessionTool.run({ ...sched, classId: OTHER_CLASS }, ctx)).status, 403)
  // workspace from another school
  state.workspace = { schoolId: 'school-2', classes: [{ id: CLASS, archived: false, student_ids: [], guide_ids: [] }] }
  assert.equal((await scheduleSessionTool.run(sched, ctx)).status, 403)
  // archived class
  state.workspace = { schoolId: 'school-1', classes: [{ id: CLASS, archived: true, student_ids: [], guide_ids: [] }] }
  assert.equal((await scheduleSessionTool.run(sched, ctx)).status, 403)
  state.workspace = null
})
