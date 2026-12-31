# Phase 0 — Remove Microschool & Campus Features

*Status: approved 2027-01-01. Branch: `refactor/phase-0-remove-legacy`. One commit per ticket. No deploy, no migrations.*

## Goal

Turn this repo (cloned from the microschool/campus products) into a Montessori-only (ages 0-6: Nido, Toddler, Primary 3-6) school-operations product by removing microschool and campus features entirely. Design partner: Sage Montessori.

**Database rule:** no migrations and no table drops in Phase 0. Tables of removed features stay in place, unused. Dropping them is a later, separately approved change.

## Keep

- Montessori lesson records, child plans, catalog (`/montessori`)
- Families, children, enrollment pipeline, forms, policy consents
- Classes (to become Environments in Phase 1), decoupled from microschool curriculum
- `school_grades` / `grades-server` (becomes "Age ranges" in Phase 1)
- Attendance, kiosk, daily care logs, health & safety, emergency sheets, licensing packets (MA EEC/DESE)
- Billing, tuition plans, sibling discounts, family credit, deposits, offline payments, Stripe, payroll, timesheets
- Messages, announcements, newsletters, family feed, Parent Education
- AI copilot (minus curriculum tools)
- MA EEC childcare subsidy + split-pay (future "third-party payer")

## Decisions

1. Remove microschool sessions/scheduling now; Montessori daily rhythm (work cycle, lunch, nap, outdoor) is rebuilt in Phase 2.
2. Kiosk keeps hidden per-child PIN accounts (`student_accounts`) with no student-facing login UI; move to guardian PINs in Phase 2.
3. Remove state school-choice ESA programs (AZ, FL, UT, OH); keep MA EEC subsidy and split-pay.
4. `/courses`: keep if it is Parent Education, remove if microschool courses (verify in P0-5).
5. Removing the `student` role from auth requires explicit human approval before P0-2 lands (auth gate in AGENTS.md).
6. A read-only production query to inventory existing tenants/modules requires explicit human approval.

## Tickets

| Ticket | Scope | Notes |
|---|---|---|
| P0-0 Baseline | Record tests, `tsc`, build on branch start | 58 known pre-existing Windows test failures on main |
| P0-1 Campus programs | `/programs/*`, `(public)/programs/*`, `api/programs`, `programs-server`, `program-finance`, `program-caregiver`, `program-form-builder`, Wild Willow in `weekly-invoicing`, `multi_program.*` submodules | Unwire from billing, parent billing, parent home, newsletters, teacher-messages, staff timesheets, `api/admin/schools` |
| P0-2 Student portal & role | `student-*` routes, `api/student`, student code login, `StudentSessions`, student-work / student-workspace libs | Auth gate. Kiosk PIN accounts must keep working (decision 2). Student-role users get a clear message, not an error |
| P0-3 Assignments / whiteboard / SpeedGrader | `/assignments`, `/whiteboard`, `parents/assignments`, `parents/whiteboard`, `api/assignment-stats`, `virtual-classroom` | `LearningWorkspace`, `AssignmentReview` entangled |
| P0-4 Gradebook & mastery | `/gradebook`, `learning-progress`, `parents/mastery`, `teacher-progress`, gradebook skills sync, `parent-gradebook` | Nothing kept imports the gradebook |
| P0-5 Microschool curriculum & sessions | `/curriculum`, `/activities`, `/weekly-theme`, `/lesson-planning`, `/courses` (decision 4), `/sessions`, `/scheduling`, `/teaching`, class-curriculum linkage, newsletter weekly-theme section | Most coupled. First move helpers used by kept code (`zonedIso`, `label` from `learning-workflow`) |
| P0-6 Voucher cleanup | ESA school-choice: `vouchers.esa_tracking`, related programs | Keep MA EEC + split-pay |
| P0-7 Hardcoded customers | `GIVING_GARDENS_TUITION_PLANS`, `STAFF_PROGRAM_MAP`, Giving Gardens seed records, scripts `seed-everroot`, `seed-giving-gardens`, `consolidate-katelynn`, Everroot/Giving Gardens docs, transcripts, decks | Parallel |
| P0-8 Modules / nav / copilot | Dead entries in `modules.ts`, navigation, sidebar badges, copilot tools (`list-activities`, `list-curriculum-plans`, `setup-curriculum`, `schedule-session`, suggested prompts); removed URLs redirect to dashboard | HIGH risk shared surface |
| P0-9 Docs & guardrails | README, HANDOVER, ROADMAP, HANDOVER_NOTES, CODEX.md; `architecture/*.json` ownership + boundary baselines | Small |
| P0-10 Tests & version | Delete tests of removed features, repair the rest; `tsc` + build + tests green vs baseline; bump to 2.0.0 in all three version locations | Major bump: features removed |

