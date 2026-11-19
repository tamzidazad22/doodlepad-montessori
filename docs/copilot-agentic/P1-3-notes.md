# P1-3 notes: agent loop

Code: `src/lib/copilot/agent/` (`run-agent.ts`, `system-prompt.ts`, `messages.ts`, `model.ts`, `deps.ts`, `index.ts`). Tests: `tests/copilot-agent.test.mjs` (offline, mock model).

## Spike open question: ActionCard emitted after the loop (verified offline)

Pattern: inside `createUIMessageStream({ execute })`, `writer.merge(toUIMessageStream({ stream: result.stream }))`, then `await result.steps`, then `writer.write({ type: 'data-actionCard', ... })`.

- Works: the UI stream stays open until `execute` resolves, so a data part written after awaiting `result.steps` is delivered.
- Ordering gotcha: by default the merged SDK stream emits its own `finish` chunk first, so the card arrives AFTER `finish`. Whether a given client (`useChat`/`readUIMessageStream`) keeps applying parts after `finish` is NOT verified here.
- Safe variant (verified): `toUIMessageStream({ stream, sendFinish: false })`, write the card, then `writer.write({ type: 'finish' })` ourselves. Order is tool parts, `data-actionCard`, then a single `finish`. P1-7 should use this.
- Not verified: real Gemini streaming and a real client consumer.

## Notes for wiring (P1-6)

- `runAgent` never calls a write tool's `run`. Card comes from the tool's `preview(input, ctx)` after `registry.parsePayload`.
- Tool `run` errors are caught by the SDK (tool-error part); the model sees them and the trace records `ok: false`. Model/provider errors throw.
- `cleanConversationalText` is injected through `deps` because the test loader cannot import `tools.ts`.
