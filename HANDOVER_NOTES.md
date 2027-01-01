# Doodlepad Montessori — Session Handover Notes

*Short notes for whoever picks up the work next. Architecture: [`HANDOVER.md`](HANDOVER.md).
Plan: [`ROADMAP.md`](ROADMAP.md).*

## Where things stand

- The repo is being turned from the microschool product into a Montessori-only (ages 0-6)
  school-operations product. Phase 0 removes microschool and campus features.
- Phase 0 work happens on `refactor/phase-0-remove-legacy`, one commit per ticket, in three
  parallel tracks that merge back into it:
  - Track A: P0-1 campus programs
  - Track B: P0-2 student portal and role, P0-3 assignments / whiteboard, P0-4 gradebook
  - Track C: P0-6 ESA vouchers, P0-7 hardcoded customer data, P0-9 docs
  - Then P0-5 microschool curriculum and sessions, P0-8 modules / nav / copilot, P0-10 tests and
    the 2.0.0 version bump.
- Baseline before any removal: [`docs/montessori/phase-0-baseline.md`](docs/montessori/phase-0-baseline.md).

## Rules that matter right now

- No database migrations or table drops in Phase 0. Removed features leave their tables in place.
- No deploys, no pushes, no PRs unless the user asks. Commit verified work on a topic branch.
- Shared surfaces (`modules.ts`, navigation, layouts, schema, auth) need the blast-radius briefing
  and human approval from `AGENTS.md`. Removing the `student` role (P0-2) needs explicit approval.
- Keep the MA EEC childcare subsidy and split-pay working. ESA school-choice programs are gone.

## Remember for Phase 1

- Admin school creation at `/admin/schools` throws an error, and the creation flow must be
  redesigned for Montessori-only schools.
