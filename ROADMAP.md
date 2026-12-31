# Doodlepad Montessori — Roadmap

*Montessori school operations for ages 0-6 (Nido, Toddler, Primary 3-6). Design partner: Sage
Montessori. The focus is running the school, not curriculum.*

## Phase 0 — Remove microschool and campus features

Plan and tickets: [`docs/montessori/phase-0-plan.md`](docs/montessori/phase-0-plan.md).

- Remove campus programs, the student portal and student role screens, assignments, whiteboard,
  gradebook and mastery, microschool curriculum, sessions and scheduling.
- Remove ESA school-choice vouchers. Keep the MA EEC childcare subsidy and split-pay.
- Remove hardcoded customer data, scripts and docs from other products.
- Clean up modules, navigation and copilot tools; redirect removed URLs.
- Rewrite docs; tests, `tsc` and build green against the baseline; version 2.0.0.
- No migrations or table drops: removed features keep their tables, unused.

## Phase 1 — Montessori archetype

- Environments: Nido, Toddler and Primary replace generic classes; age ranges replace grades.
- Montessori vocabulary across the product (guide, environment, work cycle, plane of development).
- Navigation and dashboards built for a Montessori operator, guide and family.
- Redesigned admin school-creation flow for Montessori-only schools. The current flow at
  `/admin/schools` throws an error.

## Phase 2 — Core school operations

- Daily rhythm: work cycle, lunch, nap and outdoor time per environment.
- Programs: half day, full day and extended day, with before- and after-care.
- Enrollment cycle: applications, offers, contracts, and yearly re-enrollment.
- Room capacity and waitlists per environment and program.
- Staff-to-child ratios by age group, live from attendance.
- Staff credentials: certifications, trainings and expiry tracking.
- Guardian kiosk PINs for drop-off and pickup, replacing per-child PIN accounts.

## Phase 3 — Finance

- Payment schedules: annual, semester, monthly and custom installment plans.
- Tuition aid and scholarships, alongside the MA EEC subsidy and other third-party payers.
- Refunds and withdrawal handling.
- Proration for mid-year starts, schedule changes and withdrawals.
- Year-end tax statements for families (dependent care).
- Accounting export (for example QuickBooks or Xero).

## Phase 4 — Families and compliance

- Family permission tiers and custody arrangements: who may pick up, see records or pay.
- Compliance depth: licensing records, inspections, incident reports, immunizations and
  required documents with expiry tracking.
