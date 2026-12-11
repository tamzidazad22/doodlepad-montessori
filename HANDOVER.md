# Doodlepad Microschool OS — Engineering & Architecture Handover
*Last Updated: 2026-11-21 (Post-Hybrid Microschool type and Gradebook GB-1 to GB-5; gradebook migration NOT yet applied, see 2.20)*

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
  - **Language**: TypeScript (`pnpm --filter @doodlepad/web exec tsc --noEmit` clean).
  - **Styling**: Tailwind CSS, Design System V3 (Tactile Editorial tokens).
  - **Backend / Auth**: Supabase Auth & PostgreSQL with Row Level Security (RLS).
  - **Payments & Billing**: Stripe Connect (direct school payouts & offline ledger tracking).
  - **Transactional Email**: Resend API.
  - **Test Runner**: Native Node.js Test Runner (`pnpm test`, **1,468 tests, 1,410 passing; 58 pre-existing Windows failures on main: `@/lib/email` loader import, no-sparkles icons, onboarding mock**, Windows-safe since `ccac43b`).

---

## 2. Major Systems & Core Architecture

### 2.1 The Lego Modular Engine (`apps/web/src/lib/modules.ts`)
Doodlepad avoids bloated, one-size-fits-all education software by decomposing functionality into **12 composable Lego modules** (`ALL_MODULE_KEYS`):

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
| `communication` | Messages & Announcements | Community | Direct family messaging, school-wide announcements, emergency notices |
| `forms` | Forms & Waivers | Community | Digital enrollment packets, medical releases, waivers |

#### Archetype Presets & Normalization
Schools are configured via five preset archetypes plus custom (`SchoolArchetype = 'microschool' | 'hybrid_microschool' | 'childcare' | 'elementary' | 'custom'`).
- **`ARCHETYPE_PRESETS`**: Defines out-of-the-box active modules for each model. Checked against `apps/web/src/lib/modules.ts` on 2026-11-21: **every preset (`microschool`, `childcare`, `elementary`) turns all 12 modules on, including `gradebook`**. The only exception is `hybrid_microschool`, which is identical except `daily_care` is off. (Earlier versions of this document said gradebook and daily care were disabled for microschool and listed per-model subsets; that was stale.) `DEFAULT_MODULE_VISIBILITY` is a copy of the `microschool` preset.
- **`MODULE_SETTINGS[].archetypes`** is informational (which models a module is recommended for, e.g. `gradebook` lists `hybrid_microschool` and `elementary`); it does not change the presets above. Operators and Super Admins can still toggle any module per school.
- **Normalization**: `normalizeModuleVisibility(raw)` validates and guarantees all 12 boolean keys exist without undefined leaks.
- **Archetype Detection**: `detectArchetype(visibility)` matches a tenant's module set against preset signatures, returning `'custom'` if tailored.

#### Hybrid Microschool (`hybrid_microschool`)
A fifth `SchoolArchetype` for hybrid microschools (Tue-Thu synchronous online multi-age classes, Friday community projects, skill-level tutoring groups, mastery reporting plus gradebook). This ticket only created the category; feature work lands in later tickets.
- **Preset**: gradebook, portfolios, curriculum, health & safety, attendance, scheduling, billing, ESA vouchers, feed, communication, forms on; `daily_care` off. (Verified against `apps/web/src/lib/modules.ts`: the plain `microschool` preset has all 12 modules on, so the two differ only by `daily_care`. Gradebook is therefore on by default for plain microschools too; only the sidebar link is hybrid-only, see 2.17.)
- **Vocabulary**: Student/Students, Teacher/Teachers, Class/Classes, Weekly Schedule, Mastery & Gradebook (pill "Hybrid").
- **Navigation**: reuses the microschool operator layout; Progress link is labelled "Mastery & Gradebook" and stays reachable via `portfolios` or `gradebook`; Schedule is "Weekly Schedule", Staff is "Teachers".
- **Storage**: `school_model` lives only inside the `module_visibility` JSON (no DB enum/CHECK), so no migration is needed.
- **Selectable in**: Admin Schools create/edit presets, Settings > School model, SetupSchool picker, onboarding school API (via `isSchoolArchetype`).
- Tests: `apps/web/tests/hybrid-microschool.test.mjs`. `apps/web/tests/helpers/load-typescript.mjs` now uses `fileURLToPath` so it works on Windows.

---

### 2.2 Archetype Taxonomy & Dynamic Vocabulary (`apps/web/src/lib/archetype-taxonomy.ts`)
Different school models reject foreign terminology. Doodlepad's UI dynamically transforms its vocabulary based on the school's archetype:

| School Archetype | Learner (Singular/Plural) | Educator (Singular/Plural) | Grouping (Singular/Plural) | Schedule Unit | Assessment Model |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Microschool** | Learner / Learners | Guide / Guides | Studio / Studios | Studio Schedule | Living Portfolios |
| **Childcare** | Child / Children | Caregiver / Caregivers | Room / Rooms | Daily Routine | Daily Care & Milestones |
| **Elementary** | Student / Students | Teacher / Teachers | Classroom / Classrooms | Bell Schedule | Gradebook & Standards |
| **Custom** | Student / Students | Staff / Staff | Class / Classes | Schedule | Academic Progress |

- **Taxonomy Helper**: `getArchetypeVocabulary(archetype)` and `getArchetypeTaxonomy(archetype)` provide UI badges, labels, and pill descriptors (`🎒 Microschool`, `🧸 Childcare`, `🏫 Elementary`, `🧩 Custom`).

---

### 2.3 Adaptive Navigation (`apps/web/src/lib/navigation.ts` & `apps/web/src/components/layout/Sidebar.tsx`)
Navigation is never static:
1. **Archetype Re-ordering**: `primaryNavigation(role, archetype)` groups, orders, and labels links specifically for each school model (e.g., Childcare prioritizes "Care & Kiosk" and "Daily Moments"; Microschools prioritize "Studio Operations" and "Living Portfolios").
2. **Module Gating**: `filterNavigationByModules(navGroups, visibility)` evaluates module toggles and prunes links for disabled features, keeping the sidebar decluttered.
3. **Workspace Sub-Navigation**: `workspaceNavigation()` surfaces secondary contextual tabs (e.g., Attendance vs. Timesheets vs. Enrolment).

---

### 2.4 Operator Dashboard (`apps/web/src/app/(dashboard)/dashboard/page.tsx`)
The operator morning dashboard adapts immediately to the school archetype:
- **Tailored Telemetry Cards**:
  - *Card 1 (Presence)*: "Learners on Campus" vs. "Children in Care" vs. "Students in Attendance".
  - *Card 2 (Staffing)*: "Guides on Duty" vs. "Caregivers on Shift" vs. "Faculty on Duty".
  - *Card 3 (Pedagogy/Care)*: "Living Portfolios" vs. "Daily Activity & Care" vs. "Gradebook & Units".
  - *Card 4 (Finance)*: "Tuition & ESAs" vs. "Tuition & Subsidies" vs. "Tuition & Accounts".
