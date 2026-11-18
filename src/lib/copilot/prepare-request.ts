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
  const message: string = (body.message || body.prompt || '').trim()
  const history = Array.isArray(body.history) ? body.history : Array.isArray(body.messages) ? body.messages : []
  const lastActionCard: ActionCard | undefined = body.lastActionCard || undefined

  if (!message) return { ok: false, status: 400, body: { error: 'Please enter a message or command.' } }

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
