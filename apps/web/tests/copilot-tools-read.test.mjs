import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { tool, generateText, isStepCount } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import { z } from 'zod'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))

// Real copilot libs (tools.ts needs a few repo imports; stub the heavy ones).
const toolsLib = loadTypescript(file('src/lib/copilot/tools.ts'), {
  '@/lib/invoice-coverage': loadTypescript(file('src/lib/invoice-coverage.ts')),
  '@/lib/recurring-billing': loadTypescript(file('src/lib/recurring-billing.ts')),
  './enrollment': { validateCopilotEnrollment: () => ({ ok: true }) },
  '@/lib/billing': { calculateTuitionBreakdown: () => ({}) },
  '@/lib/family-billing-profile': { parseFamilyBillingProfile: () => ({}), SLIDING_SCALE_TIERS: [], VOUCHER_PROGRAMS: [] },
  '@/lib/form-templates': loadTypescript(file('src/lib/form-templates.ts'), {}),
})
const formTemplates = loadTypescript(file('src/lib/form-templates.ts'), {})
const staffHours = loadTypescript(file('src/lib/copilot/staff-hours.ts'), {})
const imageLib = loadTypescript(file('src/lib/copilot/image-generation.ts'), {})

const deps = {
  zod: { z },
  '../define-tool': loadTypescript(file('src/lib/copilot/registry/define-tool.ts')),
  '@/lib/copilot/tools': toolsLib,
  '@/lib/copilot/staff-hours': staffHours,
  '@/lib/form-templates': formTemplates,
  '@/lib/copilot/image-generation': imageLib,
}
const loadTool = (name) => loadTypescript(file(`src/lib/copilot/registry/tools/${name}.ts`), deps)
const { summarizePayrollHoursTool } = loadTool('summarize-payroll-hours')
const { queryStateTool } = loadTool('query-state')
const { missingFormsTool } = loadTool('missing-forms')
const { createGenerateImageTool } = loadTool('generate-image')
const { createRegistry } = loadTypescript(file('src/lib/copilot/registry/registry.ts'))
const { toAiSdkTools } = loadTypescript(file('src/lib/copilot/registry/ai-sdk-adapter.ts'))

function fakeAdmin(tables, log) {
  return {
    from(table) {
      const entry = { table, eq: {} }
      log.push(entry)
      const q = {
        select: () => q,
        eq: (k, v) => ((entry.eq[k] = v), q),
        gte: () => q,
        lt: () => q,
        then: (resolve) => Promise.resolve(resolve({ data: tables[table] || [], error: null })),
      }
      return q
    },
  }
}

const baseSchool = {
  schoolId: 'school-1', schoolName: 'Acorn', currency: 'USD', timeZone: 'UTC',
  families: [{ id: 'f1', name: 'Smiths', email: 's@x.com', notes: null }],
  activeClasses: [{ id: 'c1', name: 'Oaks', studentIds: [], guideIds: [] }],
  curriculumPlans: [],
  invoicesCount: 3, unpaidInvoicesCount: 2, unpaidTotal: 123.45,
}
const mkCtx = (tables, role = 'operator', school = baseSchool) => {
  const log = []
  return { ctx: { user: { id: 'u1' }, role, userId: 'u1', schoolId: 'school-1', admin: fakeAdmin(tables, log), school }, log }
}

const registry = createRegistry([summarizePayrollHoursTool, queryStateTool, missingFormsTool, createGenerateImageTool({})])

test('role gating via registry.forRole', () => {
  assert.deepEqual(registry.forRole('operator').map((t) => t.name).sort(), ['generate_image', 'missing_forms', 'query_state', 'summarize_payroll_hours'])
  assert.deepEqual(registry.forRole('teacher_guide').map((t) => t.name).sort(), ['generate_image', 'query_state'])
  for (const t of registry.list()) assert.equal(t.kind, 'read')
  for (const t of registry.list()) assert.equal(t.risk, 'read')
})

