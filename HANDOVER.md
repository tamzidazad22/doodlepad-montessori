# Microschool portal — handover (2026-11-10, session 3)

Continuation of the Doodlepad Microschools operator portal. Read this first, then `AGENTS.md`
and `BRAND_GUIDELINES.md`, then carry on. Credential *values* are not written here — they live in
`.env.local` (gitignored) and the services noted below.

## Product / repo / infra
- Multi-tenant ops portal for microschools (roles: operator / teacher_guide / parent / student).
  Next.js (a **modified** Next.js — read `node_modules/next/dist/docs/` before writing framework
  code; see Traps).
- Repo `tamzidazad22/doodlepad-microschool`, checkout
  `/Users/tamzidazad/Documents/Codebases/doodlepad-microschool`. `main` is production.
- Live at **school.doodlepad.ai** (alias of `doodlepad-microschool.vercel.app`). Vercel team
  scope **`tazad22`** (display "tamzid22", Hobby plan), functions region **iad1** (us-east-1).
- **Supabase project `ezxxuxbrqzvgsgnfsufj`** ("Microschool OS East", **us-east-1**, Doodlepad org
  `odlulutcenaoahhbimdi`, Free plan). The old Oregon project `dfcikdyctsycrmgieigu` was **migrated
  to East and then DELETED (2026-11-06)** — there is no fallback. Tamzid will **never upgrade to
  Pro**; all fixes must be free.
- People: **Abrar** (`abrarhasan@doodlepad.ai`, GitHub `AlchemistReturns`) is the dev — no
  Vercel/Supabase admin. **Tamzid** owns infra and **does not run command lines** — the agent runs
  everything end to end (build, migrate, deploy).

## Credentials & access (in `.env.local`, gitignored — never commit)
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` — East
  project. Service-role bypasses RLS; use via `createAdminClient()` server-side, or REST
  `"$NEXT_PUBLIC_SUPABASE_URL/rest/v1/..."` with the service key as `apikey` + `Authorization: Bearer`.
- `SUPABASE_DB_URL` — direct Postgres for running SQL migrations (session pooler). Apply a
  migration with: `psql "$SUPABASE_DB_URL" --single-transaction -v ON_ERROR_STOP=1 -f <file.sql>`.
- `VERCEL_TOKEN` — deploy token (scope `tazad22`).
- **GitHub**: `gh` CLI logged in as `tamzidazad22`. PRs/merges work directly.
- **Admin panel** (`/admin`): platform admins = `ADMIN_EMAILS` allowlist, default
  `['tamzidazad1@gmail.com','tazad22@gmail.com']` (`src/lib/supabase/admin.ts`, env-overridable).
- **Demo accounts** (school "Doodlepad Demo Microschool"), password **`Doodle-Demo-2025`**:
  `operator@doodlepad.demo`, `guide@doodlepad.demo` (teacher), `parent@doodlepad.demo`,
  `student@doodlepad.demo`.
- **Production-only env vars** live in Vercel, not `.env.local`: `RESEND_API_KEY`, `EMAIL_FROM`,
  invite/stripe secrets, `NEXT_PUBLIC_SITE_URL`, etc.
- Supabase dashboard & DNS need Tamzid logged in — ask him in the browser pane.

## How to deploy (CLI only)
`gitForkProtection` blocks git-triggered prod deploys, so **always** deploy from the CLI:
```
npx vercel deploy --prod --yes --token "$VERCEL_TOKEN" --scope tazad22
```
**Gotcha (hit merging Abrar's #36):** a CLI deploy is **BLOCKED** ("commit author doesn't have
permission to create deployments") when `main`'s HEAD commit was authored by an external
contributor — squash-merging their PR puts *their* authorship on HEAD. Fix: add one commit
authored by Tamzid on top of main before deploying:
`git commit --allow-empty -m "chore: re-trigger production deploy"` (git `user.email` must be
`tazad22@gmail.com`), push, then deploy. Only `tazad22@gmail.com`-authored HEADs deploy.
Check a deploy's real state: `GET https://api.vercel.com/v13/deployments/<url>?teamId=tazad22`
(`readyState` + `readyStateReason`); `vercel ls` can show stale `UNKNOWN`.

## Shipped since last handover (all merged to main + live)
- **East region migration** (Oregon → us-east-1) — portal slowness was latency not capacity; same
  region as Vercel iad1 fixed public-page TTFB. Oregon project deleted.
- **#32** dedupe `auth.getUser()` across all 26 dashboard pages via React-cached
  `getRequestUser()` (`src/lib/auth/request-user.ts`); layout + page now share one auth round-trip.
