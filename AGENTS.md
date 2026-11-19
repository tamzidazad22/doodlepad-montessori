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

<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Doodlepad brand rules

Before changing UI, read `BRAND_GUIDELINES.md`. Keep the product on the Doodlepad system: Plus Jakarta Sans, navy primary buttons, emerald active states, slate neutrals, restrained role accents, and user-facing copy.

## Deployment preference

Do not deploy automatically. Commit completed, verified changes on a topic branch and stop; open a PR only when the user asks (they batch a few related commits first). Deploy and run database migrations only when the user explicitly says so.
