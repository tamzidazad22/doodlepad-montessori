# Microschool roadmap — October 8, 2026

## Delivered product scope

All four agreed roadmap stages are implemented. Classes define their composition first; reusable school curriculum defines what can be taught; class curriculum assignments bind that content to a specific class; sessions define when and with whom.

1. **Curriculum:** custom subjects, reusable plans, school-created/existing/blended references, goals, ordered units, resource links, school isolation and version protection.
2. **Classes:** custom names, explicit mixed-age or same-age membership, multiple teachers, per-subject learning approach, individual starting points and private adaptations, pinned curriculum snapshots, archive and visible immutable revision history.
3. **Planning and facilitation:** manually editable unit activities; reusable uploaded teaching files and links; explicit legacy lesson/course reference import with source snapshots; selected students/teachers; timezone-aware sessions; atomic teacher/learner conflict detection; rescheduling and session history; Teacher Today materials, attendance, observations and completion. Existing AI lesson drafts can be imported explicitly; direct AI generation in the activity editor is optional future work.
4. **Progress and families:** student text/file submissions linked to sessions; observations tied to selected activity goals; separate completion and understanding; private teacher notes; explicit student feedback; publish/revise/withdraw family updates as snapshots. Editing a draft never silently changes a published update.

## Connected portals

- **Operator:** four primary sections (Home, Teaching, People, Families), school-wide classes, activities, sessions, progress and administration. Settings remains separate.
- **Teacher:** active staff membership and explicit class assignment determine access. Teachers facilitate assigned classes, review their learners' submissions, record observations and select family updates. They cannot manage school billing/settings or another teacher's unassigned classes.
- **Student:** verified, unique active student-email match; own class curricula, selected sessions, instructions/materials, own work and selected feedback. No class roster, peer submissions, private observations or adaptations.
- **Parent:** verified parent email links active children; explicitly published learning updates and existing family announcements/forms/invoices. No private observations, draft updates or peer work. Invoice access independently matches its named payer.

Existing courses, lessons, grade-targeted libraries and weekly routines remain available. Homework (assignments) and exams (quizzes) were removed in November 2026 and will return rebuilt on the class and session workflow; their old database tables are left in place, unused. New session scheduling uses explicit membership. Older weekly routines remain separate and do not participate in new session conflict checks; use Sessions for the connected workflow. Legacy references enter the new flow only when explicitly selected; existing teaching data is not silently copied or replaced.

## Payments

Schools connect their own Stripe account through Settings. Parents pay sent invoices through secure Checkout; validated signed webhooks/return confirmation settle invoices. Offline full-payment recording works independently: cash, bank transfer, cheque or other method, date/reference/private note and operator audit. Partial payments and automatic refunds are outside this agreed release.

**External activation remaining:** configure Doodlepad's Stripe Connect platform credentials, OAuth callback and webhook, then perform a real Stripe test-mode connected-account payment. These credentials were unavailable during implementation. See `docs/payments-setup.md`. Live online payments cannot be claimed verified until that activation is completed; offline payments remain available.

## Validation and deployment

Tests cover role-safe API projections, school/class isolation, session conflicts and adjacent times, stale versions, immutable snapshots/history, goal validation, student identity, explicit family publication and client database denial. Separate PostgreSQL suites run the actual migrations. TypeScript, targeted lint and a production build are required before rollout.

Apply only the new `20261008_learning_workflow.sql` migration after the already deployed curriculum/classes/payments migrations. The database has no migration-history table: do not replay older migrations. New workflow tables are private to backend handlers; files use a private storage bucket and freshly authorized download links.

Known boundaries: historical sessions remain on their original class after roster changes; teachers must still belong to that class to access its records. Curriculum assignment snapshots intentionally preserve unit identities; remove/re-add an assignment explicitly when adopting a changed outline and review individual starting points. External publisher-content ingestion, automated recurrence/reminders and direct activity AI generation are optional future enhancements, not claimed as delivered.

### Release verification

Deployed October 8, 2026: `dpl_BQ3xaYpQJRUGqe8fJdC4YV6BxPp8`, production https://doodlepad-microschool.vercel.app. The workflow migration and the narrow `20261008_learning_identity_permissions.sql` correction were applied separately. Backend-only student submission verifies auth identity in a fixed-search-path function; client roles cannot execute it or read workflow tables.