test('teacher query_state withholds school-wide data', async () => {
  const { ctx } = mkCtx({}, 'teacher_guide', { ...baseSchool, families: [], invoicesCount: 0, unpaidInvoicesCount: 0, unpaidTotal: 0 })
  for (const topic of ['overview', 'invoices', 'readiness', 'student_testing']) {
    const r = await queryStateTool.run({ topic }, ctx)
    assert.equal(r.scope, 'teacher')
    assert.deepEqual(r.classes, [{ id: 'c1', name: 'Oaks' }])
    assert.match(r.message, /Oaks/)
    assert.doesNotMatch(r.message, /Invoice|Unpaid|Families|\$/)
    assert.equal(r.card, undefined)
  }
})

test('operator query_state reuses buildQueryResponse', async () => {
  const { ctx } = mkCtx({})
  const inv = await queryStateTool.run({ topic: 'invoices' }, ctx)
  assert.equal(inv.message, toolsLib.buildQueryResponse('invoices', baseSchool).message)
  assert.match(inv.message, /123\.45/)
  const ready = await queryStateTool.run({ topic: 'readiness' }, ctx)
  assert.equal(ready.card, undefined, 'readiness no longer offers a starter curriculum card')
  assert.match(ready.message, /School Readiness Assessment/)
  assert.deepEqual(queryStateTool.modelOutput(ready), { topic: 'readiness', message: ready.message })
  assert.equal(queryStateTool.input.safeParse({ topic: 'nope' }).success, false)
})

test('payroll hours math through the tool, scoped by school', async () => {
  const now = new Date()
  const start = new Date(now)
  start.setUTCHours(10, 0, 0, 0)
  const iso = (h) => new Date(start.getTime() + h * 3600000).toISOString()
  const { ctx, log } = mkCtx({
    learning_sessions: [
      { starts_at: iso(0), ends_at: iso(2), guide_ids: ['g1'], status: 'scheduled' },
      { starts_at: iso(3), ends_at: iso(4.5), guide_ids: ['g1', 'g2'], status: 'scheduled' },
      { starts_at: iso(5), ends_at: iso(9), guide_ids: ['g2'], status: 'cancelled' },
    ],
    staff_members: [{ user_id: 'g1', name: 'Ada', email: 'a@x.com' }],
  })
  const r = await summarizePayrollHoursTool.run({}, ctx)
  assert.equal(r.totalHours, 5)
  assert.equal(r.totalGross, 175)
  assert.equal(r.staff[0].name, 'Ada')
  assert.equal(r.staff[0].hours, 3.5)
  assert.equal(r.card.type, 'summarize_payroll_hours')
  assert.ok(log.length >= 2)
  for (const q of log) assert.equal(q.eq.school_id, 'school-1')
  const m = summarizePayrollHoursTool.modelOutput(r)
  assert.equal(typeof m, 'string')
  assert.match(m, /Ada 3\.5h/)
})

// Reference copy of the old inline route logic, for parity.
function oldInline(rawStudents, forms, school) {
  const students = rawStudents.map((s) => ({ id: s.id, name: `${s.first_name || ''} ${s.last_name || ''}`.trim() }))
  const titleToKey = new Map(formTemplates.STARTER_FORM_TEMPLATES.map((t) => [t.title.toLowerCase(), t.id]))
  const formSubmissions = []
  for (const form of forms) {
    const key = titleToKey.get(String(form.title || '').toLowerCase())
    if (!key) continue
    for (const response of form.form_responses || []) {
      if (response.student_id) formSubmissions.push({ studentId: response.student_id, templateKey: key })
      else if (response.parent_email) {
        const e = response.parent_email.toLowerCase()
        for (const s of rawStudents) if (s.parent_email && s.parent_email.toLowerCase() === e) formSubmissions.push({ studentId: s.id, templateKey: key })
      }
    }
  }
  return toolsLib.buildMissingFormsResponse({ ...school, students, formSubmissions })
}

