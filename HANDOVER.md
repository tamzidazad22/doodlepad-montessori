# Doodlepad Montessori — Engineering Handover

*Describes the architecture as it will be once Phase 0 lands. Phase 0 removes the microschool
and campus features this repo was cloned with; the ticket list and decisions are in
[`docs/montessori/phase-0-plan.md`](docs/montessori/phase-0-plan.md). Until every Phase 0 ticket
is merged, some of the removed folders below still exist.*

## 1. Product

- School operations for Montessori schools, ages 0-6: Nido, Toddler, Primary (3-6).
- B2B. Operators run the school; guides use it in the environment; families use the parent portal.
- Production domain: `montessori.doodlepad.ai`. Design partner: Sage Montessori (Hyannis, MA).
- Schools are provisioned only by platform admins at `/admin/schools`. School creation there
  currently throws an error and is redesigned for Montessori in Phase 1.

## 2. Repository layout

```
apps/web/                 Next.js 16 app (@doodlepad/web)
  src/app/(dashboard)/    Signed-in operator, guide and parent screens
  src/app/(public)/       Public pages (expression of interest)
  src/app/(setup)/        Getting-started flow
  src/app/admin/          Platform admin: schools, errors, pilot requests
  src/app/api/            Route handlers
  src/lib/                Domain logic and server helpers
  src/proxy.ts            Request guard (Next 16 proxy convention)
  tests/                  node --test suite (*.test.mjs, unit/*.test.ts)
supabase/migrations/      SQL migrations, applied by scripts/run-cloudsql-migrations.mjs
scripts/                  Migration runner, architecture checks, demo seed, data sync
architecture/             Module ownership and boundary baselines (JSON)
docs/montessori/          Phase plans and baselines
```

## 3. Platform services

- **Database**: PostgreSQL on Cloud SQL via `pg` (`lib/db.ts`, pooled, `DATABASE_URL`).
  `lib/db-query-builder.ts` implements a Supabase-style builder (`PostgresClient`), so server
  code uses `createClient()` / `createAdminClient()` from `lib/supabase/*` with the familiar
  `.from().select().eq()` chain. Queries run with a role (`anon`, `authenticated`,
  `service_role`) and the user id, which row-level security policies read.
- **Schema**: `lib/supabase/schema.sql` plus `supabase/migrations/*.sql`. The runner applies them
  in dependency order and records checksums in `public.cloudsql_schema_migrations`.
- **Auth**: passwords are checked against `auth.users` with `pgcrypto`; sessions are signed
  cookies (`lib/auth/session.ts`, `SESSION_SECRET`). `lib/supabase/admin.ts` delegates
  `auth.admin` user management to Supabase Auth. Route access is decided in
  `lib/auth/route-guard.ts`; roles in `lib/auth/roles.ts`.
- **Storage**: Postgres `storage.buckets` / `storage.objects` (`lib/supabase/storage.ts`).
- **Payments**: Stripe with Connect (`lib/stripe.ts`, `api/stripe`, `api/webhooks`). Daily invoice
  cron at `/api/cron/invoices` (`vercel.json`).
- **Email**: Resend (`lib/email.ts`). **Jobs**: QStash (`lib/qstash-client.ts`) for scheduled
  newsletter sends.
- **Copilot**: Gemini via `@ai-sdk/google` (`lib/copilot/agent/model.ts`), tool registry under
  `lib/copilot/registry`. Write actions are previewed as cards and run only after confirmation.

## 4. Feature map after Phase 0

