# Doodlepad Montessori

The operating system for Montessori schools serving children from birth to age 6:
Nido, Toddler and Primary (3-6) environments. Doodlepad runs the school: families and
enrollment, attendance and the door kiosk, daily care, health and safety, licensing paperwork,
tuition and billing, staff time and payroll, and family communication. It is a B2B product for
school operators. Production: `montessori.doodlepad.ai`. Design partner: Sage Montessori
(Hyannis, MA).

Schools are created by platform administrators in the admin panel (`/admin/schools`).
There is no public self-serve signup.

> This repo was cloned from the Doodlepad microschool product. Phase 0 removes the microschool
> and campus features. See [`docs/montessori/phase-0-plan.md`](docs/montessori/phase-0-plan.md)
> and [`ROADMAP.md`](ROADMAP.md).

## Stack

| Layer | What is used |
| --- | --- |
| Web app | Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4. Request guard in `apps/web/src/proxy.ts` (Next 16 proxy, not `middleware.ts`) |
| Database | PostgreSQL on Google Cloud SQL, through `pg` (`apps/web/src/lib/db.ts`). `apps/web/src/lib/db-query-builder.ts` gives a Supabase-style query builder (`.from().select().eq()`), so code under `lib/supabase/*` keeps the Supabase client shape but talks to Cloud SQL |
| Auth | Email and password checked against `auth.users` in Postgres (`pgcrypto`), signed session cookie (`apps/web/src/lib/auth/session.ts`). User administration (`auth.admin`) is delegated to Supabase Auth with the service-role key (`apps/web/src/lib/supabase/admin.ts`) |
| File storage | `storage.buckets` / `storage.objects` tables in Postgres (`apps/web/src/lib/supabase/storage.ts`). It builds signed `/api/storage/...` URLs, but no route serves them yet (see `HANDOVER.md`, known issues) |
| Payments | Stripe and Stripe Connect (each school connects its own account), plus offline payments and family credit |
| Email | Resend HTTP API (`apps/web/src/lib/email.ts`) |
| Background jobs | Upstash QStash (scheduled newsletter sends), Vercel cron for daily invoices (`apps/web/vercel.json`) |
| AI copilot | Google Gemini through `@ai-sdk/google` (`apps/web/src/lib/copilot/agent/model.ts`). Without `GEMINI_API_KEY` the copilot uses its offline fallback |
| Telemetry | Optional Sentry and OpenTelemetry. IDs only, never names or child data |
| Monorepo | pnpm workspace and Turborepo. The app is `apps/web` (`@doodlepad/web`) |

## Local setup

Requirements: Node 22 or later, pnpm 11 (`packageManager` in `package.json`), and a PostgreSQL
database (local or a Cloud SQL instance you can reach).

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Create the env file:

   ```bash
   cp apps/web/.env.local.example apps/web/.env.local
   ```

   Then set at least:

   | Variable | Why |
   | --- | --- |
   | `DATABASE_URL` | Postgres connection string. Required: the app throws without it. SSL is on by default for non-local hosts; set `DATABASE_SSL=false` to turn it off |
   | `SESSION_SECRET` | Signs session cookies and storage URLs. Required in production (falls back to `ADMIN_SECRET_TOKEN`) |
   | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase Auth, used for user administration and the data sync script |
   | `ADMIN_SECRET_TOKEN` | Guards the admin user endpoint (`/api/admin/users`). Any random string locally |
   | `SUPER_ADMIN_EMAILS` / `ADMIN_EMAILS` | Comma-separated platform admin emails that may open `/admin` |

   Optional, per feature: `GEMINI_API_KEY` and `GEMINI_MODEL` (copilot and AI drafting),
   `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `NEXT_PUBLIC_SITE_URL`, `INVITE_TOKEN_SECRET`
   (email and invitations), `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_CONNECT_CLIENT_ID`
   (payments), `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` (scheduled
   sends), `CRON_SECRET` (cron routes), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (Google
   integration), `ADP_*` (payroll export), Sentry and OTLP variables (telemetry). See
   `apps/web/.env.local.example` and `apps/web/.env.production.example`.

3. Apply the schema and migrations:

   ```bash
   node scripts/run-cloudsql-migrations.mjs --dry-run   # show the plan
   node scripts/run-cloudsql-migrations.mjs             # apply
   ```

   The runner reads `DATABASE_URL` (from the environment, or from `apps/web/.env.local`), applies
   `apps/web/src/lib/supabase/schema.sql` and then `supabase/migrations/*.sql` in dependency order,
   and records each file with a checksum in `public.cloudsql_schema_migrations`. Never edit an
   applied migration: add a new one.

4. Run the app:

   ```bash
   pnpm dev
   ```

   Open http://localhost:3000.

## Checks

```bash
pnpm --filter @doodlepad/web exec tsc --noEmit   # typecheck
cd apps/web && pnpm test                         # node --test suite
cd apps/web && pnpm build                        # next build
node scripts/check-table-ownership.mjs           # every table has an owning module
node scripts/check-module-boundaries.mjs         # cross-module import report
node scripts/check-tenant-blast-radius.mjs       # blast-radius report for shared surfaces
```

`next build` does not fail on type errors (`typescript.ignoreBuildErrors` is on), so run `tsc`
yourself. The current baseline of known failures is in
[`docs/montessori/phase-0-baseline.md`](docs/montessori/phase-0-baseline.md).

## Working in this repo

- Read [`AGENTS.md`](AGENTS.md) before changing anything. It covers the tenant blast-radius
  review, the human approval gate for shared surfaces, versioning and deployment rules.
- Read [`BRAND_GUIDELINES.md`](BRAND_GUIDELINES.md) before changing UI.
- Every change that merges to `main` bumps the version in `package.json`,
  `apps/web/package.json` and `apps/web/src/lib/version.ts`.
- Do not deploy or run production migrations unless explicitly asked.

## More docs

- [`HANDOVER.md`](HANDOVER.md): architecture and where things live
- [`ROADMAP.md`](ROADMAP.md): phases from cleanup to Montessori operations
- [`docs/payments-setup.md`](docs/payments-setup.md): Stripe setup
- `architecture/*.json`: module ownership and boundary baselines
