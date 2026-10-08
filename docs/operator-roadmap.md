# Operator roadmap

Updated October 8, 2026. Product decisions agreed with the founder.

## 1. Curriculum foundation — first implementation
- Operator-only Curriculum navigation.
- Create and rename custom subjects, without grade requirements.
- Create and edit reusable curriculum plans for each subject.
- Record source (existing, school-created, blended), reference URL, overview and learning goals.
- Build an ordered outline of units, goals and reusable resource links.
- School-scoped access, safe validation and visible save failures.

Acceptance: an operator can create Environmental Studies, build a plants curriculum with two units and resource links, save, reload and edit it. Another school's operator cannot read or change it. Guides, students and parents cannot use Operator authoring endpoints.

## 2. Classes and curriculum assignments — next
- Custom class names, explicit student memberships and one or more guides.
- Same-age or mixed-age as descriptive grouping; grades optional.
- Assign reusable subject curricula to classes.
- Per class/subject approach: together, individual paths, combination, or decide later.
- Individual starting points and overrides; age does not determine learning level.
- Preserve history when students move groups; archive rather than erase classes.

## 3. Planning and facilitation
- Activities within units; manual creation and editing first, optional AI drafts.
- Shared activities with adaptations; files and resource reuse.
- Schedule activities for explicit groups/students; teacher and learner conflict checks.
- Guide Today view: materials, attendance, notes, completion and rescheduling.
- Migrate existing course/lesson references explicitly; do not silently duplicate or replace existing teaching data.

## 4. Progress and family visibility
- Student work and observations linked to sessions and learning goals.
- Distinguish activity completion from demonstrated understanding.
- Guide-selected parent updates; private notes stay private.

## Data decisions
Curriculum defines what to teach. Classes define people. Class curriculum assignments define the learning approach and pace. Sessions define when and with whom. Subject-level curriculum must not bake in a class's grouping or delivery mode.

The first implementation supports source links, not importing publisher content, downloading resources, file uploads, class assignments, AI generation or parent publication. Those controls are not presented as working features.

## Release checks
Apply `supabase/migrations/20261008_create_curriculum.sql` to a test database first. Run validation tests, SQL isolation tests, lint/type checks and build. Test two school accounts before production rollout. The migration is additive and does not modify existing courses or lessons.

## Separate billing blocker
Before enabling real payments, fix unrestricted simulation, operator school ownership checks, and webhook signature/payment-status verification. This is a release dependency for billing, not part of curriculum authoring.

## First implementation status

Implemented locally: Curriculum navigation, custom subjects, reusable plans, source references, goals, ordered units, resource links and edit/save flows. Class assignments remain stage 2.

Verified: production build, targeted lint, TypeScript, 10 payload-validation tests and 8 isolated PostgreSQL tests. Database tests cover cross-school reads/writes, same-school subject references, duplicate names, non-owner/anonymous access and stale edit protection. A separate sample-data browser preview verified create, save, reload, edit and unit reordering at desktop/tablet widths. The preview uses a test storage adapter; it is not evidence of production database integration.

Deployed October 8, 2026 to https://doodlepad-microschool.vercel.app/curriculum. The additive migration was applied to project dfcikdyctsycrmgieigu. Live operator page verified; authenticated demo-operator create/update checks passed in a transaction with test data rolled back. Existing courses, lessons, invoices and student records are unchanged. The database had no Supabase migration-history table, so only the new SQL migration was applied directly; older migrations were not replayed.