- **Archetype Quick Actions**: Immediate one-click workflows (Door Tablet Kiosk, Emergency Roll Call Headcount, Timesheet approvals, Photo Feed).

---

### 2.5 Super Admin Multi-Tenant Governance (`apps/web/src/app/admin/schools/page.tsx`)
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
  - Enforced by automated test `apps/web/tests/no-sparkles.test.mjs` verifying zero sparkle or wand icons across `apps/web/src/`.

---

### 2.7 School Copilot, Visual Assets & Conversational Setup Wizard
- **Fullscreen Workspace Mode (`apps/web/src/components/copilot/SchoolCopilot.tsx`)**:
  - Dual modes: slide-out drawer (default) and expansive Fullscreen Workspace (`isExpanded`).
  - Preserves desktop primary left navigation (`md:left-60 w-auto inset-y-0 right-0 max-w-none`) while expanding across the main content area.
  - Ergonomic reading container (`max-w-4xl`), responsive prompt chip grid, and keyboard shortcuts (`⌘J` / `Ctrl+J` toggle, `Escape` drops from fullscreen to drawer).
- **In-Stream Educational Image Generation (`apps/web/src/app/api/ai/copilot/route.ts`)**:
  - Powered by Google GenAI REST API with model `models/gemini-2.5-flash-image`.
  - Generates inline base64 educational illustrations with an instant "Download image" button with Lucide `Download` icon.
- **Conversational School Setup Wizard (`apps/web/src/lib/copilot/tools.ts` & `apps/web/src/app/api/ai/copilot/execute/route.ts`)**:
  - `setup_school_suite` tool generates structured setup cards (school profile, pedagogy, cohorts, lead teacher, tuition).
  - Atomically provisions `schools`, `school_classes`, `curriculum_plans`, and `staff_members`.
- **Onboarding Dependency Decoupling (`apps/web/src/lib/onboarding.ts`)**:
  - Step 4 (`class`) requires only `['school']`, allowing founders to create studios and curriculum before enrolling families.
  - Documents 3 flexible enrollment paths in `STEP_GUIDES.families` (Bulk CSV Import, Parent Self-Enrollment Link, Copilot Quick-Enroll).

---

### 2.8 Enrolment Application Form Customizer & Forms Intake Architecture
- **Intuitive Form Customizer (`/enrolment`, `apps/web/src/lib/enrolment-form-builder.ts`, `apps/web/src/app/(dashboard)/enrolment/FormQuestions.tsx`)**:
  - **Section-Level Controls**: Toggle visibility on/off for core sections (`health`, `contacts`, `activities`) and custom sections. Excluded sections are completely omitted from the public registration form (`/enrol/[token]`).
  - **Field-Level Toggles**: Non-locked core fields feature live toggles with visual status badges ("Included in form" / "Excluded from form").
  - **In-Section Question Addition**: Direct `+ Add question` action embedded inside each section header card, automatically scoping new questions to that section (`section_id`).
  - **Custom Sections**: Operators can create custom sections (`+ Add section`), assign titles/descriptions, move custom questions into them, and delete sections as needed.
  - **Backwards Compatibility**: Stored non-destructively in `enrolment_form_settings.builder.excluded_sections`, `builder.custom_sections`, and `builder.core_field_overrides`. No database migrations required.
  - **Validation Integrity**: Public submission endpoint (`apps/web/src/app/api/enrol/[token]/route.ts`) checks `checkRequiredCoreFields()` while skipping fields that belong to excluded sections or are set to `enabled: false`.
- **Inquiry & Expression of Interest Forms (`/forms`, `apps/web/src/lib/forms.ts`)**:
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
- `POST /api/students/kiosk-sync` enables one-click tablet PIN initialization for all active learners directly from the `🪪 Student sign-in cards` sheet.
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
  - `apps/web/src/app/auth/callback/route.ts` reads `next` and, when it is a safe root-relative path, redirects there after a successful exchange; otherwise it keeps the role-based home redirect.
  - `apps/web/src/lib/auth/safe-redirect.ts` (`safeNextPath`) sanitises `next`, rejecting absolute, protocol-relative (`//host`) and backslash payloads to prevent open-redirect abuse.
  - `apps/web/src/app/reset-password/page.tsx` adds a browser-side `exchangeCodeForSession` fallback when a raw `?code=` is present with no active session, transitioning to `ready` on success or `expired` with a clear message on failure.
- **Verification**: `apps/web/tests/password-reset-flow.test.mjs` covers `safeNextPath` safety, the callback `next` wiring, the `forgot-password` redirect target, and the reset-page fallback. Full suite + `pnpm --filter @doodlepad/web exec tsc --noEmit` pass.

### 2.14 Users & Roles Management Workspace (DP-ROLES-01)
- **Problem**: `/roles` was a static, read-only set of role cards. Operators had no single place to see everyone affiliated with their school (staff, parents, students, pending invitations) or to invite new team members; the page carried no live data.
- **Architecture**: The consolidation/filtering logic lives in a dependency-free, unit-testable module `apps/web/src/lib/roles-users.ts` (no `server-only`, no Supabase). It exports the `RoleUser` shape plus `consolidateSchoolUsers`, `filterRoleUsers`, `roleCounts`, and `inviteLinkFor`. The server page shapes raw table rows into that input and passes a plain, serializable `RoleUser[]` to the client — keeping data access on the server and all merge/dedupe rules pure and tested.
- **Implementation**:
  - `apps/web/src/app/(dashboard)/roles/page.tsx` is now an async server component following the `staff/page.tsx` auth + Promise-based `searchParams` pattern. It gates on `getUserRole(user) === 'operator'`, loads the operator's school, and fetches staff, students (`select('*')`, mapped defensively), families (`id,name,email,phone,user_id,status` — the table has no guardian/emergency columns), and invitations in parallel, all wrapped in try/catch so a load failure degrades to the operator-only roster. `?tab=permissions` selects the reference tab.
  - `apps/web/src/app/(dashboard)/roles/SchoolUsersClient.tsx` renders a tabbed "Users & Roles" workspace: Tab 1 is a live roster table (User / Email · Login / Role / Status / Actions) with search, role pills + counts, and a status filter; Tab 2 is the restyled role-capability cards. Invited staff and parents reuse `InviteActions`; standalone invitation rows get a copy-link button via `inviteLinkFor`. The invite modal creates a teacher via `POST /api/staff`, or a parent via `POST /api/families` then `POST /api/invitations` (`{ kind: 'parent', familyId, send: true }`), with an honest fallback toast when the family id is not returned. Styling follows Tactile Editorial (navy/emerald/slate/line tokens, `rounded-[13px]` cards) with role accents emerald/amber/blue/purple.
  - `apps/web/src/app/(dashboard)/roles/loading.tsx` now skeletons the header + tabbed table layout.
- **Verification**: `apps/web/tests/roles-user-management.test.mjs` covers operator access gating (non-operator redirect), consolidation (kinds/statuses/subMeta + invitation-email dedupe), search/role/status filters, `roleCounts`, and safe `inviteLinkFor` link generation. Full suite (`pnpm test`, 1314 tests) and `pnpm --filter @doodlepad/web exec tsc --noEmit` pass, including `apps/web/tests/no-sparkles.test.mjs`.

