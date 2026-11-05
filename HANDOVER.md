# Microschool portal — handover (2026-11-05, session 2)

Continuation of the Doodlepad Microschools operator portal. Read this first, then carry on.
Credential *values* are not written here — they live in the files/services noted below.

## Product / repo / infra
- Multi-tenant ops portal for microschools. Next.js (a **modified** Next.js — read
  `node_modules/next/dist/docs/` before writing framework code; see Traps).
- Repo `tamzidazad22/doodlepad-microschool`, checkout
  `/Users/tamzidazad/Documents/Codebases/doodlepad-microschool`.
- Live at **school.doodlepad.ai** (alias of `doodlepad-microschool.vercel.app`).
- Supabase project **`dfcikdyctsycrmgieigu`** ("Microschool OS", Doodlepad org, Free plan).
  Signups are OPEN and **Confirm email is OFF** (`mailer_autoconfirm: true`) — fine for the
  demo, tighten both afterward.
- People: **Abrar** (`abrarhasan@doodlepad.ai`, GitHub `AlchemistReturns`) is the dev, no
  Vercel/Supabase admin. **Tamzid** owns infra and does not run command lines — the agent runs
  everything end to end.

## Credentials & access (where, not the secret values)
- **Supabase**: CLI is linked (`supabase/.temp/`). Service-role key, anon key and URL are in
  **`.env.local`** at repo root (gitignored — never commit). Service-role bypasses RLS; use it
  via `createAdminClient()` server-side, or REST `"$NEXT_PUBLIC_SUPABASE_URL/rest/v1/..."` with
  the service key as `apikey` + `Authorization: Bearer`.
- **GitHub**: `gh` CLI is logged in as `tamzidazad22`. PRs and merges work directly.
- **Vercel deploy**: must go through the **CLI** — `gitForkProtection` blocks git-triggered
  production deploys. The token needs the **team scope `tazad22`** (team display name
  "tamzid22"). Tokens used this session have either expired or live in a session-scoped
  scratchpad, so **ask Tamzid for a fresh token** (Vercel → Settings → Tokens → Full Account or
  `tazad22`), then:
  `npx vercel deploy --prod --yes --token <TOKEN> --scope tazad22`
  (`--scope tazad22` is the id; the old handover's typo was unrelated — expiry was the real issue.)
- **Production-only env vars** (`RESEND_API_KEY`, `EMAIL_FROM`, `INVITE_TOKEN_SECRET`,
  `NEXT_PUBLIC_SITE_URL`, `PAYMENTS_APP_URL`, `ADMIN_EMAILS` if set) live in Vercel, not `.env.local`.
- **Admin panel** (`/admin`): platform admins are the `ADMIN_EMAILS` allowlist — default
  `['tamzidazad1@gmail.com', 'tazad22@gmail.com']` (see `src/lib/supabase/admin.ts`,
  overridable by an `ADMIN_EMAILS` env var). Only `tamzidazad1@gmail.com` is registered in auth.
  A temporary password was set for it this session (Tamzid has it in chat). To reset: PUT
  `/auth/v1/admin/users/<id>` with `{"password": "..."}` using the service key, or the admin
  panel's own reset button once signed in.
- Supabase dashboard & Namecheap need Tamzid logged in — ask him in the browser pane.

## Shipped this session (all merged to main and live on school.doodlepad.ai)
- **#19** Simplified landing + Microschools logo system. Reusable `src/components/brand/Logo.tsx`
  (inline house+book mark + Plus Jakarta Sans wordmark, `default`/`reversed`). Landing rebuilt on
  the brand system; logo swapped on landing, sidebar, and all auth pages. Old `/logo.png` retired.
- **#20** Admin internal sign-in gate — `/admin` now renders its own navy/emerald gate with an
  inline email/password form instead of bouncing to the client `/login`. (`/admin` added to the
  proxy `PUBLIC_PATHS`; security still enforced by `/api/admin/*`.)
- **#21** Tab title "Doodlepad Microschools" + new favicon (`public/icon.svg` adaptive + regenerated
  `public/icon.png`), set in `src/app/layout.tsx`.
- **#22** Controlled **pilot request flow** (replaces self-serve "Start your pilot"):
  - Public `src/app/pilot/page.tsx` + `PilotRequestForm.tsx` — pilot conditions + lead form.
  - `pilot_requests` table (migration `20261114`), RLS ON with **no policies** (service-role only).
  - `POST /api/pilot-request` (public insert), `/admin/pilot-requests` review page +
    `GET/PATCH /api/admin/pilot-requests`. Landing CTA now → `/pilot`.
