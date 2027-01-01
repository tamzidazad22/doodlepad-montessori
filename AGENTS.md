# Doodlepad Development & Orchestration Protocol

## Role & Mandatory Subagent Delegation (Scrum Master Protocol)
- **Primary Role**: The main agent acts strictly as the **Scrum Master, Technical Product Manager, and System Architect**.
- **Worker Priority**: Prioritize deploying **Codex (Sol 5.6)** and **Claude (Opus 4.8)** first for implementation, coding, and tests as they are much faster. Only when their usage limits or rate limits are reached, fall back to deploying internal Antigravity agents.
- **Always Delegate**: **Never write implementation code or modify project files directly.** All coding, refactoring, feature work, and test-writing MUST be delegated to worker agents (Codex / Claude first, Antigravity subagents upon quota limits).
- **Orchestration**: Break down requirements into modular tickets, launch parallel dev worker agents, verify output/tests, and keep the user updated on velocity and roadmap status.

## Strict Interactive Guardrails & Anti-Hang Protocol
- **Zero Async Wait / Message Board Loops in Interactive Mode**: Never use `swarm_wait`, unbounded background polling, or message-board wait loops during user interaction. All worker agent invocations (`claude -p`, `codex exec`) and tool calls must execute with strict bounded timeouts and return promptly.
- **Strict Execution Timeouts**: Set `WaitMsBeforeAsync` to <= 5000ms. Never allow a tool call or process to hang the conversation turn.
- **Immediate Emergency Ack & Fallback**: When the user reports an urgent production issue, login blockage, or live demo emergency:
  1. The IMMEDIATE FIRST action must be a direct acknowledgment and manual unblock (e.g., direct 1-click magic link or instant credential reset) delivered to the user.
  2. Never execute prolonged, silent diagnostics while the user is actively blocked.
- **Pre-Demo Credential & Fallback Verification**: Always guarantee that tested, static credentials and one-click bypass links are in the user's hands prior to any demonstration.

## Multi-Tenant Client Isolation & Human Approval Protocol (Blast Radius Check)

> **Product Scope Notice**: This codebase (`doodlepad-montessori`) powers **`montessori.doodlepad.ai`** exclusively for **Montessori schools serving ages 0-6** (e.g., Sage Montessori). It is a B2B product for running a Montessori school, not a curriculum tool.
> - Uses Montessori-aligned terminology: **"Environment"** / **"Age Range"** / **"Plane of Development"** with three environments: **Nido** (Infant), **Toddler**, and **Primary (3-6)**. Never use "Grade" or Elementary (6-12) concepts, or outdoor/campus-style "Program" concepts (program hubs, cohorts, drop-ins); tuition/schedule programs such as Half Day, Full Day, and Extended Day (plus before/after care) are valid Montessori concepts and fine to use.
> - This repo was cloned from the microschool/campus products. **Microschool and campus features are being removed from this codebase entirely**; do not extend them, and treat any remaining microschool/campus code as legacy pending removal.
> - Sister products live in separate repos (context only): **`school.doodlepad.ai`** (`doodlepad-microschool`), **`campus.doodlepad.ai`** (`doodlepad-campus`), **`care.doodlepad.ai`** (`doodlepad-childcare`).

A change requested by or optimized for one specific Montessori school within this codebase must NEVER degrade, disrupt, or unintentionally alter the workflow, navigation, schema, or permissions of other Montessori schools or shared modules.

### When Blast Radius Assessment is Mandatory
Any time a ticket, change, or PR:
1. Originates from a specific client or school request (e.g. Sage Montessori, another Montessori tenant, or a customer-specific feature ticket).
2. Touches shared platform modules or surfaces (e.g. `layout.tsx`, navigation routes, `apps/web/src/lib/modules.ts`, database schemas/migrations, core APIs, or auth/role checks).
3. Modifies features consumed by more than one environment (Nido, Toddler, Primary) or by multiple Montessori tenant schools.

> Note: the school archetype list in `apps/web/src/lib/modules.ts` (`microschool`, `hybrid_microschool`, `childcare`, `elementary`) is legacy and is being consolidated to Montessori. Do not design new work around those archetypes.

The agent **MUST** perform a Multi-Tenant Blast Radius Assessment before implementation or merging.

### Required Output: Tenant Impact & Blast Radius Briefing
Before landing or proposing changes affecting shared modules, the agent MUST produce and present a structured briefing containing:

1. **Client Origin & Target Scope**:
   - Originating school/client (e.g. Sage Montessori, another Montessori tenant, general platform ticket).
   - Scope classification: **Tenant-Isolated** (scoped via `school_id`, `module_visibility`, or archetype toggle) vs. **Universal Platform-Wide** (affects all tenants).

