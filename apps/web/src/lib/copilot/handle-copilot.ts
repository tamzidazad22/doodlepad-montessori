/**
 * Copilot chat handler: agent first, offline deterministic path as fallback.
 *
 * Every collaborator is injected so tests run offline without importing the
 * AI SDK. The route does auth and context loading, then calls this.
 *
 * SECURITY: `ctx` (school, user, role) is built by the route from the
 * authenticated session. The model supplies only tool input, never identity.
 * Logs never include keys, message text, history or personal data.
 */
import type { ToolContext } from '@/lib/copilot/context'
import type { ActionCard } from '@/lib/copilot/tools'
import type { CopilotRegistry } from '@/lib/copilot/registry/registry'
import type { AgentDeps, AgentResult, RunAgentArgs } from '@/lib/copilot/agent/run-agent'
import type { OfflineCopilotArgs, OfflineCopilotResult } from '@/lib/copilot/offline-fallback'

export interface CopilotRequest {
  ctx: ToolContext
  message: string
  history?: unknown
  lastActionCard?: ActionCard
}

export interface CopilotResponse {
  reply: string
  imageUrl?: string
  imageCaption?: string
  actionCard?: ActionCard
}

export type OfflineReason = 'agent_disabled' | 'no_model' | 'agent_error'

export interface CopilotHandlerDeps {
  /** Returns the language model, or null when none is configured. */
  getModel: () => unknown | null
  runAgent: (args: RunAgentArgs) => Promise<AgentResult>
  agentDeps: AgentDeps
  registry: CopilotRegistry
  runOffline: (args: OfflineCopilotArgs) => Promise<OfflineCopilotResult>
  cleanConversationalText: (text: string) => string
  /** Defaults to process.env. */
  env?: Record<string, string | undefined>
  warn?: (...args: unknown[]) => void
}

export async function handleCopilotMessage(req: CopilotRequest, deps: CopilotHandlerDeps): Promise<CopilotResponse> {
  const warn = deps.warn ?? ((...a: unknown[]) => console.warn(...a))
  const env = deps.env ?? process.env
  const { ctx, message, history, lastActionCard } = req

  const offline = async (reason: OfflineReason, errorName?: string): Promise<CopilotResponse> => {
    // Reason only. Never log keys, message contents, provider payloads or personal data.
    warn(`[copilot] using offline fallback: ${reason}${errorName ? ` (${errorName})` : ''}`)
    const result = await deps.runOffline({ ctx, message, history, lastActionCard })
    return {
      reply: deps.cleanConversationalText(result.reply),
      imageUrl: result.imageUrl,
      imageCaption: result.imageCaption,
      actionCard: result.actionCard,
    }
  }

  if (env.COPILOT_AGENT_DISABLED === '1') return offline('agent_disabled')
  const model = deps.getModel()
  if (!model) return offline('no_model')

  let result: AgentResult
  try {
    result = await deps.runAgent({
      ctx,
      message,
      history,
      lastActionCard,
      registry: deps.registry,
      model,
      deps: deps.agentDeps,
    })
  } catch (err) {
    return offline('agent_error', err instanceof Error ? err.name : typeof err)
  }

  return {
    reply: deps.cleanConversationalText(result.reply),
    imageUrl: result.imageUrl,
    imageCaption: result.imageCaption,
    actionCard: result.actionCard,
  }
}