- **#23** Admin dashboard interior rebranded onto the brand palette.
- **#24** Admin **Schools (clients) list** at `/admin/schools` (+ `GET /api/admin/schools`), and the
  users list now resolves **every** user to their school + role (operator/teacher/parent/student),
  with a role pill. "Operators" relabelled "users".
- **#25** Sign-out button on all three admin headers.
- Migrations **20261113** (invoice_generation_day) and **20261114** (pilot_requests) applied to prod.

## Pricing (confirmed by Tamzid)
- Pilot = **flat $49/month for 6 months**; includes 3 operator accounts, 5 teachers, under 50
  student/family accounts; done-for-you setup; bi-weekly check-ins. This is on the `/pilot` page.
- **Regular pricing is now confirmed:** Microschool $99/month or $990/year for up to 50 active
  students; Growing Microschool $199/month or $1,990/year for 51–200. Both include the complete
  core platform. Processing fees are separate. Pilot capacity is now up to 50 students.
- Landing + public pricing implementation is on `feat/public-pricing-product-hero`, in the
  isolated writable checkout `/Users/tamzidazad/Claude/Projects/Doodlepad/microschool-marketing`.
  See `docs/landing-pricing-handoff.md` for exact changes and verification. It is **not live**:
  push/deploy failed on network restrictions, and visual QA is still required. Tamzid explicitly
  requested commit, push and deployment for this change after verification.

## Does the landing showcase match what's built? (feature readiness)
The landing promises **Billing, Communication, Progress, Scheduling**. All four are genuinely
implemented in the codebase (routes + APIs + tables all present) — not vaporware. Caveat: none of
these have been QA'd end-to-end per role recently (the standing risk), so treat "built" as "code
exists," and walk each role before leaning on it in a pilot.

