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
