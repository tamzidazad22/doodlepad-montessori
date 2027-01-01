# Codex Operating Manual — Doodlepad Montessori

*For Codex and other worker agents. [`AGENTS.md`](AGENTS.md) is the governing protocol; if this
file and `AGENTS.md` ever disagree, `AGENTS.md` wins.*

## 1. Product in one paragraph

Doodlepad Montessori (`montessori.doodlepad.ai`) runs Montessori schools for ages 0-6: Nido,
Toddler and Primary (3-6) environments. It covers families and enrollment, attendance and the door
kiosk, daily care, health and safety, licensing, tuition and billing (including the MA EEC
childcare subsidy), staff time and payroll, and family communication. Design partner: Sage
Montessori. Use Montessori terms: age range, environment, plane of development, guide. Tuition
programs (half, full and extended day) are fine; do not bring back microschool or campus
concepts.

Architecture: [`HANDOVER.md`](HANDOVER.md). Roadmap: [`ROADMAP.md`](ROADMAP.md). Current phase:
[`docs/montessori/phase-0-plan.md`](docs/montessori/phase-0-plan.md).

## 2. How work is organized

- The main agent is the Scrum Master and architect. It writes tickets and verifies results;
  workers (Codex, Claude, then Antigravity agents when quota runs out) write the code and tests.
- A ticket names its scope, files, acceptance criteria and what not to touch. Stay inside it.
- Report back with the branch, commit hashes, what changed, and the verification results.
- Run every command with a bounded timeout. Never wait on unbounded polling loops.

## 3. Rules

1. **Tenant safety.** Every query is scoped by `school_id`. A change requested for one school
   must not alter other schools. Changes to shared surfaces (navigation, layouts, `lib/modules.ts`
   defaults, shared tables, auth and roles) need the Tenant Impact & Blast Radius Briefing from
   `AGENTS.md` and explicit human approval before they land. `node scripts/check-tenant-blast-radius.mjs`
   generates the report.
2. **Brand.** Follow [`BRAND_GUIDELINES.md`](BRAND_GUIDELINES.md): Plus Jakarta Sans, navy primary
   buttons, emerald only for active / selected / live states, slate neutrals, 13px card radius,
   sentence-case labels, user-facing copy. The wordmark is "Doodlepad". No sparkles, wands or
   "AI-powered" copy (`tests/no-sparkles.test.mjs` enforces the icons).
3. **Next.js 16.** APIs differ from older versions. Read the guide in
   `node_modules/next/dist/docs/` before writing Next code. The request guard is
   `apps/web/src/proxy.ts`, not `middleware.ts`. Do not delete `.next` while the dev server runs.
4. **Database.** Add migrations under `supabase/migrations/`; never edit an applied one. Prefer
   additive, nullable changes. Do not run migrations against production unless the user asks.
5. **No regressions.** Do not weaken or delete assertions to make tests pass. Removing a test is
   only acceptable together with the feature it covers.

## 4. Verify before you commit

```bash
pnpm --filter @doodlepad/web exec tsc --noEmit   # no new errors vs baseline
cd apps/web && pnpm test                         # no new failures vs baseline
cd apps/web && pnpm build                        # must pass
```

The baseline of known failures is in
[`docs/montessori/phase-0-baseline.md`](docs/montessori/phase-0-baseline.md). `next build` ignores
type errors, so `tsc` is the type gate.

## 5. Versioning, commits and deploys

- Every PR that merges to `main` bumps the version in all three places, kept in sync:
  root `package.json`, `apps/web/package.json`, `apps/web/src/lib/version.ts`
  (`tests/version.test.mjs` checks this). Patch for fixes, minor for features, major for
  breaking changes. Never create tags by hand; release-on-merge does it.
- Commit verified work on a topic branch and stop. Open a PR only when the user asks.
- Deploy and run production migrations only when the user explicitly says so.
- Schools are created only by platform admins at `/admin/schools`; there is no self-serve signup.
