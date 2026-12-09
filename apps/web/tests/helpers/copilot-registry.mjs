// Loads the real copilot registry, context loader and routes through
// loadTypescript, with per-test mocks for the app modules they import.
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { generateText, tool, isStepCount, hasToolCall } from 'ai'
import { loadTypescript } from './load-typescript.mjs'

const require = createRequire(import.meta.url)
const zod = require('zod')
export const file = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url))

const TOOL_FILES = [
  'draft-invoices',
  'quick-enroll',
  'schedule-session',
  'setup-curriculum',
  'draft-form-template',
  'setup-school-suite',
  'summarize-payroll-hours',
  'query-state',
  'missing-forms',
  'generate-image',
  'find-student-or-family',
  'list-classes',
  'list-activities',
  'list-staff',
  'list-curriculum-plans',
  'create-class',
  'add-students-to-class',
  'add-child-to-family',
  'get-child-report',
  'summarize-schedule',
]

/** Real pure libs shared by every loader. */
export function loadPureLibs() {
  const invoiceCoverage = loadTypescript(file('src/lib/invoice-coverage.ts'))
  const recurringBilling = loadTypescript(file('src/lib/recurring-billing.ts'))
  const billing = loadTypescript(file('src/lib/billing.ts'))
  const formTemplates = loadTypescript(file('src/lib/form-templates.ts'))
  const familyBillingProfile = loadTypescript(file('src/lib/family-billing-profile.ts'), { '@/lib/billing': billing })
  const families = loadTypescript(file('src/lib/families.ts'))
  const enrollment = loadTypescript(file('src/lib/copilot/enrollment.ts'), { '@/lib/families': families })
  const tools = loadTypescript(file('src/lib/copilot/tools.ts'), {
    '@/lib/billing': billing,
    './enrollment': enrollment,
    '@/lib/form-templates': formTemplates,
    '@/lib/family-billing-profile': familyBillingProfile,
    '@/lib/invoice-coverage': invoiceCoverage,
    '@/lib/recurring-billing': recurringBilling,
  })
  const curriculum = loadTypescript(file('src/lib/curriculum.ts'))
  const learningWorkflow = loadTypescript(file('src/lib/learning-workflow.ts'), { './curriculum': curriculum })
  const staffHours = loadTypescript(file('src/lib/copilot/staff-hours.ts'))
  const imageGeneration = loadTypescript(file('src/lib/copilot/image-generation.ts'))
  const sanitize = loadTypescript(file('src/lib/copilot/sanitize.ts'))
  const lookup = loadTypescript(file('src/lib/copilot/lookup.ts'), { '@/lib/copilot/sanitize': sanitize })
  const weekCalendar = loadTypescript(file('src/lib/week-calendar.ts'))
  const learnerProfile = loadTypescript(file('src/lib/learner-profile.ts'))
  const masteryProgress = loadTypescript(file('src/lib/mastery-progress.ts'))
  const reportData = loadTypescript(file('src/lib/copilot/report-data.ts'), {
    '@/lib/week-calendar': weekCalendar,
    '@/lib/learner-profile': learnerProfile,
    '@/lib/mastery-progress': masteryProgress,
    '@/lib/copilot/lookup': lookup,
    '@/lib/copilot/sanitize': sanitize,
  })
  return { billing, formTemplates, enrollment, tools, curriculum, learningWorkflow, staffHours, imageGeneration, sanitize, lookup, weekCalendar, learnerProfile, masteryProgress, reportData }
}

const configureCache = new WeakMap()
/**
 * Real pure libs and default (throwing) server stubs for the configure tools (D-2): classes,
 * family-input, admission, configure. Cached per `libs` so tests can reach `configure.clock`.
 */
export function getConfigureLibs(libs) {
  if (!configureCache.has(libs)) {
    const families = loadTypescript(file('src/lib/families.ts'))
    const grades = loadTypescript(file('src/lib/grades.ts'))
    const configure = loadTypescript(file('src/lib/copilot/configure.ts'), {
      '@/lib/copilot/lookup': libs.lookup,
      '@/lib/curriculum': libs.curriculum,
    })
    configureCache.set(libs, {
      configure,
      classes: loadTypescript(file('src/lib/classes.ts'), { './curriculum': libs.curriculum }),
      familyInput: loadTypescript(file('src/lib/family-input.ts'), { '@/lib/families': families }),
      admission: loadTypescript(file('src/lib/admission.ts'), { './grades': grades }),
      siteOrigin: loadTypescript(file('src/lib/site-origin.ts')),
    })
  }
  return configureCache.get(libs)
}

