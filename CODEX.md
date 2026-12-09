# Codex Operational Manual — Doodlepad Microschool OS
*Target: Codex Dev Agent & Autonomous Engineering Agents*
*Last Updated: 2026-11-16 (Post-Copilot Fullscreen Workspace, Gemini Image Gen, & Setup Suite)*

Welcome, Codex. This document outlines your operational boundaries, design system constraints, command sequences, architectural patterns, and upcoming development roadmap for **Doodlepad**.

---

## 1. Operating Philosophy & Multi-Agent Protocol

1. **Extreme Craft & Zero Regressions**: Every line of code written must adhere strictly to Doodlepad's Design System V3 (Tactile Editorial) and must not break existing features or tests.
2. **Scrum Master Protocol**: If operating alongside or orchestrated by a Scrum Master agent:
   - Receive ticket specs with clear file paths, acceptance criteria, and schema boundaries.
   - Execute the code implementation, tests, and verifications autonomously.
   - Report concise completion status with test outputs and git hashes.
3. **No Unilateral Architecture Drift**: Build upon existing patterns (`apps/web/src/lib/modules.ts`, `apps/web/src/lib/archetype-taxonomy.ts`, `apps/web/src/lib/navigation.ts`, `apps/web/src/lib/copilot/tools.ts`). Do not invent redundant abstractions or third-party dependencies.

---

## 2. The Five Golden Rules (Non-Negotiable)

### Rule 1: Anti-Slop & Editorial Minimalism
- **STRICTLY NO AI SPARKLES, WANDS, MAGIC EMOJIS, OR PURPLE GRADIENTS.**
- No generic tech-bro cards, neon glow borders, or unrequested floating widgets.
- Every visual change is validated by `apps/web/tests/no-sparkles.test.mjs`. If you add a sparkle or wand icon, the test suite will fail.

### Rule 2: Design System V3 (Tactile Editorial)
- **Typography**:
  - UI prose, headings, and labels: `Plus Jakarta Sans` (sans-serif).
  - Telemetry numbers, currency, timestamps, kiosk PINs, and code: `JetBrains Mono` (monospace).
- **Core Design Tokens**:
  - Navy (Ink / Primary): `--navy` (`#0F172A`)
  - Emerald (Accent / Active): `--emerald` (`#0E9E72`, `#10B981`)
  - Emerald Dark (Hover states): `--emerald-dark` (`#0A7D5A`)
  - Border Lines: `--line` (`#E2E8F0`)
  - App Canvas: `--bg` (`#F8FAFC`)
  - Surface: White (`#FFFFFF`)
  - Muted Text: `--slate-muted` (`#64748B`)
- **Card & Button Radii**:
  - Cards and major containers: `rounded-[12px]` to `rounded-[14px]`.
  - Buttons and interactive chips: `rounded-[9px]` to `rounded-[10px]`.
  - Pills and badges: `rounded-full`.
- **Brand Name**: Always "Doodlepad" — never "DoodlePad".

### Rule 3: Test Suite Discipline
- **Every change must pass the full test suite**: `pnpm test`.
- Currently **666 tests passing with 0 failures**.
- Never comment out, delete, or weaken existing assertions to make a test pass. Fix the implementation.

### Rule 4: Zero TypeScript Errors
- Always run `pnpm --filter @doodlepad/web exec tsc --noEmit`.
- Strict mode is enabled. No `any` escapes where clean domain types exist.

### Rule 5: Respect Next.js 16 Conventions & Traps
- **Proxy Middleware**: The app proxy is `apps/web/src/proxy.ts` (Next.js 16 custom proxy convention), **not** `middleware.ts`.
- **Turbopack**: Do not delete `.next` while a dev server is running.
- **Route Guarding**: Centralized in `apps/web/src/lib/auth/route-guard.ts`. Public routes are registered in `PUBLIC_PATHS`.

---

## 3. Architecture & Codebase Map

