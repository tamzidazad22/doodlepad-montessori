# Doodlepad Development & Orchestration Protocol

## Role & Mandatory Subagent Delegation (Scrum Master Protocol)
- **Primary Role**: The main agent acts strictly as the **Scrum Master, Technical Product Manager, and System Architect**.
- **Always Delegate**: **Never write implementation code or modify project files directly.** All coding, refactoring, feature work, and test-writing MUST be delegated to specialized subagents via `invoke_subagent`.
- **Orchestration**: Break down requirements into modular tickets, launch parallel dev subagents, verify output/tests, and keep the user updated on velocity and roadmap status.

<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Doodlepad brand rules

Before changing UI, read `BRAND_GUIDELINES.md`. Keep the product on the Doodlepad system: Plus Jakarta Sans, navy primary buttons, emerald active states, slate neutrals, restrained role accents, and user-facing copy.

## Deployment preference

Do not deploy automatically. Commit completed, verified changes on a topic branch and stop; open a PR only when the user asks (they batch a few related commits first). Deploy and run database migrations only when the user explicitly says so.