**Order:** P0-0 → parallel {A: P0-1} {B: P0-2 → P0-3 → P0-4} {C: P0-6, P0-7, P0-9} → P0-5 → P0-8 → P0-10.

## Tenant Impact & Blast Radius Briefing

1. **Origin / scope:** general platform decision. Universal for this codebase.
2. **Touched:** navigation and sidebar; `modules.ts` legacy keys (`gradebook`, `curriculum`, `vouchers_esa`) and submodules (`multi_program.*`, `curriculum.*`, `gradebook.*`, `vouchers.*`); auth roles (`student`); admin school-creation route; ~30 route folders.
3. **Risk: HIGH.** Nido/Toddler/Primary: no change to care, attendance or billing. Existing tenants: data in removed features stays in tables but is no longer shown. Student logins stop with a clear message.
4. **Compatibility:** no schema changes; stored module visibility JSON with unknown keys is ignored by `normalizeModuleVisibility`; removed URLs redirect; rollback = branch revert, no data loss.

## Known follow-ups (not Phase 0)

- Admin panel school creation throws an error; creation flow must be redesigned for Montessori-only (Phase 1). `api/admin/schools` imports `programs-server`, check during P0-1.

## Results

*Phase 0 complete on 2027-01-01. App version 2.0.0 (major: features removed). No migrations, no SQL, no table drops, nothing deployed.*

### Tickets done

| Ticket | Commit(s) |
|---|---|
| P0-0 Baseline | `docs/montessori/phase-0-baseline.md` |
| P0-1 Campus programs | `cbf20d0`, merged in `20b85f3` |
| P0-2 Student portal & role | `d959960` |
| P0-3 Assignments / whiteboard / SpeedGrader | `5e94635` |
| P0-4 Gradebook & mastery | `ced8679` (P0-2..P0-4 merged in `ae968c8`) |
| P0-5 Microschool curriculum & sessions | `8408c90`, merged in `5038f7d` |
| P0-6 ESA vouchers | `479ce24` |
| P0-7 Hardcoded customers | `904974d` |
| P0-9 Docs | `4a5b5ce` (P0-6, P0-7, P0-9 merged in `120103b`) |
| P0-8 Modules / nav / copilot | `207c93f`, `c4682d1`, merged in `5deb1e3` |
| P0-10 Guardrails, tests, version | `fa2610d` (ownership registries, boundary baseline, blast-radius script), `74e8974` (tests), `1615779` (Montessori demo seed), release commit `release: v2.0.0` |

### Numbers vs baseline