### Core Architecture Reference
```
src/
├── app/
│   ├── (dashboard)/            # Authenticated operator, guide, student, parent portals
│   │   ├── dashboard/          # Adaptive operator morning dashboard
│   │   ├── attendance/         # Attendance roster, door kiosk, calm safety headcount
│   │   ├── billing/            # Tuition plans, invoices, offline payments, ESA vouchers
│   │   ├── enrolment/          # Application review queue & enrolment settings
│   │   ├── families/           # Family directory, children, roster actions
│   │   ├── staff/              # Staff directory, timesheet approvals, caregiver ratios
│   │   └── payroll/            # Payroll audits, overtime flags, pre-payroll verification
│   ├── admin/
│   │   └── schools/            # Super Admin tenant health grid, impersonation, Lego config
│   └── api/                    # Server-side API endpoints (REST & Service-Role queries)
│       ├── ai/
│       │   ├── copilot/        # Copilot stream, intent classifier & image generation
│       │   │   └── execute/    # Executable structured tool actions (school suite, attendance)
│       │   └── lesson-plan/    # Inquiry quest & lesson planning assistant
│       ├── families/           # Family endpoints, student linking, CSV bulk import
│       ├── invoices/           # Stripe Connect & offline ledger invoices
│       └── onboarding/         # School creation & classroom configuration routes
├── components/
│   ├── copilot/
│   │   └── SchoolCopilot.tsx   # Slide-out drawer & Fullscreen Workspace mode (⌘J / Escape)
│   ├── layout/                 # Sidebar, header, navigation, impersonation banner
│   └── ui/                     # Tactile buttons, inputs, modals, toast provider
└── lib/
    ├── copilot/
    │   └── tools.ts            # Copilot tool schemas (setup_school_suite, record_attendance)
    ├── modules.ts              # Lego modular engine (11 modules, presets, normalization)
    ├── archetype-taxonomy.ts   # Dynamic school vocabulary, telemetry cards, quick actions
    ├── navigation.ts           # Adaptive primary & workspace navigation
    ├── onboarding.ts           # Onboarding pipeline, progress computation, step guides
    ├── school-context.ts       # Tenant context & primary school resolver
    ├── auth/                   # Route guard, roles (operator, teacher_guide, student, family)
    └── supabase/               # Client and service-role admin clients
```

### The 11 Lego Modules (`apps/web/src/lib/modules.ts`)
1. `portfolios`: Student living portfolios, artifacts, mastery reflections.
2. `curriculum`: Studio planning, inquiry units, learning quests.
3. `gradebook`: Traditional gradebook, weighted grading, report cards.
4. `daily_care`: Naps, feedings, diapering, infant/toddler care logs.
5. `health_safety`: Allergy alerts, emergency pickup contacts, medical forms.
6. `attendance`: Check-in roster, door tablet kiosk, staff timeclock.
7. `scheduling`: Studio calendar, bell schedules, room timetables.
8. `billing`: Invoices, family balances, payment tracking.
9. `vouchers_esa`: State ESA scholarships, voucher claim reconciliations.
10. `feed`: Classroom photo stream, daily moments, announcements.
11. `forms`: Digital enrollment packets, medical releases, waivers.

### The 4 Archetype Presets
- `microschool`: Portfolios + curriculum + scheduling + billing + vouchers + feed + forms.
- `childcare`: Daily care + health/safety + attendance/kiosk + billing + feed + forms.
- `elementary`: Curriculum + gradebook + attendance + scheduling + billing + feed + forms.
- `custom`: Any arbitrary combination of modules.

---

## 4. Recent Production Features (November 2026)