### 2.15 Gradebook Skills & Scores Data Model (GB-1)
- **Why**: `learning_records` holds one row per (session, student) with a single `understanding` enum, so it cannot store per-skill 0-4 scores or attempt history for the Hybrid Microschool gradebook. The new model sits beside it; `mastery-progress.ts` and `parent-mastery-server.ts` are unchanged for now. The July assignment/grade tables stay unused.
- **Tables** (migration `supabase/migrations/20261203_gradebook_skills.sql`, private to the backend: RLS on, no policies, no anon/authenticated grants, service_role only):
  - `gradebook_skills`: school_id, class_id (NULL = school-wide), subject, name, description, `source` (`goal`|`custom`), source_activity_id, source_goal, archived, sort_order, created_by, version. Unique per (school, class-or-school-wide, lower(btrim(name))) among non-archived rows.
  - `gradebook_scores`: school_id, student_id, skill_id, class_id, `level` 0..4, `attempt` >= 1, assessed_on, session_id, `note` (<= 2000, parent-facing), `evidence` jsonb array of `{file_id|url,title}`, created_by, version. Unique (student_id, skill_id, attempt).
- **Attempt rules** (`save_gradebook_score(p_actor,p_school,p_student,p_skill,p_data,p_version)`, SECURITY DEFINER, `search_path=''`, service_role only): omit `attempt` for a new row at max+1 with `p_version` 0; sending an existing attempt edits it and needs its current version (stale version fails with PT409 (HTTP 409), edit bumps `version`); an attempt beyond max+1 or below 1 is rejected, so there are no gaps. History is kept: each re-assessment is a new row. The function also checks the skill is active and in the school, the student is in the school and enrolled in the class, the actor can facilitate the class (`can_facilitate_learning`), the optional session belongs to that class and student, level is a whole number 0..4, note <= 2000, and evidence is an array of objects with a file or link. School-wide skills need `class_id` in the data.
- **Code**: pure logic in `apps/web/src/lib/gradebook.ts` (`validateScoreInput`, `nextAttempt`, `latestScore`, `bestScore`, `growth`, `skillSummary`, `needsRevisit` (latest level below 3 and at least 14 days old, both inclusive/configurable), `skillsFromActivityGoals`, `milestoneForLevel`, `gradebookEnabled`). Tenant-scoped data helpers in `apps/web/src/lib/gradebook-server.ts` (every query filters by school_id). Routes and UI landed in GB-2 to GB-5, see 2.16 to 2.19.
- **NOT APPLIED**: the migration has not been run against any database. It was verified statically (`apps/web/tests/gradebook-migration.test.mjs`) only. Apply it deliberately before any GB route goes live.

### 2.16 Assignment Tracking: Submitted vs On Time (GB-3)
- **Problem**: Teachers and families could not see whether a learner submitted work and whether it was on time. The old UI only showed a "Past due" chip on to-do items.
- **Architecture**: No migration. Everything is derived from `learning_sessions` and `learning_work`. Pure logic lives in `apps/web/src/lib/assignment-tracking.ts` (no database, no `server-only`); `apps/web/src/lib/assignment-tracking-server.ts` loads rows (admin client, every query filtered by `school_id`).
- **Classification rules** (`classifyWork`):
  - **Due time** is the session's `ends_at` (there is no separate due date).
  - **On time**: the learner's FIRST submission was at or before `ends_at`. First submission is the earliest readable timestamp among `revision_history[].submitted_at` and `submitted_at`, so sending again after a revision request does not change the result (the original time is now kept in the history on a plain resubmission via `preserveFirstSubmission`, fixed going forward; rows edited before the fix cannot be recovered, see Known limitations).
  - **Late**: the first submission was after `ends_at` (strictly later).
  - **Missing**: the session has ended (`ends_at` strictly before now), is not cancelled, and there is no work row.
  - **Open**: the session has not ended and there is no work row.
  - **Excluded**: cancelled sessions and sessions whose `ends_at` is unreadable. They are also filtered out in the query (`neq status cancelled`) and never counted as assigned.
  - A work row with no readable timestamp counts as on time. If duplicate work rows exist for a session, the one with the earliest submission wins. A session only counts for a learner if the learner's id is in `student_ids`.
- **Stats**: `assigned` (excludes cancelled), `submitted` (on time + late), `onTime`, `late`, `missing`, `open`, and `onTimeRate` (on time / submitted, null when nothing submitted). Optional `from`/`to` filter on `ends_at`. Loader caps: 1,000 sessions, work fetched in chunks of 100 sessions (5,000 rows per chunk).
- **API** `GET /api/assignment-stats?studentId=` or `?classId=` (exactly one, else 400; both must be UUIDs, else 400; bad `from`/`to` dates, 400). School always comes from the signed-in account via `workflowAccess()`. No gradebook module check.

  | Caller | `classId` | `studentId` |
  | :--- | :--- | :--- |
  | Not signed in / email unverified | 401 / 403 | 401 / 403 |
  | `operator` | Any class in their school (else 403; 404 if the class row is gone) | Any learner in their school (404 if not found) |
  | `teacher_guide` | Only classes they guide (else 403) | Only learners in their classes (else 403) |
  | `parent` | 403 | Only linked, admitted children (else 403) |
  | `student` | 403 | Only themself (else 403) |

- **Where it shows**: `AssignmentStatsCard` ("My assignments") on `/student-work`, the same card on the teacher learner profile (`/teacher-learners/[id]`), and `StudentSessions` now shows "Late" or "Missing" badges (`dueBadge`) instead of "Past due". Figures always carry a text label, not colour alone. The parent gradebook also embeds a summary (2.19).
- **Verification**: `apps/web/tests/assignment-tracking.test.mjs` (classification boundaries, resubmission, cancelled/unreadable exclusion, duplicate rows, ranges, and the access matrix via `authorizeStatsRequest`). Full suite passes; no browser or live-DB check yet.

### 2.17 Teacher Grading Screen (GB-2)
- **Problem**: After GB-1 there was a data model but nowhere to record scores. Hybrid Microschool teachers need a fast grid for "student x skill" levels 0 to 4 with attempt history.
- **Architecture**: Pure helpers with no Next or Supabase imports: `apps/web/src/lib/gradebook-access.ts` (role/module gate, class access, request parsing, skill permissions), `apps/web/src/lib/gradebook-grid.ts` (grid view-model, level labels), and `apps/web/src/lib/gradebook-route.ts` (`gradebookContext()`, server-only plumbing shared by routes). The school always comes from the signed-in user; a `school_id` in a request body is ignored.
- **Routes**:
  - Page: `/gradebook` (`?class=<id>` preselects a class; defaults to the first non-archived class). Non-operator/teacher roles are redirected to their home; a gate failure renders a notice instead.
  - `GET /api/gradebook?classId=`: roster (active students only), active skills (class skills plus school-wide), and all scores for the class.
  - `POST /api/gradebook/scores`: omit `attempt` for a new attempt (201); send `attempt` + `version` to correct an existing one (200; missing/invalid version is 409).
  - `POST /api/gradebook/skills` (create a custom skill for a class), `PATCH /api/gradebook/skills` (archive by default, or restore with `archived:false`), `POST /api/gradebook/skills/sync` (create skills from class plan goals, never duplicates).
  - `GET /api/gradebook/evidence-options` is covered in 2.18.