2. **Touched Modules & Submodules**:
   - Exact mapping against the `apps/web/src/lib/modules.ts` capability taxonomy (Domain, Module, Submodule, and legacy ModuleKey).
   - Direct file inventory indicating whether files are shared surfaces (e.g. global layouts, navigation config, base database tables) or isolated screens.

3. **Cross-Client Impact & Risk Assessment**:
   - Explicit breakdown of impact across Montessori environments:
     - **Nido / Infant** (e.g. feeding, diaper, and sleep logs; caregiver handoffs; infant ratios)
     - **Toddler** (e.g. toileting and care routines, transitions, toddler ratios)
     - **Primary (3-6)** (e.g. work cycle, lesson/observation records, mixed-age classrooms)
   - Explicit breakdown of impact across Montessori tenant schools (e.g. Sage vs. other tenants with different environments enabled, settings, or billing setups).
   - Risk rating: **LOW** (tenant-scoped flag), **MEDIUM** (additive module feature with fallback), or **HIGH** (shared component/schema/route alteration).

4. **Backward Compatibility & Isolation Strategy**:
   - Tenant isolation mechanism: `module_visibility` flag, feature gating, or `school_id` boundary.
   - Fallback behavior when a tenant has the feature disabled or unconfigured.
   - Database/schema safety (additive nullable columns, non-breaking migrations, RLS tenant isolation).

### Mandatory Human Approval Gate
- **PAUSE AND REQUEST APPROVAL**: The agent MUST explicitly pause and present the `Tenant Impact & Blast Radius Briefing` to the human operator/user and obtain explicit sign-off before landing, merging, or deploying changes that alter:
  - Shared cross-tenant interfaces (navigation menus, layouts, global headers/footers).
  - Default workflow behaviors or archetype defaults in `apps/web/src/lib/modules.ts`.
  - Database schema tables shared across schools.
  - Core authentication, permission, or role authorization logic.
- **Verification Tool**: Agents should run `node scripts/check-tenant-blast-radius.mjs` to systematically identify modified files, detect touched shared surfaces, and generate the blast radius report.

<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Doodlepad brand rules

Before changing UI, read `BRAND_GUIDELINES.md`. Keep the product on the Doodlepad system: Plus Jakarta Sans, navy primary buttons, emerald active states, slate neutrals, restrained role accents, and user-facing copy.

## Deployment preference

Do not deploy automatically. Commit completed, verified changes on a topic branch and stop; open a PR only when the user asks (they batch a few related commits first). Deploy and run database migrations only when the user explicitly says so.

## Versioning

(CLAUDE.md just imports this file.)
- `package.json` `version` is the source of truth. Every PR that will merge to `main` must bump it to a version strictly greater than `main`'s, e.g. `pnpm version <patch|minor|major> --no-git-tag-version` in the repo root.
- patch = fixes/small changes, minor = new features, major = breaking changes.
- On merge, the version in the PR's latest commit becomes the release tag (`v<version>`) and GitHub release automatically. Never create or push tags manually.
- The `version-check` CI job fails PRs without a valid bump. Add the `no-release` label only for docs/chore PRs that should not release.

**MANDATORY VERSION SYNC — applies to every single change, bug fix, feature, or PR:**
Before committing, bump the version consistently across all three locations:
1. Root `package.json` → `"version": "<new>"` (source of truth)
2. `apps/web/package.json` → `"version": "<new>"` (must match root)
3. `apps/web/src/lib/version.ts` → `export const APP_VERSION = "<new>"` (displayed in UI)

Use patch for bug fixes, minor for new features, major for breaking changes. The `apps/web/tests/version.test.mjs` test will fail CI if any of the three are out of sync.

## Platform Environment & School Provisioning Rules

1. **Production Domain & URLs**:
   - The official production domain is strictly `montessori.doodlepad.ai`.
   - Never reference raw Vercel preview URLs (e.g. `*.vercel.app`) or raw deployment hashes in user communications, testing guides, or documentation.

2. **School Provisioning (No Public Self-Serve Signups)**:
   - Self-serve school registration (`/signup`) is deprecated and removed.
   - All schools and organizations are created, provisioned, and configured exclusively by platform administrators through the Platform Admin panel (`montessori.doodlepad.ai/admin/schools`).

3. **Design Partner (Sage Montessori School)**:
   - Sage Montessori School (Hyannis, MA; lead guide Ed Stanford) is the main design partner. Validate Montessori workflows against Sage's needs, while keeping changes tenant-safe for other Montessori schools.

