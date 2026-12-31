// Offline tests for the copilot chat route (agent path + offline fallback)
// and the thin execute route. Real handler, agent loop, registry, context
// loader and offline fallback; mocked model, auth and database.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { z } from 'zod'
import { fakeDatabase, loadTypescript } from './helpers/load-typescript.mjs'
import {
  file,
  loadCopilotRoute,
  loadCopilotRegistry,
  loadExecuteRoute,
  mockModel,
  modelCall,
  modelText,
} from './helpers/copilot-registry.mjs'

const FAMILY = '44444444-4444-4444-8444-444444444444'
const FOREIGN_FAMILY = '55555555-5555-4555-8555-555555555555'

const operator = { id: 'op-1', app_metadata: { role: 'operator' } }

/** Fake admin: reads go to the in-memory tables; every write attempt is recorded. */
function makeAdmin(extra = {}) {
  const db = fakeDatabase({
    schools: [{ id: 'ours', name: 'Maple Studio', currency: 'USD', time_zone: 'UTC' }],
    families: [
      { id: FAMILY, school_id: 'ours', status: 'active', name: 'Stone Family', email: 'stone@test.org' },
      { id: FOREIGN_FAMILY, school_id: 'theirs', status: 'active', name: 'Other', email: 'other@test.org' },
    ],
    school_classes: [],
    curriculum_plans: [],
    invoices: [],
    learning_sessions: [],
    staff_members: [],
    ...extra,
  })
  const writes = []
  return {
    writes,
    from(table) {
      const q = db.from(table)
      q.gte = () => q
      q.lt = () => q
      q.insert = (row) => {
        writes.push({ table, row })
        return { select: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }
      }
      return q
    },
  }
}

const post = (route, body) =>
  route.POST(new Request('https://test.invalid/api/ai/copilot', { method: 'POST', body: JSON.stringify(body) }))

async function withWarnings(fn) {
  const warnings = []
  const original = console.warn
  console.warn = (...args) => warnings.push(args.join(' '))
  try {
    return await fn(warnings)
  } finally {
    console.warn = original
  }
}

async function withEnv(name, value, fn) {
  const previous = process.env[name]
  if (value === undefined) delete process.env[name]
  else process.env[name] = value
  try {
    return await fn()
  } finally {
    if (previous === undefined) delete process.env[name]
    else process.env[name] = previous
  }
}

// ---------------------------------------------------------------------------
// Chat route
// ---------------------------------------------------------------------------

test('401 when signed out and 403 for other roles', async () => {
  const anon = loadCopilotRoute({ user: null, admin: makeAdmin() })
  assert.equal((await post(anon, { message: 'hi' })).status, 401)
  const parent = loadCopilotRoute({ user: { id: 'p' }, role: 'parent', admin: makeAdmin() })
  assert.equal((await post(parent, { message: 'hi' })).status, 403)
})

test('400 for an empty message', async () => {
  const route = loadCopilotRoute({ admin: makeAdmin(), user: operator })
  const res = await post(route, { message: '   ' })
  assert.equal(res.status, 400)
  assert.equal(route.spy.agentCalls.length, 0)
})

test('no active school returns the same 200 reply and never calls the agent', async () => {
  const route = loadCopilotRoute({ admin: makeAdmin(), user: operator, schoolId: null, model: mockModel([modelText('x')]) })
  const res = await post(route, { message: 'hello' })
  assert.equal(res.status, 200)
  assert.match(res.body.reply, /No active school was found/)
  assert.equal(route.spy.agentCalls.length, 0)
})

test('operator conversational question returns a reply only', async () => {
  const admin = makeAdmin()
  const model = mockModel([modelText('We have one active family right now.')])
  const route = loadCopilotRoute({ admin, user: operator, model })
  const res = await post(route, { message: 'How many families do we have?', history: [{ role: 'user', content: 'hi' }] })
  assert.equal(res.status, 200)
  assert.equal(res.body.reply, 'We have one active family right now.')
  assert.equal(res.body.actionCard, undefined)
  assert.equal(res.body.imageUrl, undefined)
  assert.deepEqual(admin.writes, [])
  // Identity comes from the session, never from the model or the body.
  assert.equal(route.spy.ctxs[0].schoolId, 'ours')
  assert.equal(route.spy.ctxs[0].role, 'operator')
  assert.equal(route.spy.ctxs[0].userId, 'op-1')
})

