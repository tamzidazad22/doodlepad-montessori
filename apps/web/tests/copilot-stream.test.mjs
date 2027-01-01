// Offline tests for the streaming copilot route (/api/ai/copilot/stream):
// real stream handler, agent pieces, registry, context loader and offline
// fallback; mocked model, auth and database.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { z } from 'zod'
import { fakeDatabase, loadTypescript } from './helpers/load-typescript.mjs'
import {
  file,
  loadCopilotStreamRoute,
  mockStreamModel,
  streamText_ as textParts,
  streamToolCall,
  readSse,
} from './helpers/copilot-registry.mjs'

const FAMILY = '44444444-4444-4444-8444-444444444444'
const operator = { id: 'op-1', app_metadata: { role: 'operator' } }
const teacher = { id: 'teacher-1', app_metadata: { role: 'teacher_guide' } }
const BASE64 = 'data:image/png;base64,QUJDREVGRw=='

function makeAdmin() {
  const db = fakeDatabase({
    schools: [{ id: 'ours', name: 'Maple Studio', currency: 'USD', time_zone: 'UTC' }],
    families: [{ id: FAMILY, school_id: 'ours', status: 'active', name: 'Stone Family', email: 'stone@test.org' }],
    school_classes: [],
    curriculum_plans: [],
    invoices: [],
    learning_sessions: [],
    staff_members: [],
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

const post = (route, body, signal) =>
  route.POST(new Request('https://test.invalid/api/ai/copilot/stream', { method: 'POST', body: JSON.stringify(body), signal }))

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

const types = (chunks) => chunks.map((c) => c.type)
const textOf = (chunks) => chunks.filter((c) => c.type === 'text-delta').map((c) => c.delta).join('')
const count = (chunks, t) => chunks.filter((c) => c.type === t).length

const { defineTool } = loadTypescript(file('src/lib/copilot/registry/define-tool.ts'))
const { createRegistry } = loadTypescript(file('src/lib/copilot/registry/registry.ts'))
const mkTool = (name, roles, kind, run, extra = {}) =>
  defineTool({ name, description: name, input: z.object({}).passthrough(), roles, risk: kind === 'read' ? 'read' : 'high', kind, run, ...extra })

test('text deltas stream in order, then one reply, then a single finish', async () => {
  const model = mockStreamModel([textParts('We have ', 'one active ', 'family.')])
  const route = loadCopilotStreamRoute({ admin: makeAdmin(), user: operator, model })
  const res = await post(route, { message: 'How many families?' })
  assert.equal(res.status, 200)
  const chunks = await readSse(res)
  const deltas = chunks.filter((c) => c.type === 'text-delta').map((c) => c.delta)
  assert.deepEqual(deltas, ['We have ', 'one active ', 'family.'])
  assert.equal(types(chunks)[0], 'start')
  assert.equal(count(chunks, 'finish'), 1)
  assert.equal(types(chunks).at(-1), 'finish')
  const reply = chunks.find((c) => c.type === 'data-reply')
  assert.equal(reply.data.text, 'We have one active family.')
  assert.ok(types(chunks).indexOf('text-delta') < types(chunks).indexOf('data-reply'))
  assert.ok(!chunks.some((c) => c.type === 'data-actionCard'))
  // Identity is session-only.
  assert.equal(route.spy.builds[0].ctx.schoolId, 'ours')
  assert.equal(route.spy.builds[0].ctx.role, 'operator')
})

test('write tool proposal yields exactly one actionCard before finish and writes nothing', async () => {
  const admin = makeAdmin()
  const model = mockStreamModel([streamToolCall('draft_invoices', { familyId: FAMILY, baseTuition: 500, title: 'Monthly Tuition' })])
  const route = loadCopilotStreamRoute({ admin, user: operator, model })
  const chunks = await readSse(await post(route, { message: 'Invoice the Stone family 500' }))
  const cards = chunks.filter((c) => c.type === 'data-actionCard')
  assert.equal(cards.length, 1)
  assert.equal(cards[0].id, 'actionCard')
  assert.equal(cards[0].data.type, 'draft_invoices')
  assert.equal(cards[0].data.payload.familyId, FAMILY)
  assert.ok(types(chunks).indexOf('data-actionCard') < types(chunks).indexOf('finish'))
  assert.equal(count(chunks, 'finish'), 1)
  assert.ok(chunks.find((c) => c.type === 'data-reply').data.text.length > 0)
  assert.ok(chunks.some((c) => c.type === 'data-status' && c.transient && c.data.label === 'Preparing invoices'))
  assert.deepEqual(admin.writes, [])
  // Tool inputs and outputs are never forwarded as parts.
  assert.ok(!types(chunks).some((t) => t.startsWith('tool-')))
})

test('write tool run is never called', async () => {
  let writeRuns = 0
  const registry = createRegistry([
    mkTool('do_write', ['operator'], 'write', async () => { writeRuns++; return { ok: true } }, {
      preview: () => ({ type: 'do_write', title: 'Do it', summary: 's' }),
    }),
  ])
  const model = mockStreamModel([streamToolCall('do_write', {}, 'c1', 'Let me prepare that.')])
  const route = loadCopilotStreamRoute({ admin: makeAdmin(), user: operator, model, registry })
  const chunks = await readSse(await post(route, { message: 'do it' }))
  assert.equal(writeRuns, 0)
  assert.equal(count(chunks, 'data-actionCard'), 1)
  assert.equal(chunks.find((c) => c.type === 'data-reply').data.text, 'Let me prepare that.')
})

test('read tool card surfaces as the actionCard with a status part', async () => {
  const registry = createRegistry([
    mkTool('payroll', ['operator'], 'read', async () => ({ message: 'Payroll for this week.', card: { type: 'summarize_payroll_hours', title: 'Payroll', summary: 'Total 12h' } }), {
      modelOutput: () => 'done; card shown automatically',
    }),
  ])
  const model = mockStreamModel([streamToolCall('payroll', {}), textParts('Here is payroll.')])
  const route = loadCopilotStreamRoute({ admin: makeAdmin(), user: operator, model, registry })
  const chunks = await readSse(await post(route, { message: 'payroll?' }))
  const card = chunks.find((c) => c.type === 'data-actionCard')
  assert.equal(card.data.type, 'summarize_payroll_hours')
  assert.ok(chunks.some((c) => c.type === 'data-status' && c.data.label === 'Working on it'))
  assert.equal(count(chunks, 'finish'), 1)
})

test('image part is sent and the base64 never reaches the model or other parts', async () => {
  const registry = createRegistry([
    mkTool('picture', ['operator', 'teacher_guide'], 'read', async () => ({ summary: 'made an image', imageUrl: BASE64, caption: 'a mango' }), {
      modelOutput: (o) => o.summary,
    }),
  ])
  const model = mockStreamModel([streamToolCall('picture', {}), textParts('Here is your mango.')])
  const route = loadCopilotStreamRoute({ admin: makeAdmin(), user: operator, model, registry })
  const chunks = await readSse(await post(route, { message: 'draw a mango' }))
  const image = chunks.filter((c) => c.type === 'data-image')
  assert.equal(image.length, 1)
  assert.deepEqual(image[0].data, { url: BASE64, caption: 'a mango' })
  assert.ok(types(chunks).indexOf('data-image') < types(chunks).indexOf('finish'))
  assert.ok(!JSON.stringify(model.recorded).includes('QUJDREVGRw'))
  assert.ok(!JSON.stringify(chunks.filter((c) => c.type !== 'data-image')).includes('QUJDREVGRw'))
})

test('teacher is never offered operator tools', async () => {
  const model = mockStreamModel([textParts('Happy to help.')])
  const route = loadCopilotStreamRoute({
    admin: makeAdmin(), user: teacher, role: 'teacher_guide',
    teacherWorkspace: async () => ({ schoolId: 'ours', classes: [] }),
    model,
  })
  await readSse(await post(route, { message: 'Invoice the Stone family' }))
  const offered = model.recorded[0].tools.map((t) => t.name)
  assert.ok(!offered.includes('draft_invoices'))
  assert.ok(!offered.includes('quick_enroll'))
  assert.ok(!route.spy.builds[0].toolNames.includes('draft_invoices'))
  assert.equal(route.spy.builds[0].ctx.role, 'teacher_guide')
})

test('no model configured uses the offline fallback through the same part types', async () => {
  const route = loadCopilotStreamRoute({ admin: makeAdmin(), user: operator, model: null })
  await withWarnings(async (warnings) => {
    const chunks = await readSse(await post(route, { message: 'Draft form template for field trip waiver' }))
    assert.equal(count(chunks, 'data-actionCard'), 1)
    assert.equal(chunks.find((c) => c.type === 'data-actionCard').data.type, 'draft_form_template')
    assert.ok(chunks.find((c) => c.type === 'data-reply').data.text.length > 0)
    assert.equal(types(chunks).at(-1), 'finish')
    assert.equal(count(chunks, 'finish'), 1)
    assert.ok(warnings.some((w) => /offline fallback: no_model/.test(w)))
  })
})

test('COPILOT_AGENT_DISABLED=1 forces the offline path even with a model', async () => {
  const model = mockStreamModel([textParts('agent reply')])
  const route = loadCopilotStreamRoute({ admin: makeAdmin(), user: operator, model })
  const previous = process.env.COPILOT_AGENT_DISABLED
  process.env.COPILOT_AGENT_DISABLED = '1'
  try {
    await withWarnings(async (warnings) => {
      const chunks = await readSse(await post(route, { message: 'Who are you?' }))
      assert.notEqual(chunks.find((c) => c.type === 'data-reply').data.text, 'agent reply')
      assert.ok(warnings.some((w) => /offline fallback: agent_disabled/.test(w)))
    })
  } finally {
    if (previous === undefined) delete process.env.COPILOT_AGENT_DISABLED
    else process.env.COPILOT_AGENT_DISABLED = previous
  }
  assert.equal(model.recorded.length, 0)
})

test('error before any text falls back to offline without leaking detail', async () => {
  const model = mockStreamModel([[{ type: 'error', error: new Error('provider said key=SECRET-KEY-123 for message hello') }]])
  const route = loadCopilotStreamRoute({ admin: makeAdmin(), user: operator, model })
  await withWarnings(async (warnings) => {
    const chunks = await readSse(await post(route, { message: 'Who are you?' }))
    assert.ok(chunks.find((c) => c.type === 'data-reply').data.text.length > 0)
    assert.ok(!chunks.some((c) => c.type === 'error'))
    assert.equal(types(chunks).at(-1), 'finish')
    assert.ok(warnings.some((w) => /offline fallback: agent_error/.test(w)))
    assert.ok(!warnings.join('\n').includes('SECRET-KEY-123'))
    assert.ok(!warnings.join('\n').includes('Who are you'))
  })
})

test('error after text sends an error part and still finishes once', async () => {
  const model = mockStreamModel([[
    { type: 'text-start', id: 't1' },
    { type: 'text-delta', id: 't1', delta: 'Partial answer' },
    { type: 'error', error: new Error('boom SECRET-KEY-123') },
  ]])
  const route = loadCopilotStreamRoute({ admin: makeAdmin(), user: operator, model })
  await withWarnings(async (warnings) => {
    const chunks = await readSse(await post(route, { message: 'hello' }))
    assert.equal(textOf(chunks), 'Partial answer')
    const err = chunks.filter((c) => c.type === 'error')
    assert.equal(err.length, 1)
    assert.ok(!JSON.stringify(err).includes('SECRET-KEY-123'))
    assert.equal(count(chunks, 'finish'), 1)
    assert.equal(types(chunks).at(-1), 'finish')
    assert.ok(!chunks.some((c) => c.type === 'data-reply'))
    assert.ok(!warnings.join('\n').includes('SECRET-KEY-123'))
  })
})

test('client abort stops work: no card, no finish, no tool runs', async () => {
  const controller = new AbortController()
  let tools = 0
  const registry = createRegistry([
    mkTool('slow', ['operator'], 'read', async () => { tools++; return { summary: 'ok' } }),
    mkTool('do_write', ['operator'], 'write', async () => ({ ok: true }), { preview: () => ({ type: 'x', title: 'X' }) }),
  ])
  const model = mockStreamModel([streamToolCall('slow', {}), streamToolCall('do_write', {})])
  const route = loadCopilotStreamRoute({ admin: makeAdmin(), user: operator, model, registry })
  controller.abort()
  const chunks = await readSse(await post(route, { message: 'go' }, controller.signal))
  assert.ok(!chunks.some((c) => c.type === 'data-actionCard'))
  assert.ok(!chunks.some((c) => c.type === 'finish'))
  assert.ok(model.recorded.length <= 1)
  assert.equal(tools, 0)
})

test('401, 403, 400 and no-school mirror the JSON route', async () => {
  const anon = loadCopilotStreamRoute({ user: null, admin: makeAdmin() })
  assert.equal((await post(anon, { message: 'hi' })).status, 401)
  const parent = loadCopilotStreamRoute({ user: { id: 'p' }, role: 'parent', admin: makeAdmin() })
  assert.equal((await post(parent, { message: 'hi' })).status, 403)
  const op = loadCopilotStreamRoute({ admin: makeAdmin(), user: operator })
  assert.equal((await post(op, { message: '   ' })).status, 400)
  const model = mockStreamModel([textParts('x')])
  const none = loadCopilotStreamRoute({ admin: makeAdmin(), user: operator, schoolId: null, model })
  const res = await post(none, { message: 'hello' })
  assert.equal(res.status, 200)
  assert.match(res.body.reply, /No active school was found/)
  assert.equal(model.recorded.length, 0)
})

test('abort mid-stream stops reading and sends no card or finish', async () => {
  const controller = new AbortController()
  const { MockLanguageModelV4 } = await import('ai/test')
  const model = new MockLanguageModelV4({
    doStream: async () => ({
      stream: new ReadableStream({
        start(c) {
          c.enqueue({ type: 'stream-start', warnings: [] })
          c.enqueue({ type: 'text-start', id: 't1' })
          c.enqueue({ type: 'text-delta', id: 't1', delta: 'Starting' })
          // Never closes: only the abort can end this run.
          setTimeout(() => controller.abort(), 20)
        },
      }),
    }),
  })
  const route = loadCopilotStreamRoute({ admin: makeAdmin(), user: operator, model })
  // Hand the handler the controller's own signal. `new Request(url, { signal })` gives the request a
  // derived signal that follows the source through a weak reference (undici), so the abort can be
  // lost when the garbage collector runs first, and the never-closing model stream then hangs the
  // test. A real server's request signal is strongly held for the whole response.
  const request = new Request('https://test.invalid/api/ai/copilot/stream', {
    method: 'POST',
    body: JSON.stringify({ message: 'hello' }),
  })
  Object.defineProperty(request, 'signal', { value: controller.signal })
  const chunks = await readSse(await route.POST(request))
  assert.equal(controller.signal.aborted, true)
  assert.ok(!chunks.some((c) => c.type === 'finish'))
  assert.ok(!chunks.some((c) => c.type === 'data-actionCard' || c.type === 'data-reply'))
})

// ---- client reader and reducer ----
const client = loadTypescript(file('src/lib/copilot/stream-client.ts'))

test('client reader parses SSE split across arbitrary byte boundaries and ignores DONE', async () => {
  const sse = [
    'data: {"type":"start"}\n\n',
    'data: {"type":"text-delta","id":"text","delta":"Hel"}\n\n',
    'data: {"type":"text-delta","id":"text","delta":"lo"}\n\n',
    'data: {"type":"data-actionCard","id":"actionCard","data":{"type":"x","title":"T"}}\n\n',
    'data: {"type":"finish"}\n\n',
    'data: [DONE]\n\n',
  ].join('')
  const bytes = new TextEncoder().encode(sse)
  const body = new ReadableStream({
    start(c) {
      for (let i = 0; i < bytes.length; i += 7) c.enqueue(bytes.slice(i, i + 7))
      c.close()
    },
  })
  let state = client.initialStreamState()
  const seen = []
  for await (const chunk of client.readSseChunks(body)) {
    seen.push(chunk.type)
    state = client.applyStreamChunk(state, chunk)
  }
  assert.deepEqual(seen, ['start', 'text-delta', 'text-delta', 'data-actionCard', 'finish'])
  assert.equal(state.text, 'Hello')
  assert.equal(state.actionCard.title, 'T')
  assert.equal(state.finished, true)
})

test('client reducer: status clears on text, reply and image are captured', () => {
  let s = client.initialStreamState()
  s = client.applyStreamChunk(s, { type: 'data-status', data: { label: 'Checking family forms' }, transient: true })
  assert.equal(s.status, 'Checking family forms')
  s = client.applyStreamChunk(s, { type: 'text-delta', delta: 'Hi' })
  assert.equal(s.status, undefined)
  s = client.applyStreamChunk(s, { type: 'data-reply', data: { text: 'Hi there.' } })
  s = client.applyStreamChunk(s, { type: 'data-image', data: { url: 'data:image/png;base64,AA', caption: 'c' } })
  assert.equal(s.reply, 'Hi there.')
  assert.equal(s.imageUrl, 'data:image/png;base64,AA')
  assert.equal(s.imageCaption, 'c')
})
