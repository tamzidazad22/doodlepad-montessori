# Demo end-to-end script

Drives the running app the way the Copilot panel does: real Next routes, real Supabase session
cookies, real RLS and triggers, live Gemini. It refuses to run unless the signed-in operator's
school is exactly "Sunflower Microschool (DEMO)", and every service-role read filters by that school id.
It WRITES to the demo school (class, student, session, curriculum), so reset the demo afterwards.

## Required environment

- `DEMO_OPERATOR_PASSWORD`, `DEMO_TEACHER_PASSWORD`, `DEMO_TEACHER2_PASSWORD`, `DEMO_PARENT_PASSWORD`
  (shell environment only, never in a file).
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` from `.env.local`.
- The app running (default `http://localhost:3000`) against the same Supabase project.

## Run

PowerShell:

    $env:DEMO_OPERATOR_PASSWORD='...'; $env:DEMO_TEACHER_PASSWORD='...'; $env:DEMO_TEACHER2_PASSWORD='...'; $env:DEMO_PARENT_PASSWORD='...'
    node scripts/demo-e2e.mjs --verbose

bash:

    DEMO_OPERATOR_PASSWORD=... DEMO_TEACHER_PASSWORD=... DEMO_TEACHER2_PASSWORD=... DEMO_PARENT_PASSWORD=... \
      node scripts/demo-e2e.mjs --only=create

Options: `--base=URL`, `--only=<text>` (scenario id or name), `--verbose`, `--keep` (no-op; nothing is cleaned up),
`--help`. Exit code 1 if any check fails, 2 if it could not start. Expect about 3 to 6 minutes and
roughly 20 to 30 model-backed requests (more when a scenario retries or answers a follow-up).

## Scenarios

- a, b: greeting streams text, one `finish`, no card; several deltas, `start` first and `finish` last.
- c: schedule summary card (link only), mentions the double-booking and Maker Studio's empty next week.
- d: child reports for Elsa Johansson (low attendance) and Chidi Okafor (upward); no private marker, email or UUID.
- e: missing forms and tuition replies; no write card except `draft_form_template`.
- f: create "E2E Test Class" with Priya; confirm; row exists with Priya in `guide_ids` (real `validate_school_class`).
- g: add Anaya Patel to that class; confirm; id in `student_ids`, `version` incremented.
- h: add Noor Ahmed to the Okafor family, Grade 2; confirm; row, family, admission status; message claims no email.
- i: schedule Ramp Races for Maker Studio next Tuesday 10am New York; card shows names; `learning_sessions` row at the expected UTC.
- j: starter curriculum; plan and its starter activity exist.
- k: teacher scoping: report works, no create/add cards, forged `create_class` execute is 403, teacher 2 cannot see Minh Nguyen.
- l: parent gets 403. m: unauthenticated 401, bad body 400, 5000 chars 400. n: JSON route returns `{reply}`.
- o: replies are model-like (a `schedule_summary` card appeared, which the offline path cannot produce).

## After the run

    node scripts/demo-seed/seed.mjs --reset --yes-seed-production
