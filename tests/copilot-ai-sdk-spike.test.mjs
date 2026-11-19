// P1-0 spike: proves the Vercel AI SDK tool loop, stop conditions and data parts work offline.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  generateText,
  streamText,
  tool,
  isStepCount,
  hasToolCall,
  createUIMessageStream,
  toUIMessageStream,
} from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import { z } from 'zod'

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
}
const toolCall = (toolName, input, id) => ({
  content: [{ type: 'tool-call', toolCallId: id, toolName, input: JSON.stringify(input) }],
  finishReason: { unified: 'tool-calls', raw: undefined },
  usage,
  warnings: [],
})

test('read tool loop stops at the step cap', async () => {
  const calls = []
  const lookup = tool({
    description: 'Look up a family by name',
    inputSchema: z.object({ name: z.string() }),
    execute: async ({ name }) => {
      calls.push(name)
      return { id: 'fam-1', name }
    },
  })
  // Model keeps asking for the tool forever; only the cap can end the loop.
  const model = new MockLanguageModelV4({
    doGenerate: async () => toolCall('lookup', { name: 'Stone' }, `c-${calls.length}`),
  })
  const result = await generateText({
    model,
    tools: { lookup },
    stopWhen: isStepCount(2),
    prompt: 'find the Stone family',
  })
  assert.equal(result.steps.length, 2)
  assert.equal(calls.length, 2)
  assert.equal(model.doGenerateCalls.length, 2)
})

test('loop stops on a write tool and leaves it for human confirmation', async () => {
  const lookup = tool({
    inputSchema: z.object({ name: z.string() }),
    execute: async ({ name }) => ({ id: 'fam-1', name }),
  })
  // No execute: the SDK never runs it, the loop ends, and the call is returned to us.
  const proposeInvoice = tool({
    description: 'Propose a draft invoice (requires user confirmation)',
    inputSchema: z.object({ familyId: z.string(), amount: z.number() }),
  })
  const responses = [
    toolCall('lookup', { name: 'Stone' }, 'c1'),
    toolCall('proposeInvoice', { familyId: 'fam-1', amount: 100 }, 'c2'),
    toolCall('lookup', { name: 'unreachable' }, 'c3'),
  ]
  let i = 0
  const model = new MockLanguageModelV4({ doGenerate: async () => responses[i++] })
  const result = await generateText({
    model,
    tools: { lookup, proposeInvoice },
    stopWhen: [isStepCount(5), hasToolCall('proposeInvoice')],
    prompt: 'invoice the Stone family 100',
  })
  assert.equal(result.steps.length, 2)
  const last = result.steps.at(-1).toolCalls[0]
  assert.equal(last.toolName, 'proposeInvoice')
  assert.deepEqual(last.input, { familyId: 'fam-1', amount: 100 })
})

test('streamText + custom data part for an ActionCard', async () => {
  const model = new MockLanguageModelV4({
    doStream: async () => ({
      stream: new ReadableStream({
        start(c) {
          c.enqueue({ type: 'text-start', id: 't1' })
          c.enqueue({ type: 'text-delta', id: 't1', delta: 'Done.' })
          c.enqueue({ type: 'text-end', id: 't1' })
          c.enqueue({ type: 'finish', finishReason: { unified: 'stop', raw: undefined }, usage })
          c.close()
        },
      }),
    }),
  })
  const ui = createUIMessageStream({
    execute: ({ writer }) => {
      writer.write({ type: 'start' })
      writer.write({ type: 'data-actionCard', id: 'card-1', data: { kind: 'draft_invoice', title: 'Invoice' } })
      const result = streamText({ model, prompt: 'hi' })
      writer.merge(toUIMessageStream({ stream: result.stream, sendStart: false }))
    },
  })
  const chunks = []
  for await (const chunk of ui) chunks.push(chunk)
  const card = chunks.find((c) => c.type === 'data-actionCard')
  assert.equal(card.data.kind, 'draft_invoice')
  assert.ok(chunks.some((c) => c.type === 'text-delta' && c.delta === 'Done.'))
})