test('invoice request with a known family returns a card and writes nothing', async () => {
  const admin = makeAdmin()
  const model = mockModel([modelCall('draft_invoices', { familyId: FAMILY, baseTuition: 500, title: 'Monthly Tuition' })])
  const route = loadCopilotRoute({ admin, user: operator, model })
  const res = await post(route, { message: 'Invoice the Stone family 500' })
  assert.equal(res.status, 200)
  assert.equal(res.body.actionCard.type, 'draft_invoices')
  assert.equal(res.body.actionCard.payload.familyId, FAMILY)
  assert.ok(res.body.reply.length > 0)
  assert.deepEqual(admin.writes, [])
})

test('invoice for a family outside the school gets no card', async () => {
  const admin = makeAdmin()
  const model = mockModel([modelCall('draft_invoices', { familyId: FOREIGN_FAMILY, baseTuition: 500 })])
  const route = loadCopilotRoute({ admin, user: operator, model })
  const res = await post(route, { message: 'Invoice them' })
  assert.equal(res.body.actionCard, undefined)
  assert.deepEqual(admin.writes, [])
})

test('payroll read tool card surfaces as actionCard', async () => {
  const model = mockModel([modelCall('summarize_payroll_hours', {}), modelText('')])
  const route = loadCopilotRoute({ admin: makeAdmin(), user: operator, model })
  const res = await post(route, { message: 'Show payroll hours' })
  assert.equal(res.status, 200)
  assert.equal(res.body.actionCard.type, 'summarize_payroll_hours')
  assert.ok(res.body.reply.length > 0)
})

test('teacher cannot trigger an operator write tool', async () => {
  const teacher = { id: 'teacher-1', app_metadata: { role: 'teacher_guide' } }
  const admin = makeAdmin()
  const model = mockModel([modelCall('draft_invoices', { familyId: FAMILY, baseTuition: 500 }), modelText('An operator can do that.')])
  const route = loadCopilotRoute({
    admin, user: teacher, role: 'teacher_guide',
    teacherWorkspace: async () => ({ schoolId: 'ours', classes: [] }),
    model,
  })
  const res = await post(route, { message: 'Invoice the Stone family' })
  assert.equal(res.status, 200)
  assert.equal(res.body.actionCard, undefined)
  const offered = model.recorded[0].tools.map((t) => t.name)
  assert.ok(!offered.includes('draft_invoices'))
  assert.ok(!offered.includes('quick_enroll'))
  assert.deepEqual(admin.writes, [])
})

test('model failure falls back to the offline path with the same response shape and no leaked detail', async () => {
  const route = loadCopilotRoute({ admin: makeAdmin(), user: operator, model: mockModel([modelText('unused')]) })
  route.spy.agentThrows = new Error('provider said key=SECRET-KEY-123 for message hello')
  await withWarnings(async (warnings) => {
    const res = await post(route, { message: 'Who are you?' })
    assert.equal(res.status, 200)
    assert.equal(typeof res.body.reply, 'string')
    assert.ok(res.body.reply.length > 0)
    assert.equal(res.body.actionCard, undefined)
    assert.ok(warnings.some((w) => /offline fallback: agent_error/.test(w)))
    assert.ok(!warnings.join('\n').includes('SECRET-KEY-123'))
    assert.ok(!warnings.join('\n').includes('Who are you'))
  })
})

test('no model configured uses the offline path, including offline action cards', async () => {
  const route = loadCopilotRoute({ admin: makeAdmin(), user: operator, model: null })
  await withWarnings(async (warnings) => {
    const res = await post(route, { message: 'Draft form template for field trip waiver' })
    assert.equal(res.body.actionCard.type, 'draft_form_template')
    assert.ok(warnings.some((w) => /offline fallback: no_model/.test(w)))
  })
  assert.equal(route.spy.agentCalls.length, 0)
})

test('COPILOT_AGENT_DISABLED=1 forces the offline path even with a model', async () => {
  const model = mockModel([modelText('agent reply')])
  const route = loadCopilotRoute({ admin: makeAdmin(), user: operator, model })
  await withWarnings(async (warnings) => {
    await withEnv('COPILOT_AGENT_DISABLED', '1', async () => {
      const res = await post(route, { message: 'Who are you?' })
      assert.notEqual(res.body.reply, 'agent reply')
      assert.ok(warnings.some((w) => /offline fallback: agent_disabled/.test(w)))
    })
  })
  assert.equal(model.recorded.length, 0)
  assert.equal(route.spy.agentCalls.length, 0)
})