107 automated checks passed (79 validation/API tests and 28 PostgreSQL tests), plus TypeScript, targeted lint and local/Vercel production builds. The live database workflow was verified with synthetic operator/teacher/student records inside rollback-only transactions, including scheduling, learner submission, separate completion/understanding, family publication and conflict rejection. Isolated browser sample data verified student submission reaching the teacher, draft exclusion for parents, explicit publication, private-note exclusion and mobile parent layout. This was not a live four-account browser test. The existing production Chrome session was blocked by another extension's UI, so authenticated production browser verification could not be completed; signed-out production page/API checks passed.

## Operator onboarding journey

`/getting-started` provides seven steps: school name, first student with student/parent emails, accepted teacher invitation, class count and composition, curriculum assigned to each target class, unit activity, and first connected session. Each active onboarding class must be same-age or mixed-age and include an active student and teacher. Existing records determine readiness; there are no manual completion boxes or duplicated setup data. Operators can leave and resume from Home. Dependencies and failed progress checks remain visible. Billing and other optional tools are separate from essential learning setup.

The journey embeds existing authoring screens. Its final handoff explains Teacher Today, student work and explicit family publication. Readiness checks the saved relationships, not whether students/parents have signed in. `/join` gives parents and students their own signup path. Operator signup now enters onboarding after authentication instead of attempting a school insert before email confirmation. `/auth/callback` exchanges confirmation codes and routes by role; login provides a readable expired-link message. School-name setup only writes the authenticated operator's school name. Optional blank student birth dates are normalized, and student save failures are shown rather than silently closing the form.

Email confirmations use the production `/auth/callback` URL, which must be allowed in the Supabase authentication redirect settings. No real confirmation email was sent during automated or sample-data browser testing.

Onboarding deployed October 8, 2026: `dpl_3xTjyw5aBJSth63ic3AZQxa6o6k6`. No migration was required. TypeScript, targeted lint, the production builds, 11 onboarding tests and the 79 existing application tests passed. Production demo-account checks confirmed Operator GET 200 with progress loaded, Teacher/Student/Parent redirects to their own homes, and 403 on school setup writes for those three roles. Public parent/student join GET returned 200. The sample-data browser verified saved school names, automatic recognition of existing setup, continuation to the next missing step, inline scheduling controls and mobile layout without horizontal overflow. Native date input automation was unreliable in the in-app browser, so a complete first-session browser submission was not claimed. Existing scheduling API/database checks cover that workflow separately.

Class-first onboarding deployed October 8, 2026: `dpl_4T5oQLGvJnkbXpf6V1NWEAJASLVQ`. The `20261008_class_composition_order.sql` migration stores each school's target class count with a database-enforced range of 1–50. Curriculum library imports now require and update a selected composed class. Targeted logic and database suites, lint, TypeScript and the production build passed; the production browser verified the class-count screen, required composition choices and class dependency before curriculum.


## Shared curriculum and bulk topic selection

Curriculum now offers the existing Doodlepad catalogue or a subject-first custom selection. Operators can select all subjects, all topics, whole subjects, or all matching search results in bulk. School names can be customized; original topics and available educational lesson text are copied into editable school plans and activities. Private source videos and interactive runtime components are not copied. Custom subjects support bulk topic entry and optional AI-reviewed drafts; documents remain attached through Activities. Both paths are available during onboarding.

The read-only Academy connection exposes only four curriculum/content tables and never accounts or learner progress. On October 8, 2026 the source contained 76 completed jurisdictions, 64,571 learning blocks and 16,779 ready content records. These counts represent different things: shared content can serve matching blocks in more than one jurisdiction. Missing lesson content is labelled as an outline, never regenerated automatically. UK jurisdictions do not share a fallback across each other.

Apply only `20261008_curriculum_catalog.sql` for this release. It creates backend-only, atomic, school-owner-checked import and daily AI quota functions. Repeated imports preserve prior school edits. `CURRICULUM_DATABASE_URL` must use the dedicated column-restricted reader, not the Academy administrator credential. See `docs/curriculum-data.md`.

Curriculum update deployed October 8, 2026: `dpl_2Z5FJRnuwQbe9DxVGPjeHZ4WSUQm`. Verification passed: 96 application tests, 35 PostgreSQL tests, type checking, targeted lint, local and Vercel production builds. Live production returned 76 jurisdictions and 72 Ontario grade-4 topics; an AI preview returned 8 topics without saving. Teacher/Student/Parent received 403 on catalogue reads, imports and generation. Browser checks confirmed select-all subjects, all 24 topics across two subjects, and bulk selection of matching search results.