test('missing_forms matches old inline logic and scopes queries', async () => {
  const [t1, t2] = formTemplates.STARTER_FORM_TEMPLATES
  const students = [
    { id: 's1', first_name: 'Ann', last_name: 'Lee', parent_email: 'Mom@x.com', status: 'active' },
    { id: 's2', first_name: 'Bo', last_name: null, parent_email: 'dad@x.com', status: 'active' },
  ]
  const forms = [
    { id: 'a', title: t1.title.toUpperCase(), form_responses: [{ student_id: 's1' }, { student_id: null, parent_email: 'mom@X.com' }] },
    { id: 'b', title: t2.title, form_responses: [{ student_id: null, parent_email: 'dad@x.com' }] },
    { id: 'c', title: 'Unknown form', form_responses: [{ student_id: 's2' }] },
  ]
  const { ctx, log } = mkCtx({ students, forms })
  const r = await missingFormsTool.run({}, ctx)
  const expected = oldInline(students, forms, baseSchool)
  assert.equal(r.message, expected.message)
  assert.deepEqual(r.card, expected.actionCard)
  assert.equal(log.length, 2)
  for (const q of log) assert.equal(q.eq.school_id, 'school-1')
  assert.deepEqual(log.find((q) => q.table === 'students').eq.status, 'active')
  assert.deepEqual(missingFormsTool.modelOutput(r), { message: r.message })

  const empty = await missingFormsTool.run({}, mkCtx({}).ctx)
  assert.deepEqual(empty.message, oldInline([], [], baseSchool).message)
})

test('generate_image uses injected fetch and hides base64 from the model', async () => {
  process.env.GEMINI_API_KEY = 'k'
  const calls = []
  const fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) })
    return {
      ok: true, status: 200, text: async () => '',
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'A cat' }, { inlineData: { mimeType: 'image/png', data: 'QUJD'.repeat(50) } }] } }] }),
    }
  }
  const t = createGenerateImageTool({ fetch })
  const { ctx } = mkCtx({})
  const r = await t.run({ prompt: ' a cat ' }, ctx)
  assert.equal(calls.length, 1)
  assert.match(calls[0].url, /key=k/)
  assert.match(calls[0].body.contents[0].parts[0].text, /illustration for students: a cat$/)
  assert.match(r.imageUrl, /^data:image\/png;base64,/)
  assert.equal(r.caption, 'A cat')
  assert.deepEqual(Object.keys(t.modelOutput(r)), ['summary'])
  assert.ok(!JSON.stringify(t.modelOutput(r)).includes('QUJD'))
  assert.equal((await t.run({ prompt: 'x', caption: 'mine' }, ctx)).caption, 'mine')

  // Through the SDK loop: model never sees base64, host keeps it.
  const usage = { inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 1, text: 1, reasoning: undefined } }
  const model = new MockLanguageModelV4({
    doGenerate: [
      { content: [{ type: 'tool-call', toolCallId: 'c1', toolName: 'generate_image', input: '{"prompt":"a cat"}' }], finishReason: { unified: 'tool-calls', raw: undefined }, usage, warnings: [] },
      { content: [{ type: 'text', text: 'here' }], finishReason: { unified: 'stop', raw: undefined }, usage, warnings: [] },
    ],
  })
  const tools = toAiSdkTools(createRegistry([t]), 'operator', ctx, { tool })
  const res = await generateText({ model, tools, prompt: 'draw', stopWhen: isStepCount(3) })
  assert.ok(!JSON.stringify(model.doGenerateCalls[1].prompt).includes('QUJD'))
  assert.match(res.steps[0].toolResults[0].output.imageUrl, /base64,QUJD/)
})

test('generate_image errors clearly without a key or on failure', async () => {
  const prev = process.env.GEMINI_API_KEY
  delete process.env.GEMINI_API_KEY
  await assert.rejects(() => imageLib.generateEducationalImage('x', { fetch: async () => ({}) }), /GEMINI_API_KEY is not configured/)
  process.env.GEMINI_API_KEY = 'k'
  await assert.rejects(
    () => imageLib.generateEducationalImage('x', { fetch: async () => ({ ok: false, status: 500, text: async () => 'boom' }) }),
    /Image generation failed \(500\): boom/,
  )
  await assert.rejects(
    () => imageLib.generateEducationalImage('x', { fetch: async () => ({ ok: true, status: 200, json: async () => ({}) }) }),
    /No image was returned/,
  )
  if (prev === undefined) delete process.env.GEMINI_API_KEY
  else process.env.GEMINI_API_KEY = prev
})