test('offline missing-forms reuses the read tool', async () => {
  const route = loadCopilotRoute({
    admin: makeAdmin({ students: [{ id: 's1', school_id: 'ours', status: 'active', first_name: 'Ada', last_name: 'L', parent_email: 'a@x.org' }], forms: [] }),
    user: operator,
    model: null,
  })
  await withWarnings(async () => {
    const res = await post(route, { message: 'Who is missing forms?' })
    assert.equal(res.status, 200)
    assert.ok(res.body.reply.length > 0)
  })
})

// ---------------------------------------------------------------------------
// Execute route
// ---------------------------------------------------------------------------

const { defineTool } = loadTypescript(file('src/lib/copilot/registry/define-tool.ts'))
const { createRegistry } = loadTypescript(file('src/lib/copilot/registry/registry.ts'))

function stubRegistry() {
  const seen = []
  const mk = (name, roles, run, kind = 'write') =>
    defineTool({
      name,
      description: name,
      input: z.object({}),
      roles,
      risk: kind === 'read' ? 'read' : 'high',
      kind,
      ...(kind === 'write' ? { preview: () => undefined } : {}),
      run: async (payload, ctx) => {
        seen.push({ name, payload, ctx })
        return run(payload, ctx)
      },
    })
  const registry = createRegistry([
    mk('op_write', ['operator'], () => ({ ok: true, message: 'done', href: '/x', label: 'Open', entity: { id: 1 } })),
    mk('shared_write', ['operator', 'teacher_guide'], () => ({ ok: true, message: 'shared' })),
    mk('fails', ['operator'], () => ({ ok: false, status: 403, error: 'Nope.' })),
    mk('fails_no_status', ['operator'], () => ({ ok: false, error: 'Bad input.' })),
    mk('throws', ['operator'], () => { throw new Error('db exploded') }),
    mk('reader', ['operator'], () => ({ ok: true }), 'read'),
    mk('summarize_payroll_hours', ['operator'], () => assert.fail('payroll tool must not run on confirm'), 'read'),
  ])
  return { registry, seen }
}

const exec = (route, body) => route.POST({ json: async () => body })
const silently = async (fn) => {
  const original = console.error
  console.error = () => {}
  try { return await fn() } finally { console.error = original }
}

test('execute: 401, 403 and 404 gates', async () => {
  const { registry } = stubRegistry()
  assert.equal((await exec(loadExecuteRoute({ registry, admin: {}, authUser: null }), { actionId: 'op_write' })).status, 401)
  assert.equal((await exec(loadExecuteRoute({ registry, admin: {}, role: 'parent' }), { actionId: 'op_write' })).status, 403)
  const none = await exec(loadExecuteRoute({ registry, admin: {}, schoolId: null }), { actionId: 'op_write' })
  assert.equal(none.status, 404)
  assert.equal(none.body.error, 'No active school found.')
})

test('execute: unknown action and read tools are rejected with 400', async () => {
  const { registry, seen } = stubRegistry()
  const route = loadExecuteRoute({ registry, admin: {} })
  const unknown = await exec(route, { actionId: 'nope' })
  assert.equal(unknown.status, 400)
  assert.equal(unknown.body.error, 'Unknown action: nope')
  assert.equal((await exec(route, { actionId: 'reader' })).status, 400)
  assert.equal((await exec(route, {})).status, 400)
  assert.equal(seen.length, 0)
})

test('execute: teacher is refused operator tools but can run shared ones', async () => {
  const { registry, seen } = stubRegistry()
  const route = loadExecuteRoute({ registry, admin: {}, role: 'teacher_guide' })
  const denied = await exec(route, { actionId: 'op_write', payload: {} })
  assert.equal(denied.status, 403)
  assert.equal(denied.body.error, 'That action is available to school operators.')
  assert.equal(seen.length, 0)
  assert.equal((await exec(route, { actionId: 'shared_write', payload: {} })).status, 200)
})

test('execute: ok:false maps to its status and error; missing status defaults to 400', async () => {
  const { registry } = stubRegistry()
  const route = loadExecuteRoute({ registry, admin: {} })
  const a = await exec(route, { actionId: 'fails' })
  assert.deepEqual([a.status, a.body], [403, { error: 'Nope.' }])
  const b = await exec(route, { actionId: 'fails_no_status' })
  assert.deepEqual([b.status, b.body], [400, { error: 'Bad input.' }])
})