- **Auth and gating** (`authorizeGradebookAccess`, `authorizeGradebookClass`, `canManageSkill`): only `operator` and `teacher_guide` (403 otherwise; students and parents never reach a school lookup); the school's `module_visibility.gradebook` must be true (403 "not turned on for your school"); a teacher can only use classes they guide (403), an operator gets 404 for a class outside their school; the student must be on the class roster; the skill must be available for that class (422). Teachers can only archive skills of their own classes; school-wide skills (class_id NULL) are operator-only. `/gradebook` was added to the teacher allowed prefixes in `apps/web/src/lib/auth/roles.ts`; operators can reach every path.
- **Navigation**: a "Gradebook" link (`/gradebook`, module `gradebook`) appears ONLY when the archetype is `hybrid_microschool`: in the operator "Progress" group right after "Mastery & Gradebook", and in the teacher group after "Student Progress". `navigationSection` maps `/gradebook` to the `gradebook` section for both roles. Other archetypes get no sidebar link (see Known limitations).
- **UI** (`GradebookClient.tsx`): students as rows and skills as columns; each cell shows the latest level with a text label (Not yet, Introduced, Practising, Confident, Mastered, or Not assessed), attempt count, and a "Revisit" marker (latest level below 3 and at least 14 days old). Header actions: class picker, "Sync skills from class goals", "Add skill"; each skill column has an archive button with a confirm dialog (past scores are kept). A side drawer holds level choice, a parent-facing note (max 2,000), evidence (2.18), "Save attempt" vs "Save correction" (edits the latest attempt), and the attempt history newest first.
- **Keyboard behaviour**: the grid uses a roving tabindex (one tab stop). Arrow keys move between cells; pressing 0 to 4 on a cell opens the drawer with that level preset. In the drawer, 0 to 4 sets the level (ignored while typing in the note or an input), Enter on a focused level radio saves, Escape closes, Tab is trapped inside the panel, and focus returns to the originating cell on close. The grid has `role="grid"`, labelled cells, and an `aria-live` status line.
- **Empty states**: a class with no skills explains why (no curriculum plan assigned, or plans without learning goals), and "Sync skills from class goals" reports what it did (added N, already up to date, archived skills left alone) in a polite live region. Messages come from `apps/web/src/lib/gradebook-empty-state.ts`; the sync response carries `created`, `alreadyPresent`, `archivedSkipped`, `goalsFound`, `hasPlans`, and the class payload carries `hasPlans` and `goalCount`.
- **Verification**: `apps/web/tests/gradebook-screen.test.mjs` (gate matrix, class access, request parsing, skill permissions, grid view-model, navigation entries, route-guard prefix). Full suite passes; the screen has not been exercised in a browser.

### 2.18 Evidence on Scores (GB-4)
- **Problem**: A score alone does not show families how the child approached the work. Teachers need to attach photos, voice clips and documents to a score.
- **Architecture**: Evidence is the existing `gradebook_scores.evidence` jsonb array of `{file_id | url, title}` (no new table). Pure helpers in `apps/web/src/lib/gradebook.ts` (`validateScoreInput`, `normalizeEvidence`, `evidenceKind`, `buildEvidenceOptions`, `MAX_EVIDENCE_ITEMS = 6`, `MAX_EVIDENCE_TITLE_LENGTH = 120`) and `canAccessEvidenceFile` in `gradebook-access.ts`. Files are served only through the existing authorised route `/api/learning-files/[id]`; storage URLs are never exposed (signed URL, 60 seconds).
- **Picker** (`EvidencePicker.tsx`, inside the score drawer): "Pick from student's work" lists files from that student's own submitted work for sessions of the class (`GET /api/gradebook/evidence-options?classId=&studentId=`, newest session first, up to 300 sessions, de-duplicated, only files known in `learning_files` for the school), and "Upload a photo or file" posts to `POST /api/learning-files`. Image files get a thumbnail via `?preview=1`. There is no UI to add a link, although the API accepts http(s) links.
- **Upload limits** (enforced by `/api/learning-files`, with a client pre-check): 1 byte to 10 MB (413 if `content-length` exceeds 11,000,000); PDF, JPEG, PNG, WebP, plain text, Word/PowerPoint/Excel (`.docx/.pptx/.xlsx`), and audio (webm, ogg, mp4, mpeg, wav, x-m4a, aac). Parents cannot upload (403). The picker uses the shared `apps/web/src/lib/learning-file-types.ts` list (no `image/*`, so GIF is not offered) and checks the type client-side before upload.
- **Cap and validation**:
  - At most **6** items per score; the UI disables attaching at 6 and the server rejects more.
  - Server (`validateScoreInput` plus the scores route): each item needs a `file_id` or an `http://`/`https://` URL; titles trimmed and capped at 120 characters; the same `file_id` attached twice is kept once (first title wins).
  - The scores route calls `findMissingEvidenceFiles`: every `file_id` must exist in `learning_files` for the caller's school, else 422. It does NOT check that the file belongs to this student or class (the picker only offers the student's own files, but the API does not enforce it).
  - The database function additionally checks evidence is an array of objects with a file or link (2.15).