| Area | Main screens | Main code |
| --- | --- | --- |
| Montessori records | `/montessori` | `lib/montessori*.ts` (lesson records, child plans, catalog) |
| Families & children | `/families`, `/learners`, `/students` | `lib/families*.ts`, `lib/family-*.ts` |
| Enrollment | `/enrolment`, `/forms`, `/policy-consents`, `(public)/eoi` | `lib/enrolment*.ts`, `lib/forms*.ts`, `lib/form-templates.ts` |
| Environments (today: classes) | `/classes` | `school_classes`; becomes Environments in Phase 1 |
| Age ranges (today: grades) | settings | `school_grades`, `grades-server`; becomes Age ranges in Phase 1 |
| Attendance & kiosk | `/attendance` | `lib/attendance-*.ts`, `lib/kiosk-badges.ts` (per-child PIN accounts, no child login UI) |
| Daily care | `/daily-log` | naps, meals, diapering, care moments |
| Health, safety, licensing | `/attendance`, settings | `lib/emergency-sheet.ts`, `lib/licensing-report.ts` (MA EEC/DESE packets) |
| Billing | `/billing`, `/parents/billing` | `lib/billing.ts`, `lib/tuition-plans.ts`, `lib/family-billing-profile.ts`, `lib/sibling-discount-engine.ts`, `lib/family-credit-server.ts`, `lib/invoice-*.ts` |
| Childcare subsidy | `/billing`, family billing profile | MA EEC subsidy and split-pay (parent copay plus third-party payer), subsidy claims CSV |
| Staff, time, payroll | `/staff`, `/payroll` | `lib/timesheets.ts`, `lib/attendance-timeclock.ts`, `lib/payroll*.ts` |
| Communication | `/parents`, `/newsletters`, messages | `lib/newsletter*.ts`, announcements, family feed |
| Parent Education | `/courses` (if kept in P0-5) | `api/parent-courses` |
| Platform admin | `/admin/schools` | `lib/admin-school-health.ts`, `api/admin/schools` |

Removed in Phase 0 (tables stay in the database, unused): campus programs, student portal and
student role screens, assignments, whiteboard and SpeedGrader, gradebook and mastery,
microschool curriculum, activities, weekly themes, sessions and scheduling, ESA school-choice
vouchers, and hardcoded customer data.

## 5. Modules, archetypes and tenants

- `lib/modules.ts` holds the module and submodule taxonomy and the per-school
  `module_visibility` flags. Unknown keys in stored JSON are ignored by
  `normalizeModuleVisibility`. Dead microschool keys are cleaned in P0-8.
- `lib/archetype-taxonomy.ts` and `lib/navigation.ts` drive vocabulary and navigation. The
  Montessori archetype (Nido / Toddler / Primary vocabulary and nav) arrives in Phase 1.
- Every tenant query is scoped by `school_id`. Context comes from `lib/school-context.ts`.
- Changes to shared surfaces (nav, layouts, `modules.ts`, schema, auth) need the blast-radius
  briefing and human approval described in `AGENTS.md`.

## 6. Roles

| Role | Access |
| --- | --- |
| `operator` | Full access to their school |
| `teacher_guide` | Their environments: attendance, daily care, records, messages |
| `parent` | Their children: feed, daily care, billing, forms, pickup contacts |
| `admin` / `super_admin` | Platform admin (`/admin`), from `ADMIN_EMAILS` / `SUPER_ADMIN_EMAILS` |

The `student` role is removed from the UI in P0-2 (needs explicit approval). Kiosk PIN accounts
in `student_accounts` stay; guardian PINs replace them in Phase 2.

## 7. Verification

```bash
pnpm --filter @doodlepad/web exec tsc --noEmit
cd apps/web && pnpm test
cd apps/web && pnpm build
node scripts/check-table-ownership.mjs
node scripts/check-module-boundaries.mjs
node scripts/check-tenant-blast-radius.mjs
```

Known failures at the start of Phase 0 are listed in
[`docs/montessori/phase-0-baseline.md`](docs/montessori/phase-0-baseline.md). New work must not
add to them. `next build` ignores type errors, so `tsc` is the type gate.

## 8. Known issues

- Admin school creation (`/admin/schools`) throws an error. It is rebuilt for Montessori in Phase 1.
- `lib/supabase/storage.ts` returns signed `/api/storage/...` URLs, but no route serves them
  and `verifyStorageSignature` is unused. Uploaded files are stored but cannot be fetched by URL.
- `lib/kiosk-badges.ts` and `scripts/migrate-pins-to-6digit.mjs` still map school prefixes for
  non-Montessori schools. Clean them up together with the student-login removal.
- 210 TypeScript errors and about 400 lint errors predate Phase 0 (baseline file).
- `scripts/demo-seed` builds a fictional Montessori demo (Maple Grove Montessori, Toddler and Primary)
  since Phase 0 P0-10. Add Nido and Montessori lesson records once Phase 1 environments land.
