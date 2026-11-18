import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { generateText, tool, isStepCount, hasToolCall } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import { z } from 'zod'
import { loadTypescript } from './helpers/load-typescript.mjs'

const dir = fileURLToPath(new URL('../src/lib/copilot/registry/', import.meta.url))
const { defineTool } = loadTypescript(dir + 'define-tool.ts')
const { createRegistry } = loadTypescript(dir + 'registry.ts')
const { toAiSdkTools, WRITE_TOOL_NAMES } = loadTypescript(dir + 'ai-sdk-adapter.ts')

const ctx = { schoolId: 's1', role: 'operator', userId: 'u1', admin: null }

const lookup = defineTool({
  name: 'lookup',
  description: 'Look up a thing',
  input: z.object({ name: z.string() }),
  roles: ['operator', 'teacher_guide'],
  risk: 'read',
  kind: 'read',
  run: async (input, c) => ({ id: 'x-1', name: input.name, school: c.schoolId }),
})
const propose = defineTool({
  name: 'propose',
  description: 'Propose a thing',
  input: z.object({ id: z.string(), amount: z.number() }),
  roles: ['operator'],
  risk: 'high',
  kind: 'write',
  preview: (input) => ({ reply: `propose ${input.id}` }),
  run: async () => ({ ok: true }),
})
const registry = createRegistry([lookup, propose])

test('role filtering hides operator tools from teachers', () => {
  assert.deepEqual(registry.forRole('teacher_guide').map((t) => t.name), ['lookup'])
  assert.deepEqual(registry.forRole('operator').map((t) => t.name), ['lookup', 'propose'])
  assert.equal(registry.get('propose').name, 'propose')
  assert.equal(registry.list().length, 2)
})

test('duplicate names throw', () => {
  assert.throws(() => createRegistry([lookup, lookup]), /Duplicate/)
})

test('definition validation', () => {
  assert.throws(() => defineTool({ ...propose, preview: undefined }), /preview/)
  assert.throws(() => defineTool({ ...lookup, roles: [] }), /role/)
})

test('parsePayload validates', () => {
  assert.equal(registry.parsePayload('propose', { id: 'a' }).ok, false)
  assert.equal(registry.parsePayload('nope', {}).ok, false)
  const good = registry.parsePayload('propose', { id: 'a', amount: 3 })
  assert.equal(good.ok, true)
  assert.deepEqual(good.input, { id: 'a', amount: 3 })
})

test('adapter shape: read has execute, write does not', () => {
  const tools = toAiSdkTools(registry, 'operator', ctx, { tool })
  assert.equal(typeof tools.lookup.execute, 'function')
  assert.equal(tools.propose.execute, undefined)
  assert.deepEqual(Object.keys(toAiSdkTools(registry, 'teacher_guide', ctx, { tool })), ['lookup'])
  assert.deepEqual(WRITE_TOOL_NAMES(registry, 'operator'), ['propose'])
  assert.deepEqual(WRITE_TOOL_NAMES(registry, 'teacher_guide'), [])
})

test('loop runs read tool then stops on write tool with validated input', async () => {
  const usage = {
    inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
    outputTokens: { total: 1, text: 1, reasoning: undefined },
  }
  const call = (toolName, input, id) => ({
    content: [{ type: 'tool-call', toolCallId: id, toolName, input: JSON.stringify(input) }],
    finishReason: { unified: 'tool-calls', raw: undefined },
    usage,
    warnings: [],
  })
  const responses = [
    call('lookup', { name: 'Stone' }, 'c1'),
    call('propose', { id: 'x-1', amount: 5 }, 'c2'),
    call('lookup', { name: 'unreachable' }, 'c3'),
  ]
  let i = 0
  const model = new MockLanguageModelV4({ doGenerate: async () => responses[i++] })
  const result = await generateText({
    model,
    tools: toAiSdkTools(registry, 'operator', ctx, { tool }),
    stopWhen: [isStepCount(3), hasToolCall(...WRITE_TOOL_NAMES(registry, 'operator'))],
    prompt: 'go',
  })
  assert.equal(result.steps.length, 2)
  const last = result.steps.at(-1).toolCalls[0]
  assert.equal(last.toolName, 'propose')
  assert.deepEqual(last.input, { id: 'x-1', amount: 5 })
  assert.equal(result.steps[0].toolResults[0].output.school, 's1')
})
