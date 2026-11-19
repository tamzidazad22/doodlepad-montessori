// Copilot agent loop. Framework deps are injected so this module is testable
// offline and reused by the streaming layer (buildAgentCall, collectAgentResult).
//
// SECURITY: schoolId, role and user come only from `ctx` (built by the route
// from the authenticated session). The model only ever supplies tool input,
// which the tool schemas validate. Write tools are never executed here; we only
// build a preview ActionCard from validated input. Execution happens later in
// the confirm route.
import type { ToolContext } from '@/lib/copilot/context'
import type { ActionCard } from '@/lib/copilot/tools'
import type { CopilotRegistry } from '@/lib/copilot/registry/registry'
import { toAiSdkTools, WRITE_TOOL_NAMES } from '@/lib/copilot/registry/ai-sdk-adapter'
import { buildSystemPrompt } from './system-prompt'
import { normalizeHistory, type AgentMessage } from './messages'

export interface AgentDeps {
  generateText: (options: any) => Promise<any> // eslint-disable-line @typescript-eslint/no-explicit-any
  tool: (definition: any) => any // eslint-disable-line @typescript-eslint/no-explicit-any
  isStepCount: (n: number) => unknown
  hasToolCall: (...names: string[]) => unknown
  cleanConversationalText: (text: string) => string
}

export interface ToolTrace {
  step: number
  toolName: string
  kind: 'read' | 'write' | 'unknown'
  input: unknown
  ok: boolean
  /** Short, human-readable summary of the result. Never contains image data. */
  summary?: string
  error?: string
}

export interface AgentResult {
  reply: string
  actionCard?: ActionCard
  imageUrl?: string
  imageCaption?: string
  steps: ToolTrace[]
  finishReason: string
}

export interface RunAgentArgs {
  ctx: ToolContext
  message: string
  history?: unknown
  lastActionCard?: ActionCard
  registry: CopilotRegistry
  model: unknown
  deps: AgentDeps
  maxSteps?: number
}

export const DEFAULT_REVIEW_REPLY = 'Review the details below before confirming.'
export const ASK_FOR_DETAILS_REPLY =
  'I need a few more details before I can prepare that. Could you tell me exactly what you would like?'
export const READ_CARD_REPLY = 'Here is what I found.'
export const TOOL_FAILURE_REPLY =
  'I ran into a problem looking that up. Please try again, or tell me a bit more about what you need.'
export const NO_ANSWER_REPLY =
  'I could not finish working that out. Could you rephrase it or give me a little more detail?'

const SUMMARY_LIMIT = 300

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null
}

/** Compact result for the trace; omits image payloads (base64 data URLs). */
function summarize(output: unknown): string {
  if (typeof output === 'string') return output.slice(0, SUMMARY_LIMIT)
  if (isRecord(output)) {
    if (typeof output.summary === 'string') return output.summary.slice(0, SUMMARY_LIMIT)
    const { imageUrl: _imageUrl, caption: _caption, ...rest } = output // eslint-disable-line @typescript-eslint/no-unused-vars
    try {
      return JSON.stringify(rest).slice(0, SUMMARY_LIMIT)
    } catch {
      return '[unserializable result]'
    }
  }
  return String(output ?? '').slice(0, SUMMARY_LIMIT)
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  if (isRecord(err) && typeof err.message === 'string') return err.message
  return String(err)
}

export interface AgentCallSetup {
  tools: Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
  stopWhen: unknown[]
  system: string
  messages: AgentMessage[]
  writeNames: string[]
  regCtx: Parameters<typeof toAiSdkTools>[2]
}

/** Tools, stop conditions, system prompt and messages. Shared by runAgent and the streaming path. */
export function buildAgentCall(
  args: Omit<RunAgentArgs, 'model' | 'deps'>,
  deps: Pick<AgentDeps, 'tool' | 'isStepCount' | 'hasToolCall'>,
): AgentCallSetup {
  const { ctx, message, history, lastActionCard, registry, maxSteps = 5 } = args
  const role = ctx.role
  const regCtx = ctx as unknown as Parameters<typeof toAiSdkTools>[2]
  const tools = toAiSdkTools(registry, role, regCtx, { tool: deps.tool })
  const writeNames = WRITE_TOOL_NAMES(registry, role)
  const stopWhen = [deps.isStepCount(maxSteps), ...(writeNames.length ? [deps.hasToolCall(...writeNames)] : [])]
  return {
    tools,
    stopWhen,
    system: buildSystemPrompt({ role, ctx }),
    messages: normalizeHistory(history, lastActionCard, message),
    writeNames,
    regCtx,
  }
}

export interface CollectArgs {
  steps: unknown
  text: unknown
  finishReason: unknown
  registry: CopilotRegistry
  setup: AgentCallSetup
  cleanConversationalText: (text: string) => string
}

/**
 * Turns finished loop steps into the final result: trace, image and read-card
 * lifting, write-proposal preview (never runs a write tool) and fallback reply text.
 */