function configureDeps(libs) {
  const c = getConfigureLibs(libs)
  const unmocked = (name) => async () => {
    throw new Error(`${name} was not mocked for this test`)
  }
  return {
    '@/lib/copilot/configure': c.configure,
    '@/lib/classes': c.classes,
    '@/lib/family-input': c.familyInput,
    '@/lib/admission': c.admission,
    '@/lib/site-origin': c.siteOrigin,
    '@/lib/classes-server': { getClassesContext: unmocked('getClassesContext') },
    '@/lib/add-child-server': { addChildToFamily: unmocked('addChildToFamily') },
  }
}

/**
 * Loads all thirteen tools and createDefaultRegistry.
 * `mocks` overrides app-level modules: '@/lib/portal-server', '@/lib/school-week',
 * '@/lib/staff', '@/lib/curriculum', '@/lib/learning-workflow'.
 */
export function loadCopilotRegistry(mocks = {}, libs = loadPureLibs()) {
  const deps = {
    zod,
    '../define-tool': loadTypescript(file('src/lib/copilot/registry/define-tool.ts')),
    './result': loadTypescript(file('src/lib/copilot/registry/tools/result.ts')),
    '@/lib/copilot/tools': libs.tools,
    '@/lib/copilot/enrollment': libs.enrollment,
    '@/lib/form-templates': libs.formTemplates,
    '@/lib/copilot/staff-hours': libs.staffHours,
    '@/lib/copilot/image-generation': libs.imageGeneration,
    '@/lib/copilot/sanitize': libs.sanitize,
    '@/lib/copilot/lookup': libs.lookup,
    '@/lib/copilot/report-data': libs.reportData,
    '@/lib/week-calendar': libs.weekCalendar,
    '@/lib/curriculum': libs.curriculum,
    '@/lib/learning-workflow': libs.learningWorkflow,
    '@/lib/school-week': { getSchoolTimeZone: async () => 'America/Toronto' },
    '@/lib/portal-server': { getTeacherWorkspace: async () => null },
    '@/lib/staff': {},
    ...configureDeps(libs),
    ...mocks,
  }
  const registryMod = loadTypescript(file('src/lib/copilot/registry/registry.ts'))
  const regDeps = { './registry': registryMod }
  const toolMods = {}
  for (const f of TOOL_FILES) {
    const mod = loadTypescript(file(`src/lib/copilot/registry/tools/${f}.ts`), deps)
    regDeps[`./tools/${f}`] = mod
    toolMods[f] = mod
  }
  const { createDefaultRegistry } = loadTypescript(file('src/lib/copilot/registry/default-registry.ts'), regDeps)
  return { createDefaultRegistry, libs, deps, toolMods }
}

/** Real context.ts with mocked supabase admin, school lookup and teacher workspace. */
export function loadContextModule({ admin, schoolId = 'ours', teacherWorkspace } = {}) {
  return loadTypescript(file('src/lib/copilot/context.ts'), {
    '@/lib/supabase/admin': { createAdminClient: () => admin },
    '@/lib/school-context': { getPrimarySchoolContextForUser: async () => ({ schoolId }) },
    '@/lib/portal-server': { getTeacherWorkspace: teacherWorkspace || (async () => null) },
  })
}

export const fakeNextResponse = { NextResponse: { json: (body, { status = 200 } = {}) => ({ status, body }) } }

/**
 * Loads the execute route. Options: role, user, admin, schoolId, mocks (tool deps),
 * registry (override the default registry), teacherWorkspace.
 */
export function loadExecuteRoute({ role = 'operator', user = { id: 'actor' }, admin, schoolId = 'ours', mocks = {}, registry, teacherWorkspace, authUser = user } = {}) {
  const portal = teacherWorkspace ? { '@/lib/portal-server': { getTeacherWorkspace: teacherWorkspace } } : {}
  const { createDefaultRegistry } = registry ? { createDefaultRegistry: () => registry } : loadCopilotRegistry({ ...portal, ...mocks })
  return loadTypescript(file('src/app/api/ai/copilot/execute/route.ts'), {
    'next/server': fakeNextResponse,
    '@/lib/supabase/server': { createClient: async () => ({ auth: { getUser: async () => ({ data: { user: authUser } }) } }) },
    '@/lib/auth/roles': { getUserRole: () => role },
    '@/lib/copilot/context': loadContextModule({ admin, schoolId, teacherWorkspace }),
    '@/lib/copilot/registry/default-registry': { createDefaultRegistry },
  })
}

const cleanConversationalText = (t) => (t || '').replace(/\*\*([^*]+)\*\*/g, '$1').trim()

/**
 * Loads the copilot chat route with the REAL handler, agent loop, registry,
 * context loader and offline fallback. Only the model, supabase auth, admin
 * client and app-level data modules are mocked. Returns the route plus `spy`
 * which records what the agent and the console saw.
 *
 * Options: role, user (null = signed out), admin, schoolId (null = no school),
 * teacherWorkspace, model (a MockLanguageModelV4 or null), agentThrows,
 * mocks (tool-level module overrides).
 */