All features below are live and verified on production ([https://school.doodlepad.ai](https://school.doodlepad.ai)).

### 4.1 Copilot Fullscreen Workspace Mode
- **File**: `apps/web/src/components/copilot/SchoolCopilot.tsx`
- **Behavior**:
  - Toggled via `Maximize2` / `Minimize2` header buttons or keyboard shortcut (`⌘J` / `Ctrl+J` to open/close Copilot, `Escape` to drop from Fullscreen back to Drawer).
  - In fullscreen mode (`isExpanded = true`), the component expands across the canvas with `md:left-60 w-auto inset-y-0 right-0 max-w-none`, **strictly preserving the primary left navigation sidebar on desktop**.
  - Internal content container uses an ergonomic `max-w-4xl mx-auto` reading constraint for messages, prompt chips, and the message composer.
  - Suggestion chips render in a responsive multi-column grid (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3`).

### 4.2 In-Stream Educational Image Generation
- **Files**: `apps/web/src/app/api/ai/copilot/route.ts`, `apps/web/src/components/copilot/SchoolCopilot.tsx`
- **Behavior**:
  - Powered by Google GenAI REST API with model `models/gemini-2.5-flash-image`.
  - Intent parser intercepts visual educational requests (e.g., *"Create an image of a mango"*, *"Draw a picture of a butterfly life cycle"*, *"Generate a diagram of a water cycle"*).
  - Base64 image payload is returned inline with text and renders directly in the chat stream with an instant "Download image" button with Lucide `Download` icon.
  - Verified active with production `GEMINI_API_KEY` across Vercel production and preview.

### 4.3 Conversational School Setup Wizard (`setup_school_suite`)
- **Files**: `apps/web/src/lib/copilot/tools.ts`, `apps/web/src/app/api/ai/copilot/execute/route.ts`, `apps/web/src/components/copilot/SchoolCopilot.tsx`
- **Behavior**:
  - Tool action `setup_school_suite` generates structured setup cards for incoming operators with:
    - School name and pedagogical philosophy (Montessori, Reggio Emilia, STEM, Forest School, Classical, Project-Based).
    - Studio pods / classroom cohorts (with age range and student capacity).
    - Lead educator email.
    - Standard monthly tuition.
  - **Execution Handler**: Executes atomic database operations:
    1. Updates school profile in `schools` table.
    2. Provisions classroom cohorts in `school_classes` table with `grouping: 'mixed_age'`.
    3. Provisions foundational curriculum units in `curriculum_plans`.
    4. Invites lead educator in `staff_members`.
  - Triggered via the quick action chip: *"Launch school setup wizard"*.

### 4.4 Onboarding Dependency Decoupling & Enrollment Paths
- **File**: `apps/web/src/lib/onboarding.ts`
- **Behavior**:
  - Decoupled Step 4 (`class` setup) from requiring families (`requires: ['school']` instead of requiring families/teachers).
  - Founders are no longer blocked from naming their classrooms, studios, or learning plans before enrolling families.
  - Expanded `STEP_GUIDES.families` with 3 flexible enrollment pathways so founders know they never have to enter families one by one:
    1. **Bulk CSV Roster Import** (upload spreadsheet with automatic sibling grouping).
    2. **Parent Self-Enrollment Link** (shareable link for parents to register their own family).
    3. **Copilot Quick-Enroll** (e.g. *"Quick enroll student Maya Lin with Step Up scholarship"*).

### 4.5 Gemini AI Model Endpoints & Environment Config
- **Vercel Project**: `prj_YQ7wLS7moknLIJUKCbRyWzW7avdZ` (`doodlepad-microschool`), scope `tazad22`.
- **Reasoning / Tool Intent**: `gemini-2.5-flash` / `gemini-3.8-flash`.
- **Visual Assets**: `models/gemini-2.5-flash-image`.
- Active environment variable `GEMINI_API_KEY` configured in Production and Preview.

---

## 5. Next Recommended Sprints for Codex

Codex should prioritize the following high-leverage tickets:

### Sprint Ticket 1: Bulk CSV Family Roster Import UI Modal
- **Context**: `/api/families/bulk-import` exists on the backend and accepts CSV/JSON payloads, but needs a first-class Tactile Editorial modal trigger on `/families`.
- **Requirements**:
  - Add "Bulk Import" button on `/families` header next to "Add Family".
  - Modal with drag-and-drop CSV upload, live column mapping preview (`Parent Name`, `Parent Email`, `Phone`, `Child Name`, `Grade`, `DOB`).
  - Automatic sibling deduplication by parent email.
  - Test coverage in `apps/web/tests/families-bulk-import-ui.test.mjs`.

### Sprint Ticket 2: Parent Self-Enrollment Portal Link Generator
- **Context**: Founders need a simple URL to post on their website or send in emails where parents fill out family info and child details.
- **Requirements**:
  - Create a "Self-Enrollment Link" card on `/enrolment` and `/families`.
  - Generates secure tokenized enrollment URL (`https://school.doodlepad.ai/enrol/[token]`).
  - One-click copy with toast notification and optional printable QR code.
  - Toggle switch to enable or pause public self-enrollment.

### Sprint Ticket 3: Copilot Interactive Canvas Artifacts
- **Context**: When Copilot produces structured output (e.g. draft lesson plans or invoice previews), render them as interactive cards inside the expanded workspace.
- **Requirements**:
  - Support inline editable unit tables for curriculum proposals.
  - Support one-click "Approve & Apply to Studio" actions.
  - Ensure all components adhere to Design System V3 tokens (`--navy`, `--emerald`, `--line`, `rounded-[12px]`).

---

## 6. Verification & Command Sequence

Whenever you make changes, execute this exact verification sequence:

```bash
# 1. Static Typecheck (must return 0 errors)
npx tsc --noEmit

# 2. Run Test Suite (all 666+ tests must pass)
node --test tests/*.test.mjs

# 3. Compile Production Build (Turbopack, 112 routes)
npm run build
```

### Running Targeted Tests
```bash
node --test tests/lego-modules.test.mjs
node --test tests/archetype-taxonomy.test.mjs
node --test tests/onboarding.test.mjs
node --test tests/no-sparkles.test.mjs
```

---

## 7. Versioning Protocol

**MANDATORY — applies to every single change, bug fix, feature, or PR:**
Before committing, bump the version consistently across all three locations:
1. Root `package.json` → `"version": "<new>"` (source of truth)
2. `apps/web/package.json` → `"version": "<new>"` (must match root)
3. `apps/web/src/lib/version.ts` → `export const APP_VERSION = "<new>"` (displayed in UI)

Use patch for bug fixes, minor for new features, major for breaking changes.
Run `node --test apps/web/tests/version.test.mjs` to verify all three are in sync.
The `version-check` CI job will fail PRs that don't bump the root `package.json` version.

---

## 8. Live Pitch Context: Sage Montessori School (Nov 19, 2026)

Keep all demo surfaces pristine for the upcoming pitch:
- **Client**: Sage Montessori School (Hyannis, MA).
- **Lead**: Ed Stanford (Wildflower Schools Network).
- **Critical Paths**:
  - Door Tablet Check-In Kiosk (`/attendance`).
  - MA EEC Childcare State Voucher Tracking (`/billing`).
  - Photo Feed of Montessori shelf work (`/parents/feed`).
  - Staff Timeclock & Caregiver Ratios (`/staff?tab=timesheets`).
  - Copilot Fullscreen Workspace mode for morning planning (`⌘J`).