- **#33** group-level `(dashboard)/loading.tsx` skeleton — instant feedback on navigation (the real
  "feels slow" fix; raw warm TTFB ~0.3–0.5s is at the free-tier floor, cold start ~1.25s).
- **#34** untrack a stray zip; ignore `*.zip`.
- **#35** admin **Schools** page is now a single-column **list** (`src/app/admin/schools/page.tsx`).
- **#36** **School enrolment** (Abrar) — **LIVE, migration `20261115_enrolment.sql` applied to East**:
  - Public `/enrol/<token>` (no login, `noindex`): parent + up to 6 children, photos, consents,
    payment prefs, waiver/terms, signature. Hardened: honeypot, per-form (60/hr) + per-email (3/day)
    rate limits, magic-byte image validation, private `enrolment-photos` bucket (auto-created),
    body-size cap. Endpoint `POST /api/enrol/[token]`.
  - Operator **Enrolment** tab (under People): open/close applications, copy share link, edit form
    wording; review queue; **Approve** finds-or-creates the family by email, adds children (dedup by
    name+DOB), sends invitation (new family) or approval email (existing login). Archived-family
    approval is blocked until reactivated.
  - Tables `enrolment_forms` / `enrolment_applications` are **RLS-on with no policies**
    (service-role only). The form starts **closed** — operator opens it from the tab when ready.

## Pricing / pilot (confirmed by Tamzid, current copy)
- **Pilot is 3 months** (not 6), flat pilot rate, **not self-serve** — sold first, then set up for
  the school (no self-serve account creation). Includes up to 3 operator accounts, 5 teachers, 50
  students (+ parent accounts), **"unlimited customizations, built with you"**, done-for-you setup.
  Public `/pilot` page is a controlled lead-capture form (`pilot_requests` table, service-role only;
  review at `/admin/pilot-requests`).
- Regular: **Microschool $99/mo or $990/yr** (≤50 active students); **Growing $199/mo or $1,990/yr**
  (51–200). Public `/pricing`.
- Landing hero: **"Run your whole microschool from one simple place."** Keep the Doodlepad brand
  system (Plus Jakarta Sans, navy `#0F172A`, emerald `#10B981`; "Doodlepad" never "DoodlePad").

## Feature readiness (does the landing match what's built?)
Landing promises **Billing, Communication, Progress, Scheduling** — all four have routes + APIs +
tables (not vaporware), but treat "built" as "code exists"; walk each role before a pilot.
- **Billing — strongest.** `invoices` + recurring tuition, reminders, offline payment, Stripe
  Connect. **Gap: online payments need Stripe keys + each school's Connect account wired.**
- **Communication — broadcast only.** `announcements`/`class_announcements`. **No 2-way messaging
  table** — if a pilot needs parent↔school direct messaging, that's net-new.
- **Progress — built.** assignments/submissions/grades/quizzes/courses. Verify the parent-facing view.
- **Scheduling — built.** schedules/classes/sessions. Verify weekly routine + per-role visibility.

## Open items (priority order)
1. **ABC Montessori seeded test account for Raj Vekaria — due 30 Nov 2026 (THE deliverable).** See
   the section below. Still blocked on school facts; do not invent a real roster. The new enrolment
   flow now covers his "year starts with (re-)enrolment on 15 Nov" need.