export function loadCopilotRoute({ role = 'operator', user = { id: 'actor' }, admin, schoolId = 'ours', teacherWorkspace, model = null, mocks = {} } = {}) {
  const libs = loadPureLibs()
  const portal = teacherWorkspace ? { '@/lib/portal-server': { getTeacherWorkspace: teacherWorkspace } } : {}
  const { createDefaultRegistry, toolMods } = loadCopilotRegistry({ ...portal, ...mocks }, libs)
  const adapter = loadTypescript(file('src/lib/copilot/registry/ai-sdk-adapter.ts'))
  const sanitize = loadTypescript(file('src/lib/copilot/sanitize.ts'))
  const messages = loadTypescript(file('src/lib/copilot/agent/messages.ts'), { '@/lib/copilot/sanitize': sanitize })
  const systemPrompt = loadTypescript(file('src/lib/copilot/agent/system-prompt.ts'), { '@/lib/copilot/sanitize': sanitize })
  const runAgentMod = loadTypescript(file('src/lib/copilot/agent/run-agent.ts'), {
    '@/lib/copilot/registry/ai-sdk-adapter': adapter,
    './system-prompt': systemPrompt,
    './messages': messages,
  })
  const spy = { agentCalls: [], ctxs: [], warnings: [], infos: [] }
  const agentDeps = { generateText, tool, isStepCount, hasToolCall, cleanConversationalText }
  const runAgent = async (args) => {
    spy.agentCalls.push(args)
    spy.ctxs.push(args.ctx)
    if (spy.agentThrows) throw spy.agentThrows
    return runAgentMod.runAgent(args)
  }
  const offline = loadTypescript(file('src/lib/copilot/offline-fallback.ts'), {
    '@/lib/copilot/tools': libs.tools,
    '@/lib/copilot/staff-hours': libs.staffHours,
    '@/lib/copilot/image-generation': libs.imageGeneration,
    '@/lib/copilot/registry/tools/missing-forms': toolMods['missing-forms'],
  })
  const handle = loadTypescript(file('src/lib/copilot/handle-copilot.ts'))
  const route = loadTypescript(file('src/app/api/ai/copilot/route.ts'), {
    'next/server': { NextResponse: { json: (body, init = {}) => ({ status: init.status ?? 200, body }) } },
    '@/lib/supabase/server': { createClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) } }) },
    '@/lib/auth/roles': { getUserRole: () => role },
    '@/lib/copilot/context': schoolId === null
      ? { loadCopilotContext: async () => ({ ok: false, reason: 'no_school' }) }
      : loadContextModule({ admin, schoolId, teacherWorkspace }),
    '@/lib/copilot/agent': { runAgent, getCopilotModel: () => spy.model ?? model, createProductionDeps: () => agentDeps },
    '@/lib/copilot/registry/default-registry': { createDefaultRegistry },
    '@/lib/copilot/offline-fallback': offline,
    '@/lib/copilot/handle-copilot': handle,
    '@/lib/copilot/sanitize': sanitize,
    '@/lib/copilot/tools': libs.tools,
  })
  return { ...route, spy }
}

// ---- mock model helpers (AI SDK v7 MockLanguageModelV4) ----
import { MockLanguageModelV4 } from 'ai/test'

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
}
export const modelCall = (toolName, input, id = 'call-1') => ({
  content: [{ type: 'tool-call', toolCallId: id, toolName, input: JSON.stringify(input) }],
  finishReason: { unified: 'tool-calls', raw: undefined },
  usage,
  warnings: [],
})
export const modelText = (t) => ({
  content: [{ type: 'text', text: t }],
  finishReason: { unified: 'stop', raw: undefined },
  usage,
  warnings: [],
})
/** Mock model that returns `responses` in order and records each call's options (prompt, tools). */
export function mockModel(responses) {
  let i = 0
  const calls = []
  const model = new MockLanguageModelV4({
    doGenerate: async (options) => {
      calls.push(options)
      return responses[Math.min(i++, responses.length - 1)]
    },
  })
  model.recorded = calls
  return model
}

// ---- streaming (P1-7) ----
import * as aiModule from 'ai'

