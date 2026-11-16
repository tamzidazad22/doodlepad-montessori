# Codex Operational Manual — Doodlepad Microschool OS
*Target: Codex Dev Agent & Autonomous Engineering Agents*

Welcome, Codex. This document outlines your operational boundaries, design system constraints, command sequences, and architectural patterns for **Doodlepad**.

---

## 1. Operating Philosophy & Multi-Agent Protocol

1. **Extreme Craft & Zero Regressions**: Every line of code written must adhere strictly to Doodlepad's Design System V3 (Tactile Editorial) and must not break existing features or tests.
2. **Scrum Master Protocol**: If operating alongside or orchestrated by a Scrum Master agent:
   - Receive ticket specs with clear file paths and acceptance criteria.
   - Execute the code implementation, tests, and verifications autonomously.
   - Report concise completion status with test outputs.
3. **No Unilateral Architecture Drift**: Build upon existing patterns (`src/lib/modules.ts`, `src/lib/archetype-taxonomy.ts`, `src/lib/navigation.ts`). Do not invent redundant abstractions or third-party dependencies.

---

## 2. The Five Golden Rules (Non-Negotiable)

### Rule 1: Anti-Slop & Editorial Minimalism
- **STRICTLY NO AI SPARKLES, WANDS, MAGIC EMOJIS, OR PURPLE GRADIENTS.**
- No generic tech-bro cards, neon glow borders, or unrequested floating widgets.
- Every visual change is validated by `tests/no-sparkles.test.mjs`. If you add a sparkle or wand icon, the test suite will fail.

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
- **Every change must pass the full test suite**: `node --test tests/*.test.mjs`.
- Currently **656 tests passing with 0 failures**.
- Never comment out, delete, or weaken existing assertions to make a test pass. Fix the implementation.

### Rule 4: Zero TypeScript Errors
- Always run `npx tsc --noEmit`.
- Strict mode is enabled. No `any` escapes where clean domain types exist.

### Rule 5: Respect Next.js 16 Conventions & Traps
- **Proxy Middleware**: The app proxy is `src/proxy.ts` (Next.js 16 custom proxy convention), **not** `middleware.ts`.
- **Turbopack**: Do not delete `.next` while a dev server is running.
- **Route Guarding**: Centralized in `src/lib/auth/route-guard.ts`. Public routes are registered in `PUBLIC_PATHS`.

---

## 3. Architecture & Codebase Map

### Core Architecture Reference
```
src/
├── app/
│   ├── (dashboard)/            # Authenticated operator, guide, student, parent portals
│   │   ├── dashboard/          # Adaptive operator morning dashboard
│   │   ├── attendance/         # Attendance roster, door kiosk, emergency headcount
│   │   ├── billing/            # Tuition plans, invoices, offline payments, ESA vouchers
│   │   ├── enrolment/          # Application review queue & enrolment settings
│   │   ├── staff/              # Staff directory, timesheet approvals, caregiver ratios
│   │   └── payroll/            # Payroll audits, overtime flags, pre-payroll verification
│   ├── admin/
│   │   └── schools/            # Super Admin tenant health grid, impersonation, Lego config
│   └── api/                    # Server-side API endpoints (REST & Service-Role queries)
├── components/
│   ├── layout/                 # Sidebar, header, navigation, impersonation banner
│   └── ui/                     # Tactile buttons, inputs, modals, toast provider
└── lib/
    ├── modules.ts              # Lego modular engine (11 modules, presets, normalization)
    ├── archetype-taxonomy.ts   # Dynamic school vocabulary, telemetry cards, quick actions
    ├── navigation.ts           # Adaptive primary & workspace navigation
    ├── school-context.ts       # Tenant context & primary school resolver
    ├── auth/                   # Route guard, roles (operator, teacher_guide, student, family)
    └── supabase/               # Client and service-role admin clients
```

### The 11 Lego Modules (`src/lib/modules.ts`)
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

### Vocabulary Helper Quick Reference (`src/lib/archetype-taxonomy.ts`)
```typescript
import { getArchetypeVocabulary, getArchetypeTaxonomy } from '@/lib/archetype-taxonomy'

const vocab = getArchetypeVocabulary(archetype)
// vocab.learnerSingular     -> "Learner" | "Child" | "Student"
// vocab.learnerPlural       -> "Learners" | "Children" | "Students"
// vocab.educatorSingular    -> "Guide" | "Caregiver" | "Teacher"
// vocab.classGroupSingular  -> "Studio" | "Room" | "Classroom"
// vocab.assessment          -> "Living Portfolios" | "Daily Care & Milestones" | "Gradebook & Standards"
```

---

## 4. Verification & Command Sequence

Whenever you make changes, execute this verification sequence:

```bash
# 1. Static Typecheck (must return 0 errors)
npx tsc --noEmit

# 2. Run Test Suite (all 656+ tests must pass)
node --test tests/*.test.mjs

# 3. Compile Production Build
npm run build
```

### Running Targeted Tests
```bash
# Run a specific test file
node --test tests/lego-modules.test.mjs
node --test tests/archetype-taxonomy.test.mjs
node --test tests/no-sparkles.test.mjs
```

---

## 5. Authoring New Tests

Tests use the native Node.js test runner (`node:test`) and strict assertions (`node:assert/strict`).

Example pattern:
```javascript
import { test } from 'node:test'
import assert from 'node:assert/strict'

test('feature performs as expected under archetype conditions', () => {
  const result = calculateExpectedOutcome(input)
  assert.equal(result.status, 'success')
  assert.ok(result.presenceRatio >= 0)
})
```

---

## 6. Live Pitch Context: Sage Montessori School (Nov 19, 2026)

Keep all demo surfaces pristine for the upcoming pitch:
- **Client**: Sage Montessori School (Hyannis, MA).
- **Lead**: Ed Stanford (Wildflower Schools Network).
- **Critical Paths**:
  - Door Tablet Check-In Kiosk (`/attendance`).
  - MA EEC Childcare State Voucher Tracking (`/billing`).
  - Photo Feed of Montessori shelf work (`/parents/feed`).
  - Staff Timeclock & Caregiver Ratios (`/staff?tab=timesheets`).