2. **East project auth config is NOT done** (carried over from the migration). Set in Supabase dash:
   Site URL `https://school.doodlepad.ai`, redirect URLs, **SMTP → Resend** (otherwise
   password-reset and invite emails won't send), autoconfirm, signups policy.
3. **Supabase CLI is unlinked** — `supabase/.temp/project-ref` still points at the deleted Oregon
   ref. Either re-link to East (`supabase link --project-ref ezxxuxbrqzvgsgnfsufj`) or just apply
   migrations with `psql "$SUPABASE_DB_URL"` (preferred; avoids the hold-back dance below).
4. **Security cleanup** — rotate `RESEND_API_KEY` (pasted plaintext in an earlier session).
5. **Billing model fit gap for ABC** — we draft one flat monthly invoice per family; Raj needs a
   **Sept–June term with a non-uniform initial instalment + book-fee line items**. Biggest fit gap.
6. **`zz-e2e-*` users/schools in prod** — something points E2E tests at prod (unresolved). Empty
   orphan schools "Dawah"/"Dawahnet" are safe to drop.

## Traps / techniques (read before touching these)
- **Deploy is CLI-only** + the external-author HEAD gotcha — see "How to deploy".
- **Migrations: prefer `psql "$SUPABASE_DB_URL" -f <file>`.** `db.<ref>.supabase.co:5432` (direct)
  is **IPv6-only and refuses connections for a while after a DB password reset** — use the session
  pooler host already baked into `SUPABASE_DB_URL` (`aws-0-us-east-1.pooler.supabase.com:5432`, user
  `postgres.<ref>` — note **aws-0**, not aws-1). The project REST/auth staying 200 over HTTPS means
  the project is up even when 5432 refuses.
- **CLI migration hold-back** (only if you use `supabase db push` instead of psql): several files
  share a date prefix (20260704/05/06/08, 20261008×7). The CLI keys history by prefix, so push
  tries to re-run applied files. Move aside every duplicate-prefix file (keep one per prefix + the
  new file), `supabase db push --linked --dry-run` to confirm, push, then **always restore** the
  moved files (parallel agents rely on them).
- **The middleware is `src/proxy.ts`** (not `middleware.ts`). Page auth redirects come from
  `routeDecision` in `src/lib/auth/route-guard.ts`; public pages are in `PUBLIC_PATHS` (exact match
  or `<path>/` prefix — so `/enrol` is public but `/enrolment` is NOT). `/api` is excluded from the
  proxy (routes self-authorize via `requireOperatorSchool()` etc.).
- **Never `rm -rf .next` while the dev server is running** — corrupts turbopack (MODULE_NOT_FOUND).
- `AGENTS.md`: deploy and run DB migrations **only when Tamzid explicitly says so**; commit to a
  topic branch, open a PR per change. Tamzid merges his own PRs; the agent opens + merges.
- RLS-deny-by-default tables (`pilot_requests`, `enrolment_forms`, `enrolment_applications`,
  `families`) are reachable only via service-role APIs.
- Never remove worktrees/branches — parallel agents (Claude + Codex) run on these repos.
- **Tests**: `node --test tests/*.test.mjs` (no `npm test` script). `npx tsc --noEmit` for types.

---

## ABC Montessori — demo held 2026-11-05 (first real pilot prospect)

The demo went well. Raj Vekaria offered to pilot and advise on PMF.
**The deliverable is a seeded test account Raj logs into himself.**

> **Commitment: send Raj a seeded test account, credentials and link by 30 Nov 2026.**

He reviews from end of November during his own enrolment campaign. If convinced he targets a
**July 2027** rollout (summer only, to avoid mid-year disruption).
Attendees: Raj Vekaria (rajvekaria@abcmontessori.com), Tamzid, Dhvani Bhavsar, Abrar.
MeetGeek recording: https://app.meetgeek.ai/meeting/046e0d85-0083-4b1c-9c5d-bf7ab70de678

### What the school is (drives the seed data)
- **Two operations under one school: childcare and elementary** — different regulations/reporting,
  kept separate deliberately.
- **Peel Region, Ontario** → `America/Toronto`, **CAD**. Must produce audited reconciliations.
- Current stack: **Brightwheel** (childcare billing/enrolment/messaging + staff sign-in/out →
  payroll), **Tuio** (elementary admissions + tuition), **ADP** (payroll), **Sage** (accounting),
  **Stripe** (under Brightwheel).
- Pain: **logging into multiple portals**; allocating revenue/expense across the two operations.

### Their calendar (seeded account should mirror this)
- **15 Nov**: re-enrolment opens for existing elementary students → mid-January.
- **15 Jan**: new-student admissions open.
- Accepted enrolment → invoice with an **initial instalment + book fees**, then **monthly
  instalments September–June**.
- Staff schedules **fixed for the year**; ratios + variable hours drive staffing.

### Commitments
1. **[Tamzid] Seeded test account + credentials + link to Raj by 30 Nov.** The deliverable.
2. **[Tamzid] Research Tuio & Brightwheel workflows; assess integration feasibility.** Research only.
3. [Raj] Reviews and gives feedback from end of November onward.

### Product gaps this surfaced (decide before seeding)
- **Billing model mismatch** (see Open item 5) — the biggest fit gap; invoices must look like his.
- **Childcare-vs-elementary separation** — we model one school/one set of classes; his core
  reporting need is splitting the two.
- **No staff attendance/payroll** — Brightwheel owns that; don't over-promise.
- **2-way parent↔school messaging still not built** (broadcasts only).

### Seed data still blocked on facts
School display name, class names + teacher per class, student count and whether names are
real/placeholder, actual tuition/book-fee figures, and whether this replaces or sits beside
"Doodlepad Demo Microschool". **Do not invent a real school's roster.**