- **File access matrix** (`GET /api/learning-files/[id]`; file must be in the caller's school(s) first). The pre-existing rules still apply for operators/teachers/students; evidence adds a grant only when the file is attached to a score:

  | Caller | Opens the file when |
  | :--- | :--- |
  | `operator` | Any file in their school (existing rule) |
  | `teacher_guide` | Existing rules (uploaded by them, school-level file, session resource, work in their sessions), or the file is evidence on a score for a class they guide |
  | `student` | Existing rules (uploaded by them, resource of their sessions), or the file is evidence on their own score |
  | linked `parent` | ONLY when the file is evidence on a score of their own linked, admitted child (previously always 403). Otherwise 403 "not shared with families" |
  | Anyone else, or another school | 403 / 404 |

  If the gradebook tables are unavailable, `listScoresWithEvidenceFile` returns an empty list, so nothing extra is granted. The evidence check does not look at the gradebook module flag (see Known limitations).
- **Verification**: `apps/web/tests/gradebook-evidence.test.mjs` (validation, cap, dedupe, `normalizeEvidence`, `buildEvidenceOptions`, file access matrix) and an updated `apps/web/tests/workflow.test.mjs`. No browser check of the picker or real uploads yet.

### 2.19 Parent Gradebook View (GB-5)
- **Problem**: The parent Progress page only showed mastery derived from session `understanding`. Parents need to see the teacher's real 0 to 4 skill scores, notes and work samples.
- **Architecture**: Pure view-model `apps/web/src/lib/parent-gradebook.ts` (`buildParentGradebook`, `shouldUseRealGradebook`, `parentEvidence`); loader `apps/web/src/lib/parent-gradebook-server.ts` (`loadGradebookForChildren`); UI `apps/web/src/components/mastery/ParentGradebookView.tsx`, wired into `/parents/mastery` (`page.tsx` loads it in parallel with derived mastery; `ParentMasteryClient.tsx` chooses the view).
- **Fallback rules** (a child falls back to the derived mastery/portfolio view when any of these hold): the school's `gradebook` module is off; the child has zero saved scores; the scores or skills query errors or returns nothing (including when the migration has not been applied). The choice is per child, so siblings can see different views. Optional pieces degrade silently: the assignment summary is omitted if it fails to load.
- **What parents see**: skills grouped by subject (subjects sorted alphabetically with "General" last; skills with a blank subject go under "General"), each with the latest level and label, a trend (Improving, Dipped since last time, Holding steady, First check), "Best so far" when higher than the latest, a "Being revisited" marker, and the full attempt history (date, level, teacher note, evidence links that open in a new tab). A summary line "Submitted X of Y, On time, Late, Missing" appears when the child has assigned work (no "Open" count). Evidence links use `/api/learning-files/<id>` (access per 2.18) or http(s) links.
- **Privacy**: children come from `ParentBase` (linked and admitted only); every query filters by `school_id` and the child ids; only parent-facing columns are selected (`student_id, skill_id, level, attempt, assessed_on, note, evidence`); other students' rows are ignored again in `buildParentGradebook`; evidence entries are parsed with the shared `normalizeEvidence` (links must be http(s)). The `note` field is the parent-facing note, so teachers should treat it as visible to families as soon as it is saved. Archived skills are hidden from families (since `0c2995f`): the loader selects `archived`, `visibleParentSkills`/`visibleParentScores` drop archived skills and their scores, a child whose only scores are on archived skills falls back to derived mastery, and restoring a skill brings its scores back.
- **Verification**: `apps/web/tests/parent-gradebook.test.mjs` (grouping, ordering, fallback rules, other-student isolation, evidence parsing).
- **Evidence handling** (`parentEvidence` in `parent-gradebook.ts`, since `e2619fe`): reuses `normalizeEvidence` and `evidenceFileUrl` from `gradebook.ts` instead of its own parser. A `file_id` must be a UUID; at most 6 evidence items per score (`MAX_EVIDENCE_ITEMS`); duplicate file ids are shown once; an untitled file is titled "Student work" and an untitled link is titled with its URL; only http/https links are kept; image detection uses the shared kind plus an image extension (png, jpg/jpeg, webp, gif, svg), also when followed by a query string, on a link URL or a file title. No browser or live-DB check yet.

### 2.19a Gradebook Revisit Queue (GB-6)
- **What**: a "To revisit" tab next to the grid on `/gradebook` (no new route, API call or query; it is computed from the class data the page already loads). The tab header shows a count badge. Rows are grouped by skill or by student (toggle) and show the level as text (for example "2 Practising"), the trend, attempts, last assessed date and "N days ago". "Add another attempt" opens the existing score drawer in new-attempt mode for that student and skill (same `openCell` handler as the grid; focus returns to the button on close).
- **Rules** (`buildRevisitQueue` in `apps/web/src/lib/gradebook-grid.ts`, reusing `needsRevisit` and `skillSummary`): latest attempt below the "Level below" value and assessed at least "Not assessed in" days ago (inclusive). Never-assessed pairs and archived skills are excluded; invalid dates are never revisit; a future date is not revisit and `daysSince` is clamped to 0. Sorted most overdue first, then lowest level, then student name, skill name and ids. Helpers: `groupRevisitBySkill`, `groupRevisitByStudent`.
- **Thresholds**: "Not assessed in" 7, 14 (default), 21 or 30 days; "Level below" 2, 3 (default) or 4. Kept in component state only (reset on reload). The same two values are passed to `buildGradebookGrid`, so the grid cell "Revisit" tag and the queue cannot disagree.
- **UI semantics**: real tabs (`tablist`/`tab`/`tabpanel`, arrow keys, Home/End); action buttons are labelled with student and skill.
- **Verification**: `apps/web/tests/gradebook-revisit.test.mjs` (boundaries, ordering, grouping, thresholds, grid/queue agreement, source wiring). Full suite (1314 tests) and `pnpm --filter @doodlepad/web exec tsc --noEmit` pass. Not exercised in a browser.

### 2.20 Gradebook Rollout Status
- **The migration `supabase/migrations/20261203_gradebook_skills.sql` is NOT applied to any database** (not staging, not production). It was verified statically only (`apps/web/tests/gradebook-migration.test.mjs`).
- **Without the migration**: the teacher screen and `/api/gradebook/*` fail with an error because the `gradebook_*` tables and `save_gradebook_score` do not exist; the parent view silently falls back to derived mastery; evidence file access grants nothing extra. Assignment tracking (2.16) needs no migration and works today.
- **No browser or live-database verification has been done** for any gradebook screen. Everything is covered by unit and static tests plus `tsc`.
- **Recommended steps** (nothing here has been done; per the deployment preference, deploy and migrate only when explicitly asked):
  1. Apply `20261203_gradebook_skills.sql` to a staging database first (see section 6 for the `psql` command).
  2. Use a staging school with the `hybrid_microschool` archetype and `gradebook` on; verify the sidebar link for operator and teacher.
  3. Verify teacher grading: sync skills from goals, add a skill, score a cell by keyboard and mouse, save a correction, check attempt history and the Revisit marker, and confirm a teacher cannot open another teacher's class.
  4. Verify evidence: pick from student work, upload a photo and a PDF, hit the 6-item cap, and confirm a file over 10 MB is refused.
  5. Verify the parent view as a linked, admitted parent: real scores, notes, evidence links, assignment summary, and fallback for a child with no scores.
  6. Verify file access: teacher of the class, the student, the linked parent can open evidence files; an unlinked parent, a teacher of another class, and a user from another school cannot.
  7. Only then apply to production, on explicit instruction.

### 2.21 Known Limitations (Hybrid Microschool and Gradebook)
- Editing a saved score only bumps its `version` in place; there is no edit-history table, so earlier values of a corrected attempt are not kept (re-assessments are new attempts and are kept).
- Goal-sourced skills have a blank `subject` (`syncSkillsFromGoals` selects only `id,goals`), so they appear under "General" for parents until a subject is set; the "Add skill" form can set a subject, but there is no UI to edit a skill's subject after creation.
- A resubmission used to move `submitted_at` later (`/api/student/work`). This is FIXED going forward (`eeee6f5`): on a plain edit of already-submitted work, `preserveFirstSubmission` (`apps/web/src/lib/first-submission.ts`) seeds the original submission into `revision_history[0]` before the RPC overwrites `submitted_at`, so assignment tracking's earliest-timestamp rule keeps the on-time status. No migration is needed (`revision_history` is an existing jsonb column). Remaining caveats:
  - Rows that were edited before the fix cannot be recovered; they can still read as late.
  - After a student's first plain edit, the history gains one entry for the original submission, which is visible in the teacher revision history.
  - The route reads the existing row before calling the RPC without a lock, so concurrent submissions can race (the RPC version check raises PT409, HTTP 409).
- FIXED: archived skills are hidden from parents (loader selects `archived`; the view-model ignores archived skills and a child with only archived-skill scores falls back to derived mastery; restoring a skill brings its scores back).
- FIXED: allowed upload types now live in `apps/web/src/lib/learning-file-types.ts`, used by `/api/learning-files` and the evidence picker (no `image/*`, with a friendly client-side type check).
- Evidence file access (`/api/learning-files/[id]`) does not check the gradebook module flag: a score's evidence stays openable by its teacher, student and linked parent even if the school later turns the module off.
- Evidence attach validation checks that a file exists in the school, not that it belongs to that student or class (the picker only offers the student's own files).
- `/gradebook` and `/api/gradebook/*` work by URL for any school with the gradebook module on, not only hybrid schools. Because all presets have the module on, this includes plain microschools; only the sidebar link is hybrid-only.
- Parents see every saved score, note and attachment immediately; there is no draft or publish step.
- An assignment's due time is the session end (`ends_at`); there is no separate due date.
- The evidence picker has no way to add a plain link (the API supports it), and the UI can archive skills but not restore them (the API can).

### 2.22 Weekly Themes (WT-1)
- **Why**: Katelynn's hybrid microschool runs one inquiry question per week across ELA, math, science and social studies (e.g. "How energy shapes power"). Units are per subject, so there was no cross-subject theme. WT-1 is the data model, server module and API only; the editor and banners (WT-2) and newsletter auto-fill (NL-1/NL-2) come later. No UI, no navigation change.
- **Model** (`supabase/migrations/20261206_weekly_themes.sql`): table `weekly_themes` (id, school_id, class_id NULL = school-wide with composite FK to `school_classes(school_id,id)`, `week_start` date, `question` 1-200 after trim, `summary` <= 1500, `subject_focus` jsonb array of `{subject, focus}` max 8 items, created_by, created_at, updated_at, `version`). One theme per (school, class-or-school-wide, week_start) via a unique index on `coalesce(class_id, zero-uuid)`. RLS on, no policies, REVOKE from anon/authenticated, GRANT to service_role. Writes go through `save_weekly_theme(p_actor,p_school,p_data,p_version)` (SECURITY DEFINER, `search_path=''`, service_role only, advisory lock, new row needs version 0, update needs the current version, else SQLSTATE PT409 (HTTP 409)). Deletes are a plain school-filtered delete in the server module.
- **Week definition**: reuses the school week from `apps/web/src/lib/week-calendar.ts` (`mondayOf`, Monday to Sunday). `week_start` is always a Monday (CHECK on `isodow = 1`; the app normalises any date to its Monday). Pure date arithmetic, so DST and year ends are safe. "Today" for loaders comes from the school time zone (`getSchoolTimeZone`, `todayIn`).
- **Rules** (`apps/web/src/lib/weekly-theme.ts`, mirrored by the SQL function): question trimmed to one line; summary <= 1500; at most 8 focus items, each a non-empty subject <= 60 and a focus <= 300; subjects unique case-insensitively. Helpers: `validateThemeInput`, `weekStartFor`, `nextWeekStart`, `themeForDate` (a class theme beats the school-wide one; duplicates resolve by updated_at, version, id), `themesForRange`, `subjectFocusFor`, `themeSummaryLine`, `weeklyThemesEnabled`.
- **API** (`/api/weekly-themes`, school always from the session): `GET ?from=&to=&classId=` (both dates required, max 400 days) returns `{themes}`; `POST {classId?, weekStart, question, summary?, subjectFocus?, version?}` creates (omit version or 0, 201) or updates (current version, 200); `DELETE ?id=&version=` (version optional). Errors: 403 role/module/ownership, 404 unknown, 409 stale version or duplicate, 422 invalid, 503 migration not applied.
- **Auth matrix** (pure helpers in `apps/web/src/lib/weekly-theme-access.ts`: `authorizeThemeAccess`, `canManageTheme`, `authorizeThemeRead`, `parseThemeListQuery`, `parseThemeRequest`): operator reads and manages school-wide and any class theme in their school; teacher_guide reads school-wide plus their classes' themes and manages only class themes for classes they guide, never school-wide; students and parents get 403 (they will read through server loaders in WT-2). School-wide is operator-only in BOTH layers: the API (`canManageTheme`) and SQL (`schools.operator_id` or an active `school_operators` row). Class themes use `can_facilitate_learning` and reject archived classes.
- **Module gate**: the `curriculum` module must be on (`weeklyThemesEnabled`, strictly true), since the theme is part of inquiry curriculum planning. Choice is easy to change in one helper.
- **Loaders**: `apps/web/src/lib/weekly-theme-server.ts` exports `listThemes`, `getTheme`, `saveTheme`, `deleteTheme` and `loadCurrentTheme(schoolId, {classIds?, now?, timeZone?})` (class-specific theme first, else school-wide). Every query filters by school_id and has a row limit. Until the migration is applied, readers return `[]`/null (logged once) and writes answer 503.
- **NOT APPLIED**: `20261206_weekly_themes.sql` has not been run against any database; it is verified statically only (`apps/web/tests/weekly-theme-migration.test.mjs`, logic and wiring in `apps/web/tests/weekly-theme.test.mjs`). No live-database or browser check yet.
- **Weekly Themes UI (WT-2)**: editor at `/weekly-theme` (operator and teacher_guide; module `curriculum`; sidebar entry `Weekly Theme` next to Curriculum for operators and after the schedule for teachers, not shown for childcare) with week navigator (school time zone), scope selector (whole school, or a class; teachers get the school-wide theme view-only), question/summary counters, up to 8 subject focus rows with quick-add chips, save with `version`, delete with confirm, copy last week, and a next-four-weeks list. 409 offers a reload; 503 shows a plain 'not switched on' message. Banner `apps/web/src/components/WeeklyThemeBanner.tsx` (renders nothing without a theme) is mounted on parent home (classes of admitted linked children only), student home (own classes), teacher home (own classes) and the sessions page (selected class; teachers only their own). Each mount calls `loadCurrentTheme` inside try/catch and shows no banner on any failure, so pages render normally while the migration is unapplied. Pure helpers in `apps/web/src/lib/weekly-theme-view.ts`; tests in `apps/web/tests/weekly-theme-ui.test.mjs`. Not browser-checked; layout at 375px unverified.

### 2.23 Newsletter Composer (NL-1)
Drafts only. Katelynn builds a family newsletter about the inquiry theme, lessons and skills; the composer auto-fills a draft from Doodlepad data over a date range (weekly or monthly, up to 93 days), lets the operator edit and preview it, and saves it. **Sending and the parent view are NL-2** (see the subsection below).
- **Model**: table `newsletters` (school_id, class_id NULL = all families, title 1-160, date_from/date_to with range <= 93 days, `sections` jsonb array <= 12 of `{id, kind: theme|sessions|skills|text, heading <= 120, body <= 5000}`, status `draft|sent`, sent_at, recipient_count, version). RLS on, no policies, service_role only. All saves go through the SECURITY DEFINER `save_newsletter(p_actor, p_school, p_data, p_version)`: operator only, school/class ownership, drafts only (sent rows raise 23514), optimistic version (new row 0, else PT409). Drafts are deleted with a plain school-filtered delete restricted to `status='draft'`.
- **Layers**: `apps/web/src/lib/newsletter.ts` (pure: validation, `buildNewsletterDraft`, `renderNewsletterText`, `sectionOps`, `presetRange`, `newslettersEnabled`), `newsletter-access.ts` (pure request rules), `newsletter-server.ts` (admin client, school_id on every query, `gatherNewsletterInputs`), `newsletter-route.ts` (context), `/api/newsletters` and `/api/newsletters/draft`, page `apps/web/src/app/(dashboard)/newsletters/`.
- **Privacy rule**: auto-filled content is class-level only: weekly theme (question, summary, subject focus), activity titles by class and date (cancelled sessions excluded, de-duplicated, max 20 lines), and skill or goal names with counts (max 12) from `learning_records.goal_refs` plus gradebook skill names with score counts. Student names/ids, private notes, attendance and per-child data are never selected, and the pure builder reads a whitelist of fields so extra fields on its inputs are ignored (tested with hostile input).
- **API / auth matrix**: operator only (teacher_guide, student, parent, admin: 403) and the `communication` module must be on (`newslettersEnabled`). School id comes from the session only. `GET /api/newsletters` (list, no bodies) or `?id=` (one); `POST /api/newsletters` (create without id/version, update with id + current version); `DELETE /api/newsletters?id=` (drafts only, sent = 422); `POST /api/newsletters/draft {from,to,classId?}` returns an unsaved auto-filled draft. A class must belong to the school (404). Codes: 403, 404, 409 (stale version / 23505), 422 (validation, sent row), 503 (migration not applied: "Newsletters aren't switched on for this school yet. Ask your Doodlepad administrator.").
- **Graceful degradation**: `gatherNewsletterInputs` returns empty arrays when `weekly_themes`, gradebook tables, or other optional tables are missing; list/get answer 503 when `newsletters` is missing, and the page shows the friendly message instead of crashing.
- **NOT APPLIED**: `supabase/migrations/20261207_newsletters.sql` has not been run against any database; verified statically only (`apps/web/tests/newsletter*.test.mjs`).

#### NL-2 sending and parent view
Operators can now email a saved draft to families and parents can read sent newsletters in the portal.
- **Flow**: operator opens a saved draft at `/newsletters` (sidebar entry "Newsletters", module `communication`, for every operator layout). With no unsaved changes the composer offers "Send me a test" and "Send to families". `GET /api/newsletters/recipients?id=` returns only `{ count, capped, emailConfigured }`. "Send to families" opens a confirmation dialog (audience, subject "School: Title", "cannot be undone", Cancel has focus). `POST /api/newsletters/send { id, version, mode: 'test'|'all', confirm? }` does the rest. After a send the newsletter is read-only and shows "Sent to N families on <date>".
- **Safety rules**: (1) `mark_newsletter_sent` is an atomic draft -> sent transition in the database (row lock, status must be `draft` else 23514, version must match else PT409, operator only, service_role only). The route calls it FIRST and sends email only after it succeeds, so a double click or second tab cannot send twice; a stale version is 409 and an already sent newsletter is 422. (2) Test mode sends exactly one copy to the signed-in operator's own address with subject `[Test] ...`, never changes status or version, and is rate limited to one per 5 seconds per operator (in-memory, best effort). (3) 'all' needs `confirm === true` and the current version. Pure decisions live in `newsletter-access.ts` (`parseSendRequest`, `authorizeSend`, `sendPlan`) and are unit tested: unconfigured email -> 503 "Email isn't set up yet, so nothing was sent." and zero recipients -> 422, both BEFORE anything is marked. (4) Content is rendered from the SAVED row and recipients come from the database; the body is never trusted for school, text or addresses. (5) Cap of 200 recipients (`MAX_RECIPIENTS`, same as announcements); if more families exist the UI says only the first 200 receive it. (6) Sending uses `after()` with a 600 ms gap (`SEND_GAP_MS`), replyTo the school contact email, and an idempotency key per (newsletter id, hashed recipient). Failures are logged as counts only: `Newsletter <id>: N of M emails failed.`, never addresses.
- **Privacy**: `resolveNewsletterRecipients(schoolId, classId|null)` (in `newsletter-server.ts`) returns de-duplicated lowercase active-family emails (all active families, or the families of active children in the non-archived class), every query filtered by `school_id`. It deliberately duplicates the announcements logic because the announcements route was left untouched. Addresses never reach the browser; the UI only receives a count.
- **Email**: `newsletterEmail` is in `apps/web/src/lib/newsletter-email.ts`, NOT in `email-templates.ts` as first planned: it needs `renderNewsletterText` from `newsletter.ts`, and a new import in `email-templates.ts` would break the many tests that load that file without a dependency map. It reuses `escapeHtml` from there, escapes every user string, uses `white-space:pre-line`, and the only remote image is the school logo. The "Read on Doodlepad" button links to `/parents/newsletters/<id>` on the site origin (`siteOrigin`).
- **Parent view**: `/parents/newsletters` (list, newest sent first) and `/parents/newsletters/[id]` (detail). Loader `apps/web/src/lib/parent-newsletters-server.ts` works from `getParentBase` (so only linked, admitted children's classes count), filters `school_id` and `status='sent'`, includes school-wide (`class_id` null) plus those classes, selects only needed columns (sections only on the detail), degrades to an empty list if the table is missing, and re-applies the pure `filterParentNewsletters` rule from `apps/web/src/lib/parent-newsletters.ts`. Sections render as plain text with `white-space: pre-wrap`; there is no HTML injection. Parent sidebar entry "Newsletters" (module `communication`). `canAccessPath` already allows `/parents/*` for parents and bounces teachers and students, so `roles.ts` needed no change.
- **Migration amended in place**: `20261207_newsletters.sql` gained `mark_newsletter_sent(p_actor, p_school, p_id, p_version, p_recipient_count)`. The file had never been applied anywhere, so no second migration was created. Apply it once (it still contains the NL-1 table and `save_newsletter`); do not apply twice expecting an upgrade path from a partially applied older copy.
- **Unverified**: no browser check, no live database, the migration (including `mark_newsletter_sent`) has not been executed, and no email has ever been sent from this code. First real send must be done by an operator pressing Send in a staging school, after "Send me a test".
- **Known limitations**: no scheduled send; no unsubscribe or consent handling beyond "active families"; delivery failures are only logged (the UI cannot show a sent/failed split); a 200 recipient cap per newsletter; parents see a newsletter in the portal immediately when it is sent; the test-send rate limit is per server instance; the sending loop runs in `after()` and could be cut short by a platform timeout on a large audience (there is no resume), in which case the newsletter is already marked sent.

### 2.24 Version-conflict SQLSTATE (PT409)

- **Live finding**: in this project's Supabase REST gateway, a plpgsql function that raises with `ERRCODE='40001'` (serialization_failure) makes the request HANG until a 504 upstream timeout, because gateways and poolers treat 40001 as retryable. Other codes (23514, 42501) return in about 0.5 s with a normal 400/403 body.
- **Fix**: stale-version conflicts in `save_gradebook_score`, `save_weekly_theme`, `save_newsletter` and `mark_newsletter_sent` now raise `USING ERRCODE='PT409'` (same messages). PostgREST maps `PTnnn` SQLSTATEs to HTTP status nnn, so the response is HTTP 409 with `code: "PT409"`. The app maps conflicts through `isVersionConflictCode` in `apps/web/src/lib/db-errors.ts`, which accepts both `PT409` and the legacy `40001`.
- **Rollout**: the three migrations (`20261203_gradebook_skills.sql`, `20261206_weekly_themes.sql`, `20261207_newsletters.sql`) were already applied with 40001 and MUST be re-run after this change. They are idempotent (CREATE TABLE/INDEX IF NOT EXISTS, CREATE OR REPLACE FUNCTION, REVOKE/GRANT, ENABLE RLS), so re-running is safe.
- **Verify read-only afterwards**: from a service-role context call `save_newsletter` with `p_data: {}` and `p_version: -1` (valid actor and school ids). It must return quickly with HTTP 409 and `code: "PT409"` instead of timing out.
- **Legacy functions** (`supabase/migrations/20261208_version_conflict_pt409_legacy.sql`, NOT yet applied): redefines, with `CREATE OR REPLACE` (function bodies only; no tables or data), the four older functions whose latest definition still raised 40001: `save_learning_session` (latest body from `20261204_learning_sessions_nullable_activity.sql`), `save_learning_record` and `publish_learning_update` (from `20261008_learning_workflow.sql`), `submit_learning_work` (from `20261112_student_work_username_login.sql`). One raise converted in each (the 8 raises in the older files collapse to these 4 once superseded definitions are ignored). The file was generated mechanically and `apps/web/tests/pt409-legacy-migration.test.mjs` proves each body is identical to the latest older definition except `40001` -> `PT409`; REVOKE/GRANT lines are restated. Nothing was left at 40001.
- **Order for the legacy migration**: (1) merge and deploy the app code FIRST (`api/learning-workspace` and `api/student/work` now map both `PT409` and `40001` to 409, inline lists); (2) only then run the migration in the Supabase SQL editor. Running it before the deploy would turn these conflicts into 400s until the code is live.
- **Verify the legacy migration read-only afterwards**: `select prosrc like '%PT409%' from pg_proc where proname in ('save_learning_session','save_learning_record','publish_learning_update','submit_learning_work')` returns true for all four, and no function in `public` still has `ERRCODE='40001'` in `prosrc`. Then a stale-version teacher save or student work submit returns 409 quickly instead of a 504.

---

## 3. Roles & Multi-Tenant Security

### User Roles
1. **`operator`**: School Founder/Director/Principal. Full administrative rights over their school tenant.
2. **`teacher_guide`**: Classroom Teachers and Studio Guides. Scoped to assigned classes, student progress, and attendance.
3. **`student`**: Learners. Access to personal assignments, living portfolio work, learning materials, and schedules.
4. **`family`**: Parents/Guardians. Child feed, daily care moments, billing statements, forms, and authorized emergency pickup configuration.
5. **Platform Super Admin**: Allowed emails defined in `apps/web/src/lib/supabase/admin.ts` (default `tamzidazad1@gmail.com`, `tazad22@gmail.com`). Access to `/admin`.

### Multi-Tenant Context Resolution
- Multi-tenancy is enforced at the school boundary using `school_id`.
- Context resolver: `apps/web/src/lib/school-context.ts` (`getPrimarySchoolContextForUser`).
- Client requests utilize Supabase Row Level Security (RLS).
- High-privilege API routes use `createAdminClient()` (`apps/web/src/lib/supabase/admin.ts`) to query via Supabase Service Role key with explicit tenant filters (`eq('school_id', schoolId)`).
- Middleware: Handled in `apps/web/src/proxy.ts` (Next.js proxy middleware) using `apps/web/src/lib/auth/route-guard.ts`.

---

## 4. Testing, Build & Verification Suite

We maintain an exceptionally strict test harness with zero skipped or failing tests:

```bash
# 1. Run full test suite (1,674 tests, 8 known failures listed below, on the Windows dev box as of 2026-11-22)
#    tests/helpers/load-typescript.mjs now resolves imports missing from a test's dependency map: explicit
#    entries win; `@/` and relative imports load the real src file; server-only/next/react are inert stubs;
#    @/lib/email and @/lib/supabase/* and @supabase/* are stubbed (email never sends, DB access throws unless faked).
#    Windows-safe: test path handling was fixed in ccac43b (fileURLToPath in tests/helpers/load-typescript.mjs
#    plus path fixes in six test files) and time-dependent tests were stabilised.
pnpm test

# Fast targeted tests during iteration (<1s)
pnpm --filter @doodlepad/web exec node --test tests/enrolment*.test.mjs tests/forms.test.mjs tests/no-sparkles.test.mjs

# 2. Run TypeScript static typecheck (0 errors)
pnpm --filter @doodlepad/web exec tsc --noEmit

# 3. Compile optimized production build (Turbopack; the "112 routes, ~3.1s" figure predates the gradebook routes and was not re-measured)
pnpm build
```

### Live-database tests (opt-in only)
The default suite (`pnpm test`) never touches live systems: it loads no `.env.local`, creates no Supabase or `pg` client, and sends no network or email traffic. Four files contain tests that talk to the REAL Supabase project (service-role key, real writes). They run only when `RUN_LIVE_E2E=1` is set, and otherwise report as skipped with the reason "live database test: set RUN_LIVE_E2E=1 to run":

- `apps/web/tests/e2e-sage-verification.test.mjs` (all 5 tests; inserts/deletes `school_operators` and `invitations` rows, temporarily edits `enrolment_applications.payment_method`)
- `apps/web/tests/attendance-export.test.mjs` (the "Live Sage Montessori" test; read-only)
- `apps/web/tests/missing-information-e2e.test.mjs` (the "Live Sage Montessori" test; read-only)
- `apps/web/tests/learning-session-scheduling.test.mjs` (two PostgreSQL tests via `SUPABASE_DB_URL`; the insert test runs inside a transaction)

Run them deliberately, never in CI or as part of a routine check: they need a real `.env.local` and can modify real data. `apps/web/tests/no-live-db-by-default.test.mjs` fails if any test file loads `.env.local` or imports `@supabase/supabase-js` / `pg` without the `RUN_LIVE_E2E` gate.

### Complete Verification Pipeline
Before submitting any PR or completing a ticket, run:
```bash
npx tsc --noEmit && node --test tests/*.test.mjs && pnpm build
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
   - The route proxy is located at `apps/web/src/proxy.ts`, **not** `middleware.ts`. Route authorization decisions are governed in `apps/web/src/lib/auth/route-guard.ts`.
5. **Deny-By-Default Tables**:
   - Sensitive tables (`enrolment_forms`, `enrolment_applications`, `pilot_requests`, `families`) have RLS enabled with service-role-only access.
