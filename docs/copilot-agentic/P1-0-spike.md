# P1-0 spike: Vercel AI SDK for the Copilot

Verified against the docs and typings shipped in `node_modules/ai/docs` (offline copy, matches the installed version).
Proof: `tests/copilot-ai-sdk-spike.test.mjs` (offline, mock model, run with `node --test tests/copilot-ai-sdk-spike.test.mjs`).

## Versions (pinned exact)

| Package | Version |
| --- | --- |
| `ai` | 7.0.176 (npm `latest`) |
| `@ai-sdk/google` | 4.0.122 (npm `latest`, pairs with ai 7) |
| `zod` | 4.4.3 (now a direct dep; ai peer range is `^3.25.76 \|\| ^4.1.8`) |
| `@google/generative-ai` | unchanged; kept for the legacy route and offline fallback |

`ai@7` declares `engines.node >=22`; the repo says `>=20`. Local Node is 22.22. Set the Vercel project Node version to 22+ and consider bumping `engines`.

## API differences from older AI SDK docs

- Step cap: `stopWhen: isStepCount(n)` (not `stepCountIs`, not `maxSteps`).
- Stop on tool: `hasToolCall('name', ...)`. Both exported from `ai`.
- Tool schema key is `inputSchema` (not `parameters`). Tool-call parts carry `input` (not `args`).
- Streaming: `streamText(...)` result has `.stream`; use standalone `toUIMessageStream({ stream: result.stream })` and `createUIMessageStreamResponse({ stream })`. The `result.toUIMessageStream()` method is deprecated; `result.toUIMessageStreamResponse()` still exists.
- Stream-finished callback is `onEnd` (not `onFinish`).
- Mock model: `MockLanguageModelV4` from `ai/test`.
- The Google provider's default env var is `GOOGLE_GENERATIVE_AI_API_KEY`, NOT our `GEMINI_API_KEY`. Always use `createGoogleGenerativeAI({ apiKey: process.env.GEMINI_API_KEY })`.
- With `generateText`/`streamText` always pass `stopWhen` explicitly, or the loop ends after one step. `ToolLoopAgent` defaults to 20 steps.
- `needsApproval` on `tool()` is deprecated in favour of `toolApproval` on the call. We do not use it: our confirm flow is the ActionCard plus the `/execute` route.

## Defining tools

```ts
import { tool } from 'ai'
import { z } from 'zod'

const lookupFamily = tool({
  description: 'Find a family by name',
  inputSchema: z.object({ name: z.string() }),
  execute: async ({ name }) => ({ id: 'fam-1', name }), // read tool: runs inside the loop
})
```

## Step-capped loop

```ts
import { streamText, isStepCount, hasToolCall } from 'ai'
import { createGoogleGenerativeAI } from '@ai-sdk/google'

const google = createGoogleGenerativeAI({ apiKey: process.env.GEMINI_API_KEY })
const result = streamText({
  model: google(process.env.GEMINI_MODEL || 'gemini-3.8-flash'),
  system, messages, tools,
  stopWhen: [isStepCount(6), hasToolCall('proposeInvoice', 'proposeEnrollment')],
})
```

## Stop-on-write-tool pattern (recommended)

Write tools are defined WITHOUT `execute`. The SDK never runs them, and the loop ends when the model calls one (built-in terminator: "a tool that is invoked does not have an execute function"). Add `hasToolCall(...)` to `stopWhen` as belt and braces. Read the proposal from `result.steps.at(-1).toolCalls[0]` (`{ toolName, input, toolCallId }`, `input` already zod-validated), build an ActionCard from it, and only execute it later in `/api/ai/copilot/execute` after the human confirms. Read tools keep `execute` and loop freely up to the cap. Covered by test 2.

```ts
const proposeInvoice = tool({
  description: 'Propose a draft invoice. Requires user confirmation.',
  inputSchema: z.object({ familyId: z.string(), amount: z.number() }),
  // no execute
})
```

## Streaming from a Next 16 route handler, with an ActionCard data part

Route handlers are plain Web `Request`/`Response` (see `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md`). Return the SDK's streaming `Response` directly.

