# Curriculum verification

Use Node 22.18+ (or a newer Node version with native TypeScript stripping).

```sh
node --test tests/curriculum.test.mjs
node node_modules/typescript/bin/tsc --noEmit --incremental false
node node_modules/eslint/bin/eslint.js 'src/app/(dashboard)/curriculum' src/app/api/curriculum src/lib/curriculum.ts src/lib/curriculum-server.ts src/components/layout/Sidebar.tsx
npm run build
```

The database suite runs the actual migration in isolated PGlite PostgreSQL. It never reads .env.local or connects to Supabase. Install PGlite in a temporary test directory, then point `PGLITE_MODULE` to its `dist/index.js` file URL:

```sh
npm install --prefix /tmp/doodlepad-curriculum-test --no-audit --no-fund @electric-sql/pglite
PGLITE_MODULE=file:///tmp/doodlepad-curriculum-test/node_modules/@electric-sql/pglite/dist/index.js node --test tests/curriculum-database.mjs
```

Before rollout, apply the migration to a test Supabase project and test the real API with an operator for each of two schools, a teacher, and a parent. Confirm plan creation/editing, duplicate subject handling, stale-version conflicts and cross-school denial. The isolated SQL suite is not a replacement for this environment check.

## Classes and minimal dashboard

```sh
node --test tests/classes.test.mjs tests/curriculum.test.mjs
PGLITE_MODULE=file:///tmp/doodlepad-curriculum-test/node_modules/@electric-sql/pglite/dist/index.js node --test tests/classes-database.mjs tests/curriculum-database.mjs
node node_modules/typescript/bin/tsc --noEmit --incremental false
node node_modules/eslint/bin/eslint.js 'src/app/(dashboard)/classes' 'src/app/(dashboard)/dashboard' src/app/api/classes src/lib/classes.ts src/lib/classes-server.ts src/components/layout/Sidebar.tsx
npm run build
```

Apply only `20261008_create_classes.sql` after the curriculum migration on a test database; do not replay old migrations. This release does not migrate schedules, courses, attendance or student portal filtering. Classes are operator authoring records until the planning/facilitation integration.

Class rosters, teacher selections, assignments and learner overrides save atomically in `school_classes`. A database trigger validates school-owned references, one curriculum per subject and valid learner starting units. Immutable `school_class_history` revisions retain previous membership and overrides; operators cannot delete either table. Assigned curriculum snapshots pin unit indexes to a curriculum version. To adopt revised units, remove an assignment, save, then reassign it. Previous versions remain in history. History is retained in the database; a history viewer is not part of this release.

Live rollout checks: create Explorers with two students and two teachers, Science together and Math with individual paths, set a learner starting unit/pace/notes, save and reload. Edit membership, archive/restore, check old roster revisions. Try stale saves from two tabs; ensure failed saves retain edits. Test another school operator, a teacher, a parent, anonymous requests and direct database cross-school references. Existing teaching records must remain unchanged.

Dashboard review: duplicate statistics, zero-item review cards, announcement attention counts, recent-student/announcement widgets and six shortcut cards were removed. Verify pending submissions, quiz attempts and unpaid invoices appear only when nonzero. Check the caught-up state and unavailable-data messages. Schedule is a preview of up to five stored sessions, not a today-only view.

## Consolidated navigation and portal access

```sh
node --test tests/navigation.test.mjs tests/portal-access.test.mjs
```

The navigation suite checks operator consolidation, teacher/student destinations, URL-backed family tabs and module visibility. Portal tests execute real server helpers and review route handlers against an isolated database adapter, covering active teacher membership, school isolation, student-safe projections, denied learner reviews, inactive staff and invitation-required school linking. They do not contact production or prove deployed multi-account sessions.

Before a live role walkthrough, ensure teachers have operator-created staff entries and explicit class assignments. Parents join through an operator-created invitation link and are linked to their children; students sign in with a username a parent or the operator set up. Check teacher Today/My classes/Progress and homework/assessment GET/PATCH access, especially a teacher with no assigned classes and an unassigned learner. Verify a student sees their own starting point and never private teacher notes or another learner's details. Existing school libraries and grade-targeted content remain available; class scheduling and legacy content targeting migration remain future work.

School payments: `node --test tests/payments.test.mjs`. Database access isolation: `PGLITE_MODULE=file:///private/tmp/doodlepad-curriculum-test/node_modules/@electric-sql/pglite/dist/index.js node --test tests/payments-database.mjs`.

## Connected learning workflow

The current roadmap status is in `docs/operator-roadmap.md`; earlier future-work notes above describe historical releases.

```sh
node --test tests/*.test.mjs
PGLITE_MODULE=file:///private/tmp/doodlepad-curriculum-test/node_modules/@electric-sql/pglite/dist/index.js node --test tests/*-database.mjs
node node_modules/typescript/bin/tsc --noEmit --incremental false
npm run build
```

Workflow tests execute role-safe GET/POST handlers and private file-download authorization. PostgreSQL tests verify the migration and backend-only functions without granting the backend role general access to auth.users. Live checks must use the backend role as well as an administrator: their privileges differ. The narrow identity-permission correction is repeatable and follows the workflow schema migration.

Operator onboarding: `node --test tests/onboarding.test.mjs`. Tests cover the connected readiness graph, incomplete/cancelled/archived records, accepted teacher membership, school scoping, denied setup writes, authenticated ownership on new school creation, safe confirmation routing and blank optional student dates. Production smoke checks used existing demo accounts without changing school or student data. Email delivery and confirmation require a real signup check separately.

Shared curriculum: `node --test tests/catalog.test.mjs`; run `tests/catalog-database.mjs` with PGlite. Tests cover full topic preservation, prepared-content reuse without answer keys/private media, UK separation, bounded custom drafts, long lesson text without truncation, atomic imports, safe retries, school ownership, backend-only access and daily AI limits. Live checks verified all 76 jurisdictions through the restricted reader, Ontario grade 4 subjects and subset mapping, operator-only API access, and an 8-topic AI preview without saving curriculum. A production service-role import transaction copied a plan and activity, verified retry identity, then rolled back.