test('execute: a throwing tool becomes 500 with the message', async () => {
  const { registry } = stubRegistry()
  const res = await silently(() => exec(loadExecuteRoute({ registry, admin: {} }), { actionId: 'throws' }))
  assert.deepEqual([res.status, res.body], [500, { error: 'db exploded' }])
})

test('execute: success body is the tool result as-is; actionId aliases and payload pass through', async () => {
  const { registry, seen } = stubRegistry()
  const route = loadExecuteRoute({ registry, admin: {} })
  const payload = { amount: 12, nested: { a: [1, 2] }, schoolId: 'theirs' }
  const res = await exec(route, { type: 'op_write', payload })
  assert.deepEqual([res.status, res.body], [200, { ok: true, message: 'done', href: '/x', label: 'Open', entity: { id: 1 } }])
  assert.deepEqual(seen[0].payload, payload)
  const viaId = await exec(route, { id: 'op_write' })
  assert.equal(viaId.status, 200)
  assert.deepEqual(seen[1].payload, {})
})

test('execute: school, user and role come from the session, not the payload', async () => {
  const { registry, seen } = stubRegistry()
  const route = loadExecuteRoute({ registry, admin: { marker: 1 }, schoolId: 'ours', user: { id: 'actor' } })
  await exec(route, { actionId: 'op_write', payload: { schoolId: 'theirs', userId: 'evil', role: 'operator' } })
  const { ctx } = seen[0]
  assert.equal(ctx.schoolId, 'ours')
  assert.equal(ctx.userId, 'actor')
  assert.equal(ctx.role, 'operator')
  assert.equal(ctx.admin.marker, 1)
})

test('execute: payroll confirm keeps the old export link without running the tool', async () => {
  const { registry, seen } = stubRegistry()
  const res = await exec(loadExecuteRoute({ registry, admin: {} }), { actionId: 'summarize_payroll_hours', payload: {} })
  assert.deepEqual([res.status, res.body], [200, {
    ok: true,
    message: 'Opening the staff payroll export.',
    href: '/staff',
    label: 'Open Payroll Export →',
  }])
  assert.equal(seen.length, 0)
  const teacher = await exec(loadExecuteRoute({ registry, admin: {}, role: 'teacher_guide' }), { actionId: 'summarize_payroll_hours' })
  assert.equal(teacher.status, 403)
})

test('execute with the real registry: a foreign schoolId in the payload cannot redirect the write', async () => {
  const admin = makeAdmin()
  const route = loadExecuteRoute({ admin, schoolId: 'ours' })
  const ok = await exec(route, { actionId: 'draft_invoices', payload: { familyId: FAMILY, amount: 100, schoolId: 'theirs', school_id: 'theirs' } })
  assert.equal(ok.status, 200)
  assert.equal(admin.writes[0].table, 'invoices')
  assert.equal(admin.writes[0].row.school_id, 'ours')
  // A family from another school is refused even when the payload claims that school.
  const before = admin.writes.length
  const foreign = await exec(route, { actionId: 'draft_invoices', payload: { familyId: FOREIGN_FAMILY, amount: 100, schoolId: 'theirs' } })
  assert.equal(foreign.status, 403)
  assert.equal(admin.writes.length, before)
})

test('every registered action id the UI can confirm resolves in the default registry', () => {
  const { createDefaultRegistry } = loadCopilotRegistry()
  const registry = createDefaultRegistry()
  for (const id of ['draft_invoices', 'quick_enroll', 'draft_form_template', 'setup_school_suite']) {
    assert.equal(registry.get(id)?.kind, 'write', id)
  }
  const names = registry.list().map((t) => t.name)
  for (const removed of ['schedule_session', 'setup_curriculum', 'list_activities', 'list_curriculum_plans', 'summarize_schedule']) {
    assert.equal(registry.get(removed), undefined, `${removed} was removed`)
  }
  for (const required of ['draft_invoices', 'quick_enroll', 'draft_form_template', 'setup_school_suite', 'summarize_payroll_hours', 'query_state', 'missing_forms', 'generate_image', 'find_student_or_family', 'list_classes', 'get_child_report']) {
    assert.ok(names.includes(required), `registry is missing ${required}`)
  }
  assert.equal(new Set(names).size, names.length, 'tool names are unique')
})