```ts
import { createUIMessageStream, createUIMessageStreamResponse, toUIMessageStream, streamText } from 'ai'

export const maxDuration = 60 // see gotchas

export async function POST(req: Request) {
  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      writer.write({ type: 'start' })
      const result = streamText({ model, tools, stopWhen, messages })
      writer.merge(toUIMessageStream({ stream: result.stream, sendStart: false }))
      // Alternative: after the loop settles, emit the card.
      // const call = (await result.steps).at(-1)?.toolCalls[0]
      // if (call && isWriteTool(call.toolName))
      //   writer.write({ type: 'data-actionCard', id: call.toolCallId, data: buildCard(call) })
    },
  })
  return createUIMessageStreamResponse({ stream })
}
```

- Data part shape: `{ type: 'data-<name>', id?, data, transient? }`. Reusing an `id` updates the part in place. Persistent parts land in `message.parts`; `transient: true` only reaches the client `onData`.
- Type it with `UIMessage<never, { actionCard: ActionCardData }>`.
- Test 3 proves a `data-actionCard` chunk is written ahead of a merged `streamText` stream. Ordering when emitting AFTER the loop (awaiting `result.steps` inside `execute`) is untested; the loop ticket should confirm the stream stays open until `execute` resolves (documented behaviour for `createUIMessageStream`).
- Client: `useChat` lives in `@ai-sdk/react` (NOT installed; not needed yet). Alternative: consume the SSE with `readUIMessageStream` from `ai` to avoid the extra dependency.

## Mock-model test pattern

```js
import { generateText, isStepCount, hasToolCall } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'

const usage = { inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
                outputTokens: { total: 1, text: 1, reasoning: undefined } }
const model = new MockLanguageModelV4({
  doGenerate: [ // array = one response per call; a function also works
    { content: [{ type: 'tool-call', toolCallId: 'c1', toolName: 'lookup', input: '{"name":"Stone"}' }],
      finishReason: { unified: 'tool-calls', raw: undefined }, usage, warnings: [] },
    { content: [{ type: 'text', text: 'ok' }],
      finishReason: { unified: 'stop', raw: undefined }, usage, warnings: [] },
  ],
})
```

`input` is a JSON string. `model.doGenerateCalls` records calls. For streaming use `doStream` returning `{ stream: ReadableStream }` of `text-start`/`text-delta`/`text-end`/`finish` chunks (or `simulateReadableStream`). Tests are `.mjs` using `node:test` and import `ai`/`zod` directly. `loadTypescript` only handles repo `.ts` files, and its `require` shim throws on unknown imports, so registry modules that import `ai` or `zod` must receive them via its `dependencies` argument (or be tested through a thin seam that takes the tool factory as a parameter).

## Model ID verdict

- `gemini-3.8-flash` IS in `@ai-sdk/google@4.0.122` `GoogleGenerativeAIModelId` typings (alongside `gemini-3.7-flash`, `3.6-flash`, `3.5-flash`, `3.5-flash-lite`, and the aliases `gemini-flash-latest` / `gemini-flash-lite-latest`). The ID is well-formed for the SDK.
- NOT live-verified: the `GEMINI_API_KEY` in `.env.local` is rejected by Google ("API key not valid"), so the one tiny tool-calling call failed at auth, not at model lookup. A valid key is needed to confirm function calling and streaming on that model.
- Recommendation: keep `process.env.GEMINI_MODEL || 'gemini-3.8-flash'` as the default, held in a single constant in the new agent module. `gemini-flash-latest` is the alias fallback if the ID is ever retired.

## Gotchas

- Runtime: stay on the Node.js runtime (default). Do not set `runtime = 'edge'`; the routes use the Supabase server client and ai@7 needs Node >=22.
- `maxDuration`: Next exports it only for the deployment platform to honour (`.../02-route-segment-config/maxDuration.md`). `vercel.json` has no `functions` config. Multi-step Gemini loops can exceed the default, so export `maxDuration` (e.g. 60) in the new route and confirm the Vercel plan allows it.
- Streaming on Vercel works with a plain `Response`; do not buffer or await the whole body before returning.
- Windows: no quirks seen. There is no `npm test` script; run `node --test tests/` (or a single file).
- `npm install` prints audit warnings from transitive packages; not addressed here.
