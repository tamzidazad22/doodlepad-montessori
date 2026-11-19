/**
 * Shared request preparation for the Copilot chat routes: auth, role gate,
 * body parsing and context loading. Collaborators are injected so tests run
 * offline. Mirrors the JSON route (/api/ai/copilot) status codes and bodies.
 *
 * SECURITY: identity, role and school come only from the session. The body
 * supplies message text, history and the on-screen card, never identity.
 */
import type { ToolContext } from '@/lib/copilot/context'
import type { ActionCard } from '@/lib/copilot/tools'
import { parseCopilotBody } from '@/lib/copilot/sanitize'

export type CopilotRoleName = 'operator' | 'teacher_guide'

export interface PrepareDeps {
  getUser: () => Promise<unknown | null>
  getUserRole: (user: never) => string | null | undefined
  loadContext: (
    user: never,
    role: CopilotRoleName,
  ) => Promise<{ ok: true; ctx: ToolContext } | { ok: false; reason?: string }>
}

export type PreparedRequest =
  | { ok: true; ctx: ToolContext; message: string; history: unknown[]; lastActionCard?: ActionCard }
  | { ok: false; status: number; body: Record<string, unknown> }

export async function prepareCopilotRequest(req: Request, deps: PrepareDeps): Promise<PreparedRequest> {
  const user = await deps.getUser()
  if (!user) return { ok: false, status: 401, body: { error: 'Unauthorized' } }

  const role = deps.getUserRole(user as never)
  if (role !== 'operator' && role !== 'teacher_guide') {
    return { ok: false, status: 403, body: { error: 'Forbidden' } }
  }

  const body = await req.json().catch(() => ({}))
  const parsed = parseCopilotBody(body)
  if (!parsed.ok) return { ok: false, status: parsed.status, body: { error: parsed.error } }
  const { message, history } = parsed
  const lastActionCard = parsed.lastActionCard as ActionCard | undefined

  const loaded = await deps.loadContext(user as never, role)
  if (!loaded.ok) {
    return {
      ok: false,
      status: 200,
      body: { reply: 'No active school was found. Please set up your school in Settings first.' },
    }
  }
  return { ok: true, ctx: loaded.ctx, message, history, lastActionCard }
}