- **Billing — built, strongest.** `invoices` + recurring tuition (`20261109`), reminders
  (`/api/invoices/[id]/remind`), offline payment, and **Stripe Connect** (`/api/stripe/connect`,
  `webhooks/stripe`, `invoice_checkouts`, `school_payment_accounts`). Dashboards: `billing`,
  `parents/billing`. **Gap: online payments need Stripe keys + each school's Connect account wired
  up** (there's a `simulate-payment` route, so test/offline works without it). Confirm live-readiness.
- **Communication — built, but announcement/broadcast only.** `announcements` + `class_announcements`,
  `/api/announcements`, pages `teacher-messages` / `student-messages` / `parents/messages`.
  **Gap: there is NO 2-way messaging/conversation table** — it's school-to-family broadcasts + school
  updates. If the pilot needs parent↔school direct messaging (Sasha asked for "neutral third-party
  messaging"), that's **not built yet** and would be net-new.
- **Progress — built.** `assignments`, `assignment_submissions`, `grades`, `quizzes`,
  `quiz_attempts`, `courses`; pages `learning-progress`, `teacher-progress`, `student-learning`,
  `teacher-learners/[id]`, `student-work`. Verify the parent-facing progress view specifically.
- **Scheduling — built.** `schedules`, `classes`, `sessions`; pages `scheduling`, `classes`,
  `sessions`, `parents/schedule`. Verify weekly routine + per-role visibility.
- **Also present (beyond the 4 tiles):** AI lesson planning (`/api/ai/lesson-plan`, `lesson-planning`),
  curriculum generation (`/api/curriculum/*`), families + invitations + student username login,
  forms, staff/teacher management, onboarding, student/parent portals.

**Net new work still needed for the showcase to be fully true:** (1) wire up/verify live Stripe
payments per school; (2) decide whether real 2-way messaging is required and build it if so;
(3) end-to-end QA of all four pillars across operator/teacher/parent/student before the pilot.

## Open items
1. **Landing + pricing release** — complete desktop/mobile visual QA, push the topic branch,
   open the PR and deploy the verified changes. See `docs/landing-pricing-handoff.md`.
2. **Security cleanup** — revoke the Vercel deploy token used this session; **rotate `RESEND_API_KEY`**
   (pasted plaintext in an earlier session).
3. **Mystery `zz-e2e-*` users/schools** in production auth (4 users, 2 schools) — something points E2E
   tests at prod. Unresolved. Two empty orphan schools ("Dawah"/"Dawahnet") safe to drop.
4. **Supabase Free plan** has auto-paused before — a pause kills live demos.
5. **Invitation email** (Resend domain `mail.doodlepad.ai`) verification was Abrar's step, unconfirmed.
6. Tighten signups + Confirm email after the pilot phase.

## Traps / techniques (read before touching these)
- **Deploy is CLI-only** (gitForkProtection). See Credentials above.
- **Migration hold-back technique.** `supabase/migrations` has several files sharing a date prefix
  (20260704/05/06/08 and 20261008×7). The CLI keys history by prefix, so a plain `supabase db push`
  tries to re-run already-applied files. To push a new migration: move aside every file whose prefix
  duplicates another (keep exactly one per prefix + the new file), `npx supabase db push --linked
  --dry-run` (confirm only the intended migrations list), push, then move the files back. Always
  restore the moved files (a trap/EXIT handler) — Codex/Claude run in parallel and rely on them.
- **The middleware is `src/proxy.ts`** (not `middleware.ts`) in this modified Next.js. Page auth
  redirects come from `routeDecision` in `src/lib/auth/route-guard.ts`; public pages are in
  `PUBLIC_PATHS`. `/api` is excluded from the proxy (routes self-authorize).
- **Never `rm -rf .next` while the dev server is running** — it corrupts the running turbopack build
  (MODULE_NOT_FOUND / missing routes-manifest). Stop the server first, or just restart it after.
- `AGENTS.md`: deploy and run DB migrations **only when Tamzid explicitly says so**; commit to a topic
  branch and open a PR per change.
- `pilot_requests` (and `families`) are RLS-deny-by-default — reachable only via service-role APIs.
- Never remove worktrees/branches — parallel agents run on these repos.

---

## ABC Montessori — demo held 2026-11-05 (first real pilot prospect)

The demo happened and went well. Raj Vekaria offered to pilot and to advise on product-market fit.
**The deliverable is no longer a live demo — it is a seeded test account Raj logs into himself.**

> **Commitment: send Raj a seeded test account, credentials and link by 30 Nov 2026.**

He reviews from end of November, during his own enrolment campaign. If the pilot convinces him he
targets a **July 2027** rollout — summer only, to avoid mid-year disruption.
Attendees: Raj Vekaria (rajvekaria@abcmontessori.com), Tamzid, Dhvani Bhavsar, Abrar.
MeetGeek recording: https://app.meetgeek.ai/meeting/046e0d85-0083-4b1c-9c5d-bf7ab70de678

### What the school actually is (drives the seed data)
- **Two separate operations under one school: childcare and elementary.** Different regulatory
  requirements, different reporting. Raj keeps them separate deliberately.
- **Peel Region, Ontario** → `America/Toronto`, **CAD**. Must produce audited reconciliations for
  the Region.
- Current stack: **Brightwheel** (childcare billing, enrolment, parent messaging; taking staff
  sign-in/out → payroll, childcare payroll moving there by January), **Tuio** (elementary
  admissions + tuition, 4 years), **ADP** (payroll since 2003), **Sage** (accounting),
  **Stripe** (under Brightwheel).
- Stated pain: **logging into multiple portals**, and allocating revenue/expense across the two
  operations.

### Their calendar — the seeded account should look like this
- **15 Nov**: re-enrolment opens for existing elementary students, runs to mid-January.
- **15 Jan**: new-student admissions open.
- An accepted enrolment generates an invoice with an **initial instalment plus book fees**, then
  **monthly instalments September through June**.
- Staff schedules are **fixed for the year** with pre-assigned hours; ratios and variable hours
  drive staffing needs.

### Commitments made in the meeting
1. **[Tamzid] Seeded test account + credentials + link to Raj by 30 Nov.** The deliverable.
2. **[Tamzid] Research Tuio and Brightwheel workflows; assess integration feasibility.** Research,
   not a build task, at this stage. No code exists.
3. [Raj] Reviews and gives feedback from end of November onward.

### Product gaps this surfaced (decide before seeding)
- **Our billing model does not match theirs.** We draft one monthly invoice per family at a flat
  `schools.monthly_fee` per child, from a configurable day, for the coming 1st. Raj needs a
  **Sept–June term with a non-uniform initial instalment and book-fee line items**. The seeded
  account will be judged on whether the invoices look like his. This is the biggest fit gap.
- **No enrolment / re-enrolment flow at all.** His year *starts* with one on 15 Nov.
- **No childcare-vs-elementary separation.** We model one school, one set of classes. His core
  reporting need is splitting the two.
- **No staff attendance or payroll** — Brightwheel is taking that; we claimed scheduling and
  staffing views only. Do not over-promise here.
- 2-way parent↔school messaging is still **not built** (broadcasts only) — see the readiness
  section above.

### Seed data still blocked on facts
School display name, class names and the teacher for each, student count and whether names are real
or placeholders, the actual tuition/book-fee figures, and whether this replaces
"Doodlepad Demo Microschool" or sits beside it. **Do not invent a real school's roster.**