const finishChunk = (unified) => ({ type: 'finish', finishReason: { unified, raw: undefined }, usage })
/** Stream parts for a model step: text deltas, or a tool call. Use inside `mockStreamModel`. */
export const streamText_ = (...deltas) => [
  { type: 'text-start', id: 't1' },
  ...deltas.map((delta) => ({ type: 'text-delta', id: 't1', delta })),
  { type: 'text-end', id: 't1' },
  finishChunk('stop'),
]
export const streamToolCall = (toolName, input, id = 'call-1', preText) => [
  ...(preText ? [{ type: 'text-start', id: 't0' }, { type: 'text-delta', id: 't0', delta: preText }, { type: 'text-end', id: 't0' }] : []),
  { type: 'tool-call', toolCallId: id, toolName, input: JSON.stringify(input) },
  finishChunk('tool-calls'),
]
/** `steps` is an array of arrays of stream parts (one array per model call). Records call options. */
export function mockStreamModel(steps) {
  let i = 0
  const calls = []
  const model = new MockLanguageModelV4({
    doStream: async (options) => {
      calls.push(options)
      const parts = steps[Math.min(i++, steps.length - 1)]
      return {
        stream: new ReadableStream({
          start(c) {
            c.enqueue({ type: 'stream-start', warnings: [] })
            for (const p of parts) c.enqueue(p)
            c.close()
          },
        }),
      }
    },
  })
  model.recorded = calls
  return model
}

/**
 * Loads the stream route with the REAL stream handler, agent pieces, registry,
 * context loader and offline fallback. Same options as loadCopilotRoute.
 */
export function loadCopilotStreamRoute({ role = 'operator', user = { id: 'actor' }, admin, schoolId = 'ours', teacherWorkspace, model = null, mocks = {}, registry } = {}) {
  const libs = loadPureLibs()
  const portal = teacherWorkspace ? { '@/lib/portal-server': { getTeacherWorkspace: teacherWorkspace } } : {}
  const loaded = loadCopilotRegistry({ ...portal, ...mocks }, libs)
  const createDefaultRegistry = registry ? () => registry : loaded.createDefaultRegistry
  const toolMods = loaded.toolMods
  const adapter = loadTypescript(file('src/lib/copilot/registry/ai-sdk-adapter.ts'))
  const sanitize = loadTypescript(file('src/lib/copilot/sanitize.ts'))
  const messages = loadTypescript(file('src/lib/copilot/agent/messages.ts'), { '@/lib/copilot/sanitize': sanitize })
  const systemPrompt = loadTypescript(file('src/lib/copilot/agent/system-prompt.ts'), { '@/lib/copilot/sanitize': sanitize })
  const runAgentMod = loadTypescript(file('src/lib/copilot/agent/run-agent.ts'), {
    '@/lib/copilot/registry/ai-sdk-adapter': adapter,
    './system-prompt': systemPrompt,
    './messages': messages,
  })
  const spy = { builds: [], warnings: [] }
  const agentDeps = { generateText, tool, isStepCount, hasToolCall, cleanConversationalText }
  const offline = loadTypescript(file('src/lib/copilot/offline-fallback.ts'), {
    '@/lib/copilot/tools': libs.tools,
    '@/lib/copilot/staff-hours': libs.staffHours,
    '@/lib/copilot/image-generation': libs.imageGeneration,
    '@/lib/copilot/registry/tools/missing-forms': toolMods['missing-forms'],
  })
  const prepare = loadTypescript(file('src/lib/copilot/prepare-request.ts'), { '@/lib/copilot/sanitize': sanitize })
  const stream = loadTypescript(file('src/lib/copilot/stream-copilot.ts'))
  const route = loadTypescript(file('src/app/api/ai/copilot/stream/route.ts'), {
    'next/server': { NextResponse: { json: (body, init = {}) => ({ status: init.status ?? 200, body }) } },
    ai: aiModule,
    '@/lib/supabase/server': { createClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) } }) },
    '@/lib/auth/roles': { getUserRole: () => role },
    '@/lib/copilot/context': schoolId === null
      ? { loadCopilotContext: async () => ({ ok: false, reason: 'no_school' }) }
      : loadContextModule({ admin, schoolId, teacherWorkspace }),
    '@/lib/copilot/agent': {
      getCopilotModel: () => spy.model ?? model,
      createProductionDeps: () => agentDeps,
      buildAgentCall: (args, deps) => {
        const setup = runAgentMod.buildAgentCall(args, deps)
        spy.builds.push({ ...args, toolNames: Object.keys(setup.tools), system: setup.system })
        return setup
      },
      collectAgentResult: runAgentMod.collectAgentResult,
    },
    '@/lib/copilot/registry/default-registry': { createDefaultRegistry },
    '@/lib/copilot/offline-fallback': offline,
    '@/lib/copilot/prepare-request': prepare,
    '@/lib/copilot/stream-copilot': stream,
    '@/lib/copilot/tools': libs.tools,
  })
  return { ...route, spy }
}

/** Reads a UI message stream Response (SSE) into an array of chunk objects. */
export async function readSse(res) {
  const text = await res.text()
  return text
    .split('\n\n')
    .map((b) => b.split('\n').find((l) => l.startsWith('data:')))
    .filter((l) => l && l.slice(5).trim() !== '[DONE]')
    .map((l) => JSON.parse(l.slice(5)))
}
