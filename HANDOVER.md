# Doodlepad Microschool OS — Engineering & Architecture Handover
*Last Updated: 2026-11-19 (Post-Course Series Planner, Student 4-Digit PIN, and Class Workspace Polish)*

Welcome to **Doodlepad**. This document is the master engineering, architectural, and operational handover for Codex, incoming engineers, and autonomous dev agents.

Read this document first, followed by `CODEX.md`, `AGENTS.md`, and `BRAND_GUIDELINES.md`.

---

## 1. Executive Project Overview

Doodlepad is the **Composable Lego-Brick Operating System for Modern Alternative Education**. It powers three primary educational models (and custom hybrids):
1. **Microschools & Inquiry Studios** (multi-age learning, guides, living portfolios, state ESA scholarship vouchers).
2. **Early Childhood Education & Childcare Centers** (infant/toddler daily care logs, naps, bottles, meals, caregiver-to-child ratios, check-in kiosks).
3. **Elementary Academies** (structured grade levels, curriculum units, formal gradebooks, period attendance).

### Production Infrastructure & Environments
- **Live Production URL**: [https://school.doodlepad.ai](https://school.doodlepad.ai) (Vercel deployment on `origin/main`).
- **Repository**: `/Users/tamzidazad/Documents/Codebases/doodlepad-microschool` (`tamzidazad22/doodlepad-microschool`).
- **Vercel Scope**: `tazad22` (Hobby plan, functions deployed to region `iad1` / us-east-1).
- **Primary Database**: **Supabase PostgreSQL East** (`ezxxuxbrqzvgsgnfsufj`, region `us-east-1`, org `odlulutcenaoahhbimdi`, Free plan).
  > **Note**: The legacy Oregon project was migrated to East and deleted on 2026-11-06. All database operations target East.
- **Tech Stack**:
  - **Framework**: Next.js 16 (App Router, Turbopack, React 19).
  - **Language**: TypeScript (`npx tsc --noEmit` clean).
  - **Styling**: Tailwind CSS, Design System V3 (Tactile Editorial tokens).
  - **Backend / Auth**: Supabase Auth & PostgreSQL with Row Level Security (RLS).
  - **Payments & Billing**: Stripe Connect (direct school payouts & offline ledger tracking).
  - **Transactional Email**: Resend API.
  - **Test Runner**: Native Node.js Test Runner (`node --test tests/*.test.mjs`, **1,139 passing tests, 0 failures**).

---

## 2. Major Systems & Core Architecture

### 2.1 The Lego Modular Engine (`src/lib/modules.ts`)
Doodlepad avoids bloated, one-size-fits-all education software by decomposing functionality into **11 composable Lego modules**:

| Module Key | Module Name | Category | Primary Purpose |
| :--- | :--- | :--- | :--- |
| `portfolios` | Student Portfolios | Academics | Living portfolios, mastery artifacts, reflections |
| `curriculum` | Curriculum & Units | Academics | Studio quests, inquiry units, mastery competencies |
| `gradebook` | Gradebook & Reports | Academics | Traditional letter/percentage grades, weighted assignments |
| `daily_care` | Daily Care Logs | Care & Wellness | Nap times, bottle feedings, diapering, meal logs |
| `health_safety` | Health & Safety | Care & Wellness | Allergies, medical alerts, emergency pickup contacts |
| `attendance` | Attendance & Kiosk | Operations | Timestamped student check-in, pin-based kiosk, timeclock |
| `scheduling` | Classes & Timetables | Operations | Studio calendar, bell schedules, recurring sessions |
| `billing` | Tuition & Billing | Finances | Invoicing, autopay, family balances, ledger exports |
| `vouchers_esa` | ESA & Vouchers | Finances | State Education Savings Accounts (ESA) & voucher tracking |
| `feed` | Photo Stream & Feed | Community | Real-time classroom moments, photo albums, announcements |
| `forms` | Forms & Waivers | Community | Digital enrollment packets, medical releases, waivers |

#### Archetype Presets & Normalization
Schools are configured via four archetypes (`SchoolArchetype = 'microschool' | 'childcare' | 'elementary' | 'custom'`).
- **`ARCHETYPE_PRESETS`**: Defines out-of-the-box active modules for each model:
  - `microschool`: Portfolios, curriculum, health & safety, attendance, scheduling, billing, ESA vouchers, feed, forms. (Gradebook and daily care disabled).
  - `childcare`: Daily care logs, health & safety, attendance/kiosk, billing, feed, forms. (Portfolios, curriculum, gradebook, scheduling disabled).
  - `elementary`: Curriculum, gradebook, health & safety, attendance, scheduling, billing, feed, forms. (Portfolios, daily care, vouchers disabled).
- **Normalization**: `normalizeModuleVisibility(raw)` validates and guarantees all 11 boolean keys exist without undefined leaks.
- **Archetype Detection**: `detectArchetype(visibility)` matches a tenant's module set against preset signatures, returning `'custom'` if tailored.

#### Hybrid Microschool (`hybrid_microschool`)
A fifth `SchoolArchetype` for hybrid microschools (Tue-Thu synchronous online multi-age classes, Friday community projects, skill-level tutoring groups, mastery reporting plus gradebook). This ticket only created the category; feature work lands in later tickets.
- **Preset**: gradebook, portfolios, curriculum, health & safety, attendance, scheduling, billing, ESA vouchers, feed, communication, forms on; `daily_care` off. (Note: the plain `microschool` preset currently has all 12 modules on, so the two differ by `daily_care`.)
- **Vocabulary**: Student/Students, Teacher/Teachers, Class/Classes, Weekly Schedule, Mastery & Gradebook (pill "Hybrid").
- **Navigation**: reuses the microschool operator layout; Progress link is labelled "Mastery & Gradebook" and stays reachable via `portfolios` or `gradebook`; Schedule is "Weekly Schedule", Staff is "Teachers".
- **Storage**: `school_model` lives only inside the `module_visibility` JSON (no DB enum/CHECK), so no migration is needed.
- **Selectable in**: Admin Schools create/edit presets, Settings > School model, SetupSchool picker, onboarding school API (via `isSchoolArchetype`).
- Tests: `tests/hybrid-microschool.test.mjs`. `tests/helpers/load-typescript.mjs` now uses `fileURLToPath` so it works on Windows.

---

### 2.2 Archetype Taxonomy & Dynamic Vocabulary (`src/lib/archetype-taxonomy.ts`)
Different school models reject foreign terminology. Doodlepad's UI dynamically transforms its vocabulary based on the school's archetype:

| School Archetype | Learner (Singular/Plural) | Educator (Singular/Plural) | Grouping (Singular/Plural) | Schedule Unit | Assessment Model |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Microschool** | Learner / Learners | Guide / Guides | Studio / Studios | Studio Schedule | Living Portfolios |
| **Childcare** | Child / Children | Caregiver / Caregivers | Room / Rooms | Daily Routine | Daily Care & Milestones |
| **Elementary** | Student / Students | Teacher / Teachers | Classroom / Classrooms | Bell Schedule | Gradebook & Standards |
| **Custom** | Student / Students | Staff / Staff | Class / Classes | Schedule | Academic Progress |

- **Taxonomy Helper**: `getArchetypeVocabulary(archetype)` and `getArchetypeTaxonomy(archetype)` provide UI badges, labels, and pill descriptors (`🎒 Microschool`, `🧸 Childcare`, `🏫 Elementary`, `🧩 Custom`).

---

### 2.3 Adaptive Navigation (`src/lib/navigation.ts` & `src/components/layout/Sidebar.tsx`)
Navigation is never static:
1. **Archetype Re-ordering**: `primaryNavigation(role, archetype)` groups, orders, and labels links specifically for each school model (e.g., Childcare prioritizes "Care & Kiosk" and "Daily Moments"; Microschools prioritize "Studio Operations" and "Living Portfolios").
2. **Module Gating**: `filterNavigationByModules(navGroups, visibility)` evaluates module toggles and prunes links for disabled features, keeping the sidebar decluttered.
3. **Workspace Sub-Navigation**: `workspaceNavigation()` surfaces secondary contextual tabs (e.g., Attendance vs. Timesheets vs. Enrolment).

---

### 2.4 Operator Dashboard (`src/app/(dashboard)/dashboard/page.tsx`)
The operator morning dashboard adapts immediately to the school archetype:
- **Tailored Telemetry Cards**:
  - *Card 1 (Presence)*: "Learners on Campus" vs. "Children in Care" vs. "Students in Attendance".
  - *Card 2 (Staffing)*: "Guides on Duty" vs. "Caregivers on Shift" vs. "Faculty on Duty".
  - *Card 3 (Pedagogy/Care)*: "Living Portfolios" vs. "Daily Activity & Care" vs. "Gradebook & Units".
  - *Card 4 (Finance)*: "Tuition & ESAs" vs. "Tuition & Subsidies" vs. "Tuition & Accounts".
- **Archetype Quick Actions**: Immediate one-click workflows (Door Tablet Kiosk, Emergency Roll Call Headcount, Timesheet approvals, Photo Feed).

---

### 2.5 Super Admin Multi-Tenant Governance (`src/app/admin/schools/page.tsx`)
Platform Super Admins (defined via `ADMIN_EMAILS`) have unified control over all provisioned tenants:
- **Tenant Health Grid**: Real-time 30-day MRR, overdue tuition badge counts, active student counts, and archetype indicators.
- **Lego Module Configuration Modal**: Super Admins can toggle individual modules on or off for any tenant, or apply archetype presets with one click.
- **Audited Support Impersonation ("View as Operator")**:
  - Endpoint: `POST /api/admin/impersonate` & `DELETE /api/admin/impersonate`.
  - Sets an HMAC-signed session cookie (`doodlepad_support_impersonation`) allowing platform admins to inspect a school exactly as the operator sees it.
  - Displays a sticky top amber banner: *"Viewing as Operator (Support Mode)"* with an instant "Exit View" button.
  - Generates immutable audit logs on start and stop.
- **High-Friction School Deletion**: Super Admin capability to delete orphan/test schools with cascading cleanup of dependencies and strict confirmation modal.

---

### 2.6 Design System V3 (Tactile Editorial)
Doodlepad follows an uncompromising **Tactile Editorial** design philosophy documented in `BRAND_GUIDELINES.md`:
- **Typography**:
  - Primary UI: `Plus Jakarta Sans` (weights 400, 500, 600, 700).
  - Telemetry, Code, Financials & Kiosk Codes: `JetBrains Mono`.
- **Core Color Tokens**:
  - Ink / Primary: `--navy` (`#0F172A`).
  - Brand Accent: `--emerald` (`#0E9E72`, `#10B981`) and `--emerald-dark` (`#0A7D5A`).
  - Borders & Lines: `--line` (`#E2E8F0`).
  - Canvas Background: `--bg` (`#F8FAFC`).
  - Surface: Pure white (`#FFFFFF`).
  - Muted Text: `--slate-muted` (`#64748B`).
- **Tactile Radii**: Containers use `rounded-[12px]` to `rounded-[14px]`. Buttons use `rounded-[9px]` to `rounded-[10px]`.
- **Anti-Slop Rule**:
  - **STRICTLY NO AI SPARKLES, WANDS, PURPLE GRADIENTS, OR UNREQUESTED TECH-BRO ELEMENTS**.
  - Enforced by automated test `tests/no-sparkles.test.mjs` verifying zero sparkle or wand icons across `src/`.

---

### 2.7 School Copilot, Visual Assets & Conversational Setup Wizard
- **Fullscreen Workspace Mode (`src/components/copilot/SchoolCopilot.tsx`)**:
  - Dual modes: slide-out drawer (default) and expansive Fullscreen Workspace (`isExpanded`).
  - Preserves desktop primary left navigation (`md:left-60 w-auto inset-y-0 right-0 max-w-none`) while expanding across the main content area.
  - Ergonomic reading container (`max-w-4xl`), responsive prompt chip grid, and keyboard shortcuts (`⌘J` / `Ctrl+J` toggle, `Escape` drops from fullscreen to drawer).
- **In-Stream Educational Image Generation (`src/app/api/ai/copilot/route.ts`)**:
  - Powered by Google GenAI REST API with model `models/gemini-2.5-flash-image`.
  - Generates inline base64 educational illustrations with an instant "Download image" button with Lucide `Download` icon.
- **Conversational School Setup Wizard (`src/lib/copilot/tools.ts` & `src/app/api/ai/copilot/execute/route.ts`)**:
  - `setup_school_suite` tool generates structured setup cards (school profile, pedagogy, cohorts, lead teacher, tuition).
  - Atomically provisions `schools`, `school_classes`, `curriculum_plans`, and `staff_members`.
- **Onboarding Dependency Decoupling (`src/lib/onboarding.ts`)**:
  - Step 4 (`class`) requires only `['school']`, allowing founders to create studios and curriculum before enrolling families.
  - Documents 3 flexible enrollment paths in `STEP_GUIDES.families` (Bulk CSV Import, Parent Self-Enrollment Link, Copilot Quick-Enroll).

---

### 2.8 Enrolment Application Form Customizer & Forms Intake Architecture
- **Intuitive Form Customizer (`/enrolment`, `src/lib/enrolment-form-builder.ts`, `src/app/(dashboard)/enrolment/FormQuestions.tsx`)**:
  - **Section-Level Controls**: Toggle visibility on/off for core sections (`health`, `contacts`, `activities`) and custom sections. Excluded sections are completely omitted from the public registration form (`/enrol/[token]`).
  - **Field-Level Toggles**: Non-locked core fields feature live toggles with visual status badges ("Included in form" / "Excluded from form").
  - **In-Section Question Addition**: Direct `+ Add question` action embedded inside each section header card, automatically scoping new questions to that section (`section_id`).
  - **Custom Sections**: Operators can create custom sections (`+ Add section`), assign titles/descriptions, move custom questions into them, and delete sections as needed.
  - **Backwards Compatibility**: Stored non-destructively in `enrolment_form_settings.builder.excluded_sections`, `builder.custom_sections`, and `builder.core_field_overrides`. No database migrations required.
  - **Validation Integrity**: Public submission endpoint (`src/app/api/enrol/[token]/route.ts`) checks `checkRequiredCoreFields()` while skipping fields that belong to excluded sections or are set to `enabled: false`.
- **Inquiry & Expression of Interest Forms (`/forms`, `src/lib/forms.ts`)**:
  - `isInquiryForm(form)` isolates prospective inquiry / intake forms (e.g. Expression of Interest) from enrolled student paperwork.
  - Does NOT track enrolled students as "pending" for inquiry forms, preventing false "1 awaiting response" or "Remind families" notifications.

---

### 2.9 Public Expression of Interest Links & Paperwork Routing
- Form cards on `/forms` display explicit status destinations (`🌐 Public Shareable Form` vs. `👥 Parent Portal Form`).
- One-click public link copying (`buildPublicFormLink`) with instant visual feedback.
- Direct external-link opening (`/enrol/{token}?mode=eoi`).

---

### 2.10 Multi-Session Course & Subject Planner (`generateSubjectSeriesDrafts`)
- Segmented scheduler toggle: `[ Standalone Session ]` vs. `[ Course / Subject Series ]`.
- Arbitrary N-session planning (e.g. 12, 24, 36) or term date range recurrence on specific weekdays.
- Live date preview before saving.
- Atomic batch persistence via `batch_sessions` API action.
- Fixed `learning_sessions` schema column bug: topic/title is stored strictly in `activity_snapshot.title`, matching PostgreSQL schema.

---

### 2.11 Young Learner 4-Digit PIN & Tablet Kiosk Sync
- `POST /api/students/[id]/login` accepts 4-digit numeric PINs or 8+ character passwords (`isValidStudentSecret`).
- `POST /api/students/kiosk-sync` enables one-click tablet PIN initialization for all active learners directly from the `🪪 Kiosk PIN & QR cards` sheet.
- QR codes encode `/login?kiosk=1&learner={name}` which auto-opens `YoungLearnerLogin` straight to the 4-digit keypad with pre-filled name.

---

### 2.12 Class Workspace Terminology & Header Redesign
- Complete consolidation from legacy "Section" to "Class".
- Header decluttering with clean top breadcrumb (`← Back to Classes`), readable typography, and singular/plural counts without robotic parentheses.

---

### 2.13 Production Password Reset Flow Repair (DP-AUTH-03)
- **Problem**: Operators resetting passwords on school.doodlepad.ai hit a broken flow — the reset link signed them in but dropped them on the dashboard/getting-started instead of the reset form, or failed entirely.
- **Root cause**: `forgot-password` requested `redirectTo: .../reset-password` directly, bypassing the server-side PKCE code exchange at `/auth/callback`; the callback ignored any destination and always redirected to the role home; and `/reset-password` had no fallback code exchange for links that landed on it directly with a `?code=`.
- **Implementation**:
  - `forgot-password` now requests `redirectTo: ${origin}/auth/callback?next=/reset-password`, routing recovery links through the server PKCE handler.
  - `src/app/auth/callback/route.ts` reads `next` and, when it is a safe root-relative path, redirects there after a successful exchange; otherwise it keeps the role-based home redirect.
  - `src/lib/auth/safe-redirect.ts` (`safeNextPath`) sanitises `next`, rejecting absolute, protocol-relative (`//host`) and backslash payloads to prevent open-redirect abuse.
  - `src/app/reset-password/page.tsx` adds a browser-side `exchangeCodeForSession` fallback when a raw `?code=` is present with no active session, transitioning to `ready` on success or `expired` with a clear message on failure.
- **Verification**: `tests/password-reset-flow.test.mjs` covers `safeNextPath` safety, the callback `next` wiring, the `forgot-password` redirect target, and the reset-page fallback. Full suite + `npx tsc --noEmit` pass.

### 2.14 Users & Roles Management Workspace (DP-ROLES-01)
- **Problem**: `/roles` was a static, read-only set of role cards. Operators had no single place to see everyone affiliated with their school (staff, parents, students, pending invitations) or to invite new team members; the page carried no live data.
- **Architecture**: The consolidation/filtering logic lives in a dependency-free, unit-testable module `src/lib/roles-users.ts` (no `server-only`, no Supabase). It exports the `RoleUser` shape plus `consolidateSchoolUsers`, `filterRoleUsers`, `roleCounts`, and `inviteLinkFor`. The server page shapes raw table rows into that input and passes a plain, serializable `RoleUser[]` to the client — keeping data access on the server and all merge/dedupe rules pure and tested.
- **Implementation**:
  - `src/app/(dashboard)/roles/page.tsx` is now an async server component following the `staff/page.tsx` auth + Promise-based `searchParams` pattern. It gates on `getUserRole(user) === 'operator'`, loads the operator's school, and fetches staff, students (`select('*')`, mapped defensively), families (`id,name,email,phone,user_id,status` — the table has no guardian/emergency columns), and invitations in parallel, all wrapped in try/catch so a load failure degrades to the operator-only roster. `?tab=permissions` selects the reference tab.
  - `src/app/(dashboard)/roles/SchoolUsersClient.tsx` renders a tabbed "Users & Roles" workspace: Tab 1 is a live roster table (User / Email · Login / Role / Status / Actions) with search, role pills + counts, and a status filter; Tab 2 is the restyled role-capability cards. Invited staff and parents reuse `InviteActions`; standalone invitation rows get a copy-link button via `inviteLinkFor`. The invite modal creates a teacher via `POST /api/staff`, or a parent via `POST /api/families` then `POST /api/invitations` (`{ kind: 'parent', familyId, send: true }`), with an honest fallback toast when the family id is not returned. Styling follows Tactile Editorial (navy/emerald/slate/line tokens, `rounded-[13px]` cards) with role accents emerald/amber/blue/purple.
  - `src/app/(dashboard)/roles/loading.tsx` now skeletons the header + tabbed table layout.
- **Verification**: `tests/roles-user-management.test.mjs` covers operator access gating (non-operator redirect), consolidation (kinds/statuses/subMeta + invitation-email dedupe), search/role/status filters, `roleCounts`, and safe `inviteLinkFor` link generation. Full suite (`node --test tests/*.test.mjs`, 1153 tests) and `npx tsc --noEmit` pass, including `tests/no-sparkles.test.mjs`.

### 2.15 Gradebook Skills & Scores Data Model (GB-1)
- **Why**: `learning_records` holds one row per (session, student) with a single `understanding` enum, so it cannot store per-skill 0-4 scores or attempt history for the Hybrid Microschool gradebook. The new model sits beside it; `mastery-progress.ts` and `parent-mastery-server.ts` are unchanged for now. The July assignment/grade tables stay unused.
- **Tables** (migration `supabase/migrations/20261203_gradebook_skills.sql`, private to the backend: RLS on, no policies, no anon/authenticated grants, service_role only):
  - `gradebook_skills`: school_id, class_id (NULL = school-wide), subject, name, description, `source` (`goal`|`custom`), source_activity_id, source_goal, archived, sort_order, created_by, version. Unique per (school, class-or-school-wide, lower(btrim(name))) among non-archived rows.
  - `gradebook_scores`: school_id, student_id, skill_id, class_id, `level` 0..4, `attempt` >= 1, assessed_on, session_id, `note` (<= 2000, parent-facing), `evidence` jsonb array of `{file_id|url,title}`, created_by, version. Unique (student_id, skill_id, attempt).
- **Attempt rules** (`save_gradebook_score(p_actor,p_school,p_student,p_skill,p_data,p_version)`, SECURITY DEFINER, `search_path=''`, service_role only): omit `attempt` for a new row at max+1 with `p_version` 0; sending an existing attempt edits it and needs its current version (stale version fails with 40001, edit bumps `version`); an attempt beyond max+1 or below 1 is rejected, so there are no gaps. History is kept: each re-assessment is a new row. The function also checks the skill is active and in the school, the student is in the school and enrolled in the class, the actor can facilitate the class (`can_facilitate_learning`), the optional session belongs to that class and student, level is a whole number 0..4, note <= 2000, and evidence is an array of objects with a file or link. School-wide skills need `class_id` in the data.
- **Code**: pure logic in `src/lib/gradebook.ts` (`validateScoreInput`, `nextAttempt`, `latestScore`, `bestScore`, `growth`, `skillSummary`, `needsRevisit` (latest level below 3 and at least 14 days old, both inclusive/configurable), `skillsFromActivityGoals`, `milestoneForLevel`, `gradebookEnabled`). Tenant-scoped data helpers in `src/lib/gradebook-server.ts` (every query filters by school_id). No routes or UI yet (GB-2 onward).
- **NOT APPLIED**: the migration has not been run against any database. It was verified statically (`tests/gradebook-migration.test.mjs`) only. Apply it deliberately before any GB route goes live.

---

## 3. Roles & Multi-Tenant Security

### User Roles
1. **`operator`**: School Founder/Director/Principal. Full administrative rights over their school tenant.
2. **`teacher_guide`**: Classroom Teachers and Studio Guides. Scoped to assigned classes, student progress, and attendance.
3. **`student`**: Learners. Access to personal assignments, living portfolio work, learning materials, and schedules.
4. **`family`**: Parents/Guardians. Child feed, daily care moments, billing statements, forms, and authorized emergency pickup configuration.
5. **Platform Super Admin**: Allowed emails defined in `src/lib/supabase/admin.ts` (default `tamzidazad1@gmail.com`, `tazad22@gmail.com`). Access to `/admin`.

### Multi-Tenant Context Resolution
- Multi-tenancy is enforced at the school boundary using `school_id`.
- Context resolver: `src/lib/school-context.ts` (`getPrimarySchoolContextForUser`).
- Client requests utilize Supabase Row Level Security (RLS).
- High-privilege API routes use `createAdminClient()` (`src/lib/supabase/admin.ts`) to query via Supabase Service Role key with explicit tenant filters (`eq('school_id', schoolId)`).
- Middleware: Handled in `src/proxy.ts` (Next.js proxy middleware) using `src/lib/auth/route-guard.ts`.

---

## 4. Testing, Build & Verification Suite

We maintain an exceptionally strict test harness with zero skipped or failing tests:

```bash
# 1. Run full test suite (1,139 tests, ~14s)
node --test tests/*.test.mjs

# Fast targeted tests during iteration (<1s)
node --test tests/enrolment*.test.mjs tests/forms.test.mjs tests/no-sparkles.test.mjs

# 2. Run TypeScript static typecheck (0 errors)
npx tsc --noEmit

# 3. Compile optimized production build (Turbopack, 112 routes, ~3.1s)
npm run build
```

### Complete Verification Pipeline
Before submitting any PR or completing a ticket, run:
```bash
npx tsc --noEmit && node --test tests/*.test.mjs && npm run build
```

---

## 5. Active Milestones & Client Pipeline

### 5.1 Primary Live Milestone: Sage Montessori School (Nov 19, 2026)
- **Prospect**: **Sage Montessori School** (Hyannis, Cape Cod, MA).
- **Key Contact**: **Ed Stanford** (Founding Guide Leader, Wildflower Schools Network).
- **School Profile**:
  - Mixed-age primary Montessori environment (ages 33 months – 6 years).
  - Operations: 8:30 AM – 3:00 PM Core Program ($1,000/month) + 3:00 PM – 5:30 PM Extended Care (sliding-scale).
  - Regulatory: Accepts **Massachusetts EEC State Childcare Vouchers**.
- **Live Pitch Demo Flow (Must remain flawless)**:
  1. **Door Tablet Kiosk**: Fast check-in/out with authorized secondary guardian badges.
  2. **MA EEC Childcare Voucher Tracking**: Sibling discounts, parent co-pay computation, and voucher claim reconciliation.
  3. **Montessori Shelf Work Photo Feed**: Photo stream documenting child milestone moments.
  4. **Staff Timeclock**: Shift check-in/out and caregiver ratio monitoring.

### 5.2 Secondary Prospect: ABC Montessori (Nov 30, 2026 Deliverable)
- **Prospect**: **ABC Montessori** (Peel Region, Ontario, Canada).
- **Key Contact**: **Raj Vekaria** (`rajvekaria@abcmontessori.com`).
- **Deliverable**: Seeded test account with dual-operation separation (Childcare vs. Elementary) and Ontario academic term billing (initial instalment + book fees + Sept–June monthly instalments). Target date: November 30, 2026.

---

## 6. Operational Gotchas, Secrets & Rules of Engagement

1. **Deployment Protocol**:
   - `git push origin main` triggers the automated Vercel production deployment.
   - If deploying via CLI: `npx vercel deploy --prod --yes --token "$VERCEL_TOKEN" --scope tazad22`.
   - **Gotcha**: If HEAD commit is authored by an external contributor, Vercel CLI deploy will block. Solution: commit an empty chore commit authored by `tazad22@gmail.com`.
2. **Database Migrations**:
   - Apply migrations via session pooler direct connection:
     `psql "$SUPABASE_DB_URL" --single-transaction -v ON_ERROR_STOP=1 -f <migration.sql>`
   - Direct port 5432 is IPv6-only; `SUPABASE_DB_URL` points to the `aws-0-us-east-1.pooler.supabase.com` session pooler.
3. **Turbopack Dev Server**:
   - Never run `rm -rf .next` while the Next.js dev server is running (corrupts Turbopack cache).
4. **Middleware Trap**:
   - The route proxy is located at `src/proxy.ts`, **not** `middleware.ts`. Route authorization decisions are governed in `src/lib/auth/route-guard.ts`.
5. **Deny-By-Default Tables**:
   - Sensitive tables (`enrolment_forms`, `enrolment_applications`, `pilot_requests`, `families`) have RLS enabled with service-role-only access.
