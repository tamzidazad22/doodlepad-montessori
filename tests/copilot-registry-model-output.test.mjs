import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { generateText, tool, isStepCount } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import { z } from 'zod'
import { loadTypescript } from './helpers/load-typescript.mjs'

const dir = fileURLToPath(new URL('../src/lib/copilot/registry/', import.meta.url))
const { defineTool } = loadTypescript(dir + 'define-tool.ts')
const { createRegistry } = loadTypescript(dir + 'registry.ts')
const { toAiSdkTools } = loadTypescript(dir + 'ai-sdk-adapter.ts')

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
}
const ctx = { schoolId: 's1', role: 'operator', userId: 'u1', admin: null }
const BIG = 'data:image/png;base64,' + 'A'.repeat(500)

function makeModel() {
  return new MockLanguageModelV4({
    doGenerate: [
      { content: [{ type: 'tool-call', toolCallId: 'c1', toolName: 'pic', input: '{}' }], finishReason: { unified: 'tool-calls', raw: undefined }, usage, warnings: [] },
      { content: [{ type: 'text', text: 'done' }], finishReason: { unified: 'stop', raw: undefined }, usage, warnings: [] },
    ],
  })
}

for (const [label, compact, expected] of [
  ['object -> json', (r) => ({ summary: r.summary }), { type: 'json', value: { summary: 'a picture' } }],
  ['string -> text', (r) => r.summary, { type: 'text', value: 'a picture' }],
]) {
  test(`modelOutput (${label}): model sees compact, host keeps full`, async () => {
    const pic = defineTool({
      name: 'pic', description: 'pic', input: z.object({}), roles: ['operator'], risk: 'read', kind: 'read',
      run: async () => ({ summary: 'a picture', imageUrl: BIG }),
      modelOutput: compact,
    })
    const tools = toAiSdkTools(createRegistry([pic]), 'operator', ctx, { tool })
    const model = makeModel()
    const result = await generateText({ model, tools, prompt: 'draw', stopWhen: isStepCount(3) })

    const second = JSON.stringify(model.doGenerateCalls[1].prompt)
    assert.ok(!second.includes('AAAAAAAAAA'), 'base64 must not reach the model')
    assert.ok(second.includes('a picture'))
    const toolMsg = model.doGenerateCalls[1].prompt.find((m) => m.role === 'tool')
    assert.deepEqual(toolMsg.content[0].output, expected)

    const full = result.steps[0].toolResults[0].output
    assert.equal(full.imageUrl, BIG)
  })
}

test('without modelOutput the full result goes to the model', async () => {
  const pic = defineTool({
    name: 'pic', description: 'pic', input: z.object({}), roles: ['operator'], risk: 'read', kind: 'read',
    run: async () => ({ summary: 'a picture', big: 'ZZZZZZZZZZ' }),
  })
  const tools = toAiSdkTools(createRegistry([pic]), 'operator', ctx, { tool })
  const model = makeModel()
  await generateText({ model, tools, prompt: 'x', stopWhen: isStepCount(3) })
  assert.ok(JSON.stringify(model.doGenerateCalls[1].prompt).includes('ZZZZZZZZZZ'))
})