export async function collectAgentResult(args: CollectArgs): Promise<AgentResult> {
  const { registry, cleanConversationalText: clean } = args
  const { writeNames, regCtx } = args.setup
  const result = { steps: args.steps, text: args.text, finishReason: args.finishReason } as any // eslint-disable-line @typescript-eslint/no-explicit-any
  const steps: any[] = Array.isArray(result.steps) ? result.steps : [] // eslint-disable-line @typescript-eslint/no-explicit-any
  const trace: ToolTrace[] = []
  let imageUrl: string | undefined
  let imageCaption: string | undefined
  let toolFailed = false
  // Card and message lifted from a READ tool's full output (the model never sees the card).
  let readCard: ActionCard | undefined
  let readMessage: string | undefined

  steps.forEach((step, index) => {
    const content: any[] = Array.isArray(step.content) ? step.content : [] // eslint-disable-line @typescript-eslint/no-explicit-any
    for (const call of step.toolCalls || []) {
      const def = registry.get(call.toolName)
      const kind: ToolTrace['kind'] = def ? def.kind : 'unknown'
      const entry: ToolTrace = { step: index + 1, toolName: call.toolName, kind, input: call.input, ok: true }
      const res = (step.toolResults || []).find((r: any) => r.toolCallId === call.toolCallId) // eslint-disable-line @typescript-eslint/no-explicit-any
      const err = content.find((c) => c.type === 'tool-error' && c.toolCallId === call.toolCallId)
      if (call.invalid || err) {
        entry.ok = false
        entry.error = errorMessage(err?.error ?? call.error ?? 'Tool call failed')
        toolFailed = true
      } else if (res) {
        entry.summary = summarize(res.output)
        if (isRecord(res.output)) {
          if (!imageUrl && typeof res.output.imageUrl === 'string') {
            imageUrl = res.output.imageUrl
            if (typeof res.output.caption === 'string') imageCaption = res.output.caption
          }
          if (kind === 'read' && isRecord(res.output.card) && typeof res.output.card.type === 'string') {
            readCard = res.output.card as unknown as ActionCard
            readMessage =
              typeof res.output.message === 'string' && res.output.message.trim()
                ? res.output.message
                : readCard.summary || readCard.title
          }
        }
      }
      trace.push(entry)
    }
  })

  const modelText = clean(typeof result.text === 'string' ? result.text : '')
  const finishReason: string = typeof result.finishReason === 'string' ? result.finishReason : String(result.finishReason?.unified ?? 'unknown')

  // Did the loop end on a write tool call?
  const lastStep = steps[steps.length - 1]
  const writeCall = (lastStep?.toolCalls || []).find((c: any) => writeNames.includes(c.toolName)) // eslint-disable-line @typescript-eslint/no-explicit-any

  let reply = modelText
  let actionCard: ActionCard | undefined

  if (writeCall) {
    const entry = [...trace].reverse().find((t) => t.toolName === writeCall.toolName)
    const parsed = registry.parsePayload(writeCall.toolName, writeCall.input)
    if (!parsed.ok) {
      if (entry) {
        entry.ok = false
        entry.error = parsed.error
      }
      reply = modelText || ASK_FOR_DETAILS_REPLY
    } else {
      try {
        const preview = parsed.tool.preview
          ? await parsed.tool.preview(parsed.input, regCtx as never)
          : undefined
        if (isRecord(preview) && typeof preview.reply === 'string' && !('type' in preview)) {
          reply = clean(preview.reply) || modelText || ASK_FOR_DETAILS_REPLY
        } else if (isRecord(preview) && typeof preview.type === 'string') {
          actionCard = preview as unknown as ActionCard
          reply = modelText || DEFAULT_REVIEW_REPLY
        } else {
          reply = modelText || ASK_FOR_DETAILS_REPLY
        }
        if (entry) entry.summary = actionCard ? `Prepared ${actionCard.title || actionCard.type}` : 'No card prepared'
      } catch (err) {
        if (entry) {
          entry.ok = false
          entry.error = errorMessage(err)
        }
        reply = modelText || TOOL_FAILURE_REPLY
      }
    }
  } else if (!reply) {
    if (imageUrl) reply = `Here is an educational illustration for: ${imageCaption || 'your request'}.`
    else if (readCard) reply = clean(readMessage || '') || READ_CARD_REPLY
    else if (toolFailed) reply = TOOL_FAILURE_REPLY
    else reply = NO_ANSWER_REPLY
  }

  // A write tool's preview card takes precedence; a read tool's card is shown only when no write tool ended the loop.
  if (!writeCall && !actionCard && readCard) actionCard = readCard

  return {
    reply,
    ...(actionCard ? { actionCard } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    ...(imageCaption ? { imageCaption } : {}),
    steps: trace,
    finishReason,
  }
}

export async function runAgent(args: RunAgentArgs): Promise<AgentResult> {
  const { registry, model, deps } = args
  const setup = buildAgentCall(args, deps)
  // Model/provider errors propagate so the route can fall back to the offline path.
  const result = await deps.generateText({
    model,
    system: setup.system,
    messages: setup.messages,
    tools: setup.tools,
    stopWhen: setup.stopWhen,
  })
  return collectAgentResult({
    steps: result.steps,
    text: result.text,
    finishReason: result.finishReason,
    registry,
    setup,
    cleanConversationalText: deps.cleanConversationalText,
  })
}