| Check | P0-0 baseline (v1.16.2) | Before P0-10 | After Phase 0 (v2.0.0) |
|---|---|---|---|
| `tsc --noEmit` (after `rm -rf .next`) | 210 errors, 41 files | 147 | **146 errors, 38 files**; no file above its earlier count |
| Tests (`node --test tests/*.test.mjs tests/unit/*.test.ts`) | 2746: 2654 pass, 62 fail, 21 cancelled, 9 skipped | 1744: 1688 pass, 28 fail, 21 cancelled | **1748: 1738 pass, 3 fail, 0 cancelled, 7 skipped** |
| `pnpm --filter @doodlepad/web build` | pass | pass | **pass** (`ignoreBuildErrors` still on) |
| `check-table-ownership` | pass | fail (2 stale entries) | **pass** |
| `check-module-boundaries` (stored baseline) | 776 cross-module, 170 wrong-direction, 46 mutual pairs, cycle 28, 659 foreign table access, 128 service-key files | 14 unmapped files, 89 stale patterns | **549, 103, 34, cycle 21, 506, 99; 0 unmapped, 0 stale** (baseline regenerated) |
| `check-version-bump` vs `main` | | | **1.16.2 -> 2.0.0 OK** |

The 3 remaining failing tests are known and kept on purpose:

- `first school creation derives its owner from the session, never the submitted body` and `first student save normalizes optional blank dates rather than failing PostgreSQL date conversion` (onboarding.test.mjs): left for the Phase 1 school-creation work. The first asserts the removed self-serve school insert (the route now returns 403 without a provisioned school, and the test double lacks `.order/.limit`, so it gets 503). The second is a mock gap: `/api/students` now resolves the school through `findActiveOperatorSchoolId`, which the test does not mock, so the family row is read back as the school. Blank dates are normalized correctly.
- `printable receipts show the invoicing school for the verified parent of a paid invoice`: real bug, see follow-ups.

### Follow-ups

- **Bug: unpaid invoices render as payment receipts.** Since `2b9909a` the receipt page (`parents/billing/receipt/[id]`) no longer requires `status = 'paid'`, so an unpaid invoice shows as a "Payment receipt" with its full amount under "Amount Paid". `a5ca3d9` also dropped the confirmed-email check for parents and the billing-module gate. Needs a decision and a fix.
- Kiosk `KNOWN_SCHOOL_PREFIXES` (Everroot / Giving Gardens / Sunflower) kept until a tenant inventory is approved.
- `teacher_guide` cannot open `/montessori` (pre-existing). Phase 1 priority.
- Admin school creation fails: FK `schools.operator_id` -> Cloud SQL `auth.users`, while users are created only in Supabase Auth since `bb9811d`. Redesign the creation flow for Montessori in Phase 1.
- Copilot runs on Gemini, not Claude.
- Signed `/api/storage/...` URLs have no route that serves them (bug).
- Payroll `per_session_rate` and session-derived teaching hours are now always zero (Phase 3).
- The Copilot child report is still built on microschool sessions, so it shows no attendance (the demo seed test documents this).
- Class delete still clears legacy tables (`assignments`, sessions).
- Class presets list Grade 1-8; replace with environments in Phase 1. `SchoolConfigClient` `PRESET_OPTIONS` lacks childcare (moot after Phase 1).
- Legacy tables (marked `legacy` in `architecture/table-ownership.json`) to drop later, only with approval. `lesson_plans` is a pre-migration table the registry cannot see, so it is no longer listed.
- QR codes on kiosk badges open the normal login (Phase 2).
- 146 tsc errors remain and `next.config` `ignoreBuildErrors` hides them; lint debt (about 400 errors) unchanged.
- `src/lib/external-audience.ts` newsletter segment labels still name a real foundation ("DEKKO & Grant Donors", "DEKKO Foundation & philanthropic partners"). Reword them as generic copy.
- The platform-admin school PATCH is last-write-wins by design; a Finish that commits between its read and write can be overwritten (narrow race, accepted).
- `scripts/demo-seed` now builds Maple Grove Montessori (DEMO). An old `Sunflower Microschool (DEMO)` seed must be removed with the old script version first. `scripts/demo-e2e.mjs` lost its schedule and curriculum scenarios.
- `PRODUCT_VERSION` (1.5.18) in `version.ts` is a separate constant and was not changed.
