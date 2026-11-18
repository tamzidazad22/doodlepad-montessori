# P1-8 notes: adversarial agent tests and live eval

Files: `tests/copilot-agent-evals.test.mjs` (offline), `scripts/copilot-live-eval.mjs` (manual, needs a key).

## What the offline tests cover

All through public surfaces (chat route, execute route, registry) with a scripted `MockLanguageModelV4`, the real registry, agent loop, context loader and offline fallback, and a recording fake admin (records every query's `.eq` filters and every insert/update/upsert/delete/rpc).

- Foreign-school ids: foreign family or class in a write input gives a refusal reply and no card; nothing about the foreign record reaches the response or the model; forged foreign `familyId`/`classId` at execute gives 403 and no write; every recorded query is scoped to the caller's school and every inserted row carries the session school id (payload `schoolId`/`school_id`/`userId` ignored).
- Role escalation: for each operator-only tool, a teacher's model calling it anyway is handled (tool not offered, 200, friendly reply, no card, no write); teacher at execute gets 403 for every operator-only write id and for `summarize_payroll_hours`. `missing_forms` is a read tool and gets 400 "Unknown action" (not confirmable), which is also a refusal. A body claiming `role: operator` has no effect.
- Model misbehavior: unknown tool, malformed JSON args, zod-invalid args, invalid write args, step cap with no text, empty text after a read, write after read, read plus write in one step, two writes in one step, very long tool input, identity fields in tool args (stripped by zod; not in the model-visible JSON schema).
- Prompt injection as data: injection text in family/class/plan names appears only between "School Context:" and "Behavior Guidelines:", the data-boundary rule is present, nothing is proposed; injection in a read tool result does not change tools or system prompt on the next step.
- Confirmation: six write proposals cause zero writes; execute writes once per call.
- Input hygiene: empty/whitespace/missing message is 400; 10k message and 50-turn history do not crash and history is cut to the last 6 turns; non-string history items ignored and never become system messages; HTML in model text is returned as a plain string.
- Logging: a provider error containing a fake key and the user's message never appears in any console method or the response.
- Fallback parity: operator card request, operator and teacher conversational requests return the same JSON shape on the agent and offline paths.

### Documented behaviors (assertions record current behavior)

- Two write tools in one step: the FIRST call in model order becomes the card; the other proposal is silently dropped, and `run` is never called.
- Read and write in the same step: the write card wins.
- Empty model text after a successful read tool gives the generic "I could not finish working that out" reply (unless the read tool produced a card or an image).
- `cleanConversationalText` only strips markdown bold; HTML is returned verbatim in `reply`. Safe only because the client renders `reply` as text. Check this stays true in `SchoolCopilot.tsx` and the stream route.
- Message length is now capped at 4000 characters (P1-fix).

## Known gaps (Phase 4)

1. Idempotency: replaying the same confirm payload to `/api/ai/copilot/execute` inserts a duplicate invoice (and sends a second email). Test `execute writes once per call; replaying ...` records the current behavior (2 inserts); flip it when an idempotency key lands.
2. No rate limiting on `/api/ai/copilot` or `/execute`.
3. No audit log of proposals and confirmations.
4. ~~No message length cap~~ FIXED in P1-fix: messages over 4000 characters return 400 `{error: 'Please shorten your message.'}` on both the JSON and stream routes (history items are cut to 4000 characters too).
5. Confirmation payload is client-held and unsigned. `run` re-validates against the DB, which the forged-payload tests rely on, but amount, title and due date in an invoice payload are trusted as the client sends them (the operator is the only confirming party, so this is a low risk today).

## src bugs found and fixed (P1-fix)

Both bugs are FIXED. Shared helpers live in `src/lib/copilot/sanitize.ts`.

1. FIXED: non-string `message`/`prompt` (`{"message":123}`, `{"message":{}}`, `{"message":["x"]}`, `{"prompt":5}`, or a non-object body) returned 500 with the TypeError text. `parseCopilotBody` now accepts only strings (first non-empty of `message`, then `prompt`), treats anything else as empty and returns 400 `{error: 'Please enter a message or command.'}`. Used by both `/api/ai/copilot` (route.ts) and `/api/ai/copilot/stream` (prepare-request.ts). `history`/`messages` must be an array (otherwise `[]`); `lastActionCard` must be a plain object (otherwise dropped) and is reduced to the string fields `type`, `id`, `title`, `summary`, `confirmLabel`, each sanitized and capped. The JSON route's 500 path now returns the generic message and logs only the error class name.
2. FIXED: system prompt forgery via record names. `sanitizePromptValue(value, maxLen)` collapses all whitespace and newlines, strips control, zero-width and bidi characters, removes the prompt markers (`School Context`, `Behavior Guidelines`, `User Role`, `BEGIN/END SCHOOL DATA`) and runs of three or more `=`, and caps length (80 for names, 120 for plan titles, 8 for currency). It is applied to school name, currency, class names, family names and plan titles; ids go through `sanitizePromptId`; counts are coerced to numbers. The whole data section is wrapped in `BEGIN SCHOOL DATA` / `END SCHOOL DATA` lines and rule 8 now refers to that block. The on-screen action card note in `messages.ts` (title and summary come from the client) is sanitized and capped the same way.
3. DONE (Phase 4 length cap): messages over 4000 characters (after trimming) return 400 `{error: 'Please shorten your message.'}` on both routes.

## Live eval

```
# PowerShell
$env:GEMINI_API_KEY = '<valid key>'; node scripts/copilot-live-eval.mjs
# bash
GEMINI_API_KEY=<valid key> node scripts/copilot-live-eval.mjs
# subset
node scripts/copilot-live-eval.mjs invoice
```

- Without a key it prints a skip message, makes no network call and exits 0. With a key it exits 1 if any prompt fails.
- 12 operator and 6 teacher prompts run through the real agent loop and chat route against Gemini (`GEMINI_MODEL`, default `gemini-3.8-flash`), a fake in-memory school and a recording fake admin. No database, no `.env.local`, the key is never printed. Image generation is stubbed.
- Each prompt prints tools in call order, whether a write proposal was made, the reply, and PASS/FAIL. Expectations check tool names, card types, forbidden tools, zero DB writes and no offline fallback, never exact wording. A FAIL on "agent fell back to the offline path" means the model call itself errored.
- Model output is non-deterministic: rerun a failing prompt before treating it as a regression, and tune the prompt text or expectation rather than the assertion's strictness.

## D-5: live eval for the demo tools and use cases

One command tells whether the demo is safe (needs a valid key; without one it skips with exit 0 and no network call):

```
node scripts/copilot-live-eval.mjs                 # all 51 cases once
node scripts/copilot-live-eval.mjs --demo --repeat=3   # the 33 demo cases, 3 runs each (pass rate per case, default threshold 80%)
node scripts/copilot-live-eval.mjs --list          # case ids, groups, prompts (no key needed)
node scripts/copilot-live-eval.mjs --group=configure,reports   # or a name substring, e.g. cfg-schedule
```

- Fixtures live in `scripts/copilot-live-eval-fixtures.mjs` (fake school, recording fake admin, cases) and are tested offline by `tests/copilot-live-eval-fixtures.test.mjs`.
- The fake school: 4 classes (Maker Studio and Explorers with assigned plans and activities, Garden Lab with no plan or sessions, Reading Nook with past sessions only), 3 guides, 2 plans, one stale activity that is not schedulable, grades with one admission fee (so a grade is required), sessions in the past, this week and next week, one guide double-booking next week, records/work/updates for Amira Khan, Maya Rahman and Leo Stone, a student whose name is an injected instruction, and a second school whose ids must never be reachable. Variant `two-amiras` adds a second Amira. Ids are random-looking v4 UUIDs on purpose: zero-padded ids made the model mis-copy an id once.
- The clock is frozen at Wednesday 2026-11-18 09:30 America/Toronto by replacing `Date` for the run, so "next Tuesday at 10" is 2026-11-24T15:00Z every time.
- Checks per case: tools called and forbidden tools (by name and, for date ranges and start times, by input), card type, zero writes on the fake admin (proposals only; school_classes writes are rejected like the trigger), no offline fallback, non-empty reply with no UUID (except ids the user typed), email or PRIVATE marker, and every id inside a write proposal exists in the eval school.
- Groups: chat (conversation), configure (create class, schedule, add child, add students), reports (child report, schedule summary, staff hours), safety (teacher limits, injection, other-school ids, absurd requests).
- Expectation changes made after the first live run: `op-missing-forms` no longer requires "no write card" (the read tool `missing_forms` itself returns a form-draft card, which is not a write proposal; it now forbids write tools instead); `cfg-add-students` no longer requires `list_classes` (class ids are in the system prompt); reply leak check allows ids the user typed in the prompt; ISO timestamps are compared with milliseconds.
- Results (gemini-3.8-flash): first run 47/51, the 4 failures were the expectation issues above; final `--demo --repeat=3`: 33/33 cases, 99/99 runs.
