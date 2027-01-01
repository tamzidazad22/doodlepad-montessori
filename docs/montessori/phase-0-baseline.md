# Phase 0 — P0-0 Baseline

- Date: 2027-01-01
- Branch: `refactor/phase-0-remove-legacy` (branched from `docs/agents-montessori`)
- Branch start commit: `df43734eb85026575e4e8d8babadcc39d49b2211`
- Environment: Windows 11, Node v22.22.3, pnpm 11.1.3
- App version: 1.16.2

This is the reference state before any Phase 0 removal work. Later tickets must not add new
failures beyond tests that are deleted or rewritten together with the removed features.

## Summary

| Check | Command | Result |
| --- | --- | --- |
| Install | `pnpm install --frozen-lockfile` | PASS (node_modules was missing; 553 packages) |
| Typecheck | `pnpm --filter @doodlepad/web exec tsc --noEmit` | FAIL, exit 1, **210 errors in 41 files** |
| Tests | `pnpm test` in `apps/web` (`node --test tests/*.test.mjs tests/unit/*.test.ts`) | FAIL, exit 1: **2746 tests, 2654 pass, 62 fail, 21 cancelled, 9 skipped** |
| Build | `pnpm build` in `apps/web` (`next build`) | PASS, exit 0 |
| Lint | `pnpm lint` in `apps/web` (`eslint`) | FAIL, exit 1: **639 problems (407 errors, 232 warnings)** |
| Module boundaries | `node scripts/check-module-boundaries.mjs` | exit 0 (report only) |
| Table ownership | `node scripts/check-table-ownership.mjs` | PASS, exit 0 |

## Typecheck (tsc)

210 errors across 41 files. By code: TS7006 162 (implicit `any` parameters), TS2339 34, TS2322 7,
TS1501 4, TS2551 1, TS2347 1, TS2345 1. Most come from untyped query results (`{}` row types)
in dashboard pages, for example `src/app/(dashboard)/assignments/page.tsx`,
`attendance/page.tsx`, `dashboard/page.tsx`. Other examples:

- `src/lib/db-query-builder.ts` TS1501: regex flag needs target es2018 or later (4x)
- `src/components/auth/YoungLearnerLogin.tsx` TS2551: `setSession` missing on the auth client type
- `src/lib/supabase/admin.ts` TS2345: `SupabaseClient` generic mismatch
- `src/app/(dashboard)/parents/billing/receipt/[id]/page.tsx` TS2347: type arguments on untyped call

## Build

`next build` passes, but `apps/web/next.config` sets `typescript.ignoreBuildErrors: true`
("Skipping validation of types"), so the 210 tsc errors do not block it. No env vars were needed
for the build. It warns that the QStash token is unset (`QSTASH_TOKEN`). No .env files were created.

## Lint

407 errors and 232 warnings. Top error rules: `@typescript-eslint/no-explicit-any` 212,
`react/no-unescaped-entities` 13, `prefer-const` 8, `react/no-children-prop` 5. Others are
React-compiler style rules. 5 errors and 1 warning can be fixed with `--fix`. Nothing was fixed.

## Module boundaries

Report only, exit 0. Compared with the stored baseline: cross-module imports 799 (+23),
wrong-direction imports 174 (+4), mutually importing module pairs 49 (+3, largest cycle 28
modules), foreign table access 713 (+54), service-key files outside platform 129 (+1).
37 files are not assigned to any module in `architecture/code-ownership.json`, for example
`lib/program-finance.ts`, `lib/programs-server.ts`, `lib/weekly-invoicing.ts`,
`lib/sibling-discount-engine.ts`, `lib/qstash-client.ts`.

## Table ownership

PASS: every table, SQL function and storage bucket has an owning module. Phantom tables are
listed (referenced in code but not in migrations), including `attendance_records`,
`daily_feed_posts`, `program_dropin_registrations`, `student_attendance`. 8 dynamic `.from(table)`
names are unresolved (informational).

## Failing tests (baseline)

62 failed and 21 cancelled, in 30 files. Grouped by apparent cause. The `@/lib/email` loader
and no-sparkles causes seen earlier on main did not occur in this run; the sparkles tests pass.

### Windows ESM path loader (`e:` absolute path passed to `import()`)
- `tenant-blast-radius-protocol.test.mjs`: 3 fail (`isSharedSurface()`, `mapFileToModule()`, `assessBlastRadius()`) and 21 cancelled

### Navigation and archetype presets (expected structure is out of date)
- `archetype-taxonomy.test.mjs`: 4 (operator `primaryNavigation` for childcare, microschool, elementary, and fallback)
- `unit/navigation-submodules.test.ts`: 5 (microschool, hybrid_microschool, childcare, elementary presets; nav audit)
- `lego-modules.test.mjs`: 1 (`filterNavigationByModules`)
- `parent-view.test.mjs`: 1 (parent navigation sections)
- `newsletter-send.test.mjs`: 2 (operator nav Newsletters entry; composer `/api/newsletters/recipients?id=`)

### Mock gaps (test mocks do not match current code)
- `assignments-activities.test.mjs`: 1 of 4 (`maybeSingle is not a function`)
- `copilot-tools-lookup.test.mjs`: 1 (`reading 'type'` of undefined)
- `guided-onboarding.test.mjs`: 2 (`reading 'admin'` of undefined; completion race)
- `onboarding.test.mjs`: 3 (confirmation callback, first school owner, first student date save)
- `school-branding-and-enrollment.test.mjs`: 3 (`useSidebar must be used within a SidebarProvider`; `reading 'get'`; receipt)

### Missing files or modules
- `eoi-and-parent-lms.test.mjs`: 1 (`Cannot find module './SendFormDialog'`)
- `expression-of-interest-flow.test.mjs`: 1 (`Cannot find module './SendFormDialog'`)
- `brand-loader.test.mjs`: 4 (missing `src/app/admin/loading.tsx`; BrandLoader geometry, color, Suspense fallback)

### Source text assertions out of date (regex or string checks on components)
- `assignment-grading.test.mjs`: 1
- `assignments-activities.test.mjs`: 3 of 4 (voice memo / worksheet `downloadMediaBlob`, review item regex)
- `assignments-submission-methods.test.mjs`: 3 (file accept list, slide navigation, slate autosave)
- `attendance-archetype-view.test.mjs`: 5 (attendance subtitle copy per archetype)
- `evr-102-camera.test.mjs`: 1 (photo attach copy)
- `messaging-empty-state.test.mjs`: 1 (ChatWorkspace new button title)
- `program-broadcast.test.mjs`: 2 (donor CSV import copy; external audience CSV parser)
- `program-caregiver-waiver.test.mjs`: 1 (caregiver details copy)
- `session-managed-meeting.test.mjs`: 2 (`meeting_active` gate; End Online Session button)
- `tokens-primitives.test.mjs`: 1 (Badge micro-badge styles)
- `whiteboard-modes-reconciliation.test.mjs`: 3
- `whiteboard-my-boards.test.mjs`: 3
- `whiteboard-push-slates.test.mjs`: 1
- `whiteboard-sticky-drag.test.mjs`: 1

### Seed or data expectations
- `demo-seed.test.mjs`: 3 (child reports and schedule summaries at fixed times)
- `seed-giving-gardens.test.mjs`: file-level failure
- `katelynn-feedback-qa-reproduction.test.mjs`: file-level failure

### Stale version assertion
- One test asserts `APP_VERSION is updated to 1.9.1` (current version is 1.16.2).
