/**
 * Streaming Copilot handler. Same agent logic as `handleCopilotMessage`
 * (tools, system prompt, history, stop conditions, write-proposal preview) but
 * the reply is sent as a UI message stream (SSE) so text appears as it is
 * generated. Every collaborator is injected so tests run offline.
 *
 * Client/server contract (UI message stream chunks, one `start` and one `finish`):
 *  - `text-start` / `text-delta` / `text-end` (id `text`): raw model text, may
 *    contain markdown or emoji; the client strips it for display.
 *  - `data-status` (transient): `{ label }` calm progress text while tools run.
 *  - `data-reply`: `{ text }` the final, cleaned reply (same cleanup as the JSON route).
 *  - `data-actionCard` (id `actionCard`): the card to confirm. Written once,
 *    BEFORE `finish`. Write tools are never executed here.
 *  - `data-image` (id `image`): `{ url, caption? }`. Image data is never added to
 *    the model context or the trace; tool outputs are not forwarded to the client.
 *  - `error`: `{ errorText }` only when something failed after text was sent.
 *
 * SECURITY: `ctx` (school, user, role) comes from the authenticated session.
 * Logs carry only the reason and the error class name, never keys, messages or
 * message contents.
 */
import type { ActionCard } from '@/lib/copilot/tools'
import type { CopilotRegistry } from '@/lib/copilot/registry/registry'
import type { AgentCallSetup, AgentDeps, AgentResult, CollectArgs, RunAgentArgs } from '@/lib/copilot/agent/run-agent'
import type { OfflineCopilotArgs, OfflineCopilotResult } from '@/lib/copilot/offline-fallback'
import type { CopilotRequest, OfflineReason } from '@/lib/copilot/handle-copilot'

export interface StreamCopilotRequest extends CopilotRequest {
  /** Client abort signal (request.signal). */
  signal?: AbortSignal
}

/** Minimal shape of the AI SDK UI stream writer used here. */
interface Writer {
  write: (chunk: Record<string, unknown>) => void
}

export interface StreamCopilotDeps {
  getModel: () => unknown | null
  streamText: (options: any) => any // eslint-disable-line @typescript-eslint/no-explicit-any
  createUIMessageStream: (options: {
    execute: (o: { writer: Writer }) => Promise<void> | void
    onError?: (error: unknown) => string
  }) => ReadableStream
  createUIMessageStreamResponse: (options: { stream: ReadableStream }) => Response
  buildAgentCall: (
    args: Omit<RunAgentArgs, 'model' | 'deps'>,
    deps: Pick<AgentDeps, 'tool' | 'isStepCount' | 'hasToolCall'>,
  ) => AgentCallSetup
  collectAgentResult: (args: CollectArgs) => Promise<AgentResult>
  agentDeps: AgentDeps
  registry: CopilotRegistry
  runOffline: (args: OfflineCopilotArgs) => Promise<OfflineCopilotResult>
  cleanConversationalText: (text: string) => string
  env?: Record<string, string | undefined>
  warn?: (...args: unknown[]) => void
}

export const STREAM_ERROR_TEXT = 'I ran into a problem finishing that reply. Please try again.'
export const STREAM_FAILED_TEXT = 'The copilot could not respond right now. Please try again.'

const STATUS_LABELS: Record<string, string> = {
  query_state: 'Looking at your school',
  missing_forms: 'Checking family forms',
  generate_image: 'Creating an illustration',
  find_student_or_family: 'Looking up students',
  list_classes: 'Checking your classes',
  list_activities: 'Finding activities',
  list_staff: 'Checking your staff',
  list_curriculum_plans: 'Looking at curriculum plans',
  create_class: 'Preparing the new class',
  add_students_to_class: 'Preparing the class roster change',
  add_child_to_family: 'Preparing to add the child',
  summarize_payroll_hours: 'Adding up staff hours',
  get_child_report: 'Putting the report together',
  summarize_schedule: 'Checking the schedule',
  draft_invoices: 'Preparing invoices',
  quick_enroll: 'Preparing the enrollment',
  schedule_session: 'Preparing the session',
  setup_curriculum: 'Preparing the curriculum',
  draft_form_template: 'Drafting the form',
  setup_school_suite: 'Preparing your school setup',
}

export function statusLabel(toolName: string): string {
  return STATUS_LABELS[toolName] ?? 'Working on it'
}

interface FinalParts {
  reply: string
  actionCard?: ActionCard
  imageUrl?: string
  imageCaption?: string
}

/** Final structured parts in the verified safe order: reply, card, image, then finish. */
function writeFinal(writer: Writer, parts: FinalParts) {
  writer.write({ type: 'data-reply', id: 'reply', data: { text: parts.reply } })
  if (parts.actionCard) writer.write({ type: 'data-actionCard', id: 'actionCard', data: parts.actionCard })
  if (parts.imageUrl) {
    writer.write({
      type: 'data-image',
      id: 'image',
      data: { url: parts.imageUrl, ...(parts.imageCaption ? { caption: parts.imageCaption } : {}) },
    })
  }
  writer.write({ type: 'finish' })
}

export async function streamCopilotMessage(req: StreamCopilotRequest, deps: StreamCopilotDeps): Promise<Response> {
  const stream = deps.createUIMessageStream({
    execute: ({ writer }) => runStream(req, deps, writer),
    // Never expose provider error text to the client.
    onError: () => STREAM_FAILED_TEXT,
  })
  return deps.createUIMessageStreamResponse({ stream })
}

async function runStream(req: StreamCopilotRequest, deps: StreamCopilotDeps, writer: Writer): Promise<void> {
  const warn = deps.warn ?? ((...a: unknown[]) => console.warn(...a))
  const env = deps.env ?? process.env
  const { ctx, message, history, lastActionCard, signal } = req
  const clean = deps.cleanConversationalText

  writer.write({ type: 'start' })

  const offline = async (reason: OfflineReason, errorName?: string) => {
    // Reason only. Never log keys, message contents or personal data.
    warn(`[copilot] using offline fallback: ${reason}${errorName ? ` (${errorName})` : ''}`)
    try {
      const r = await deps.runOffline({ ctx, message, history, lastActionCard })
      writeFinal(writer, {
        reply: clean(r.reply),
        actionCard: r.actionCard,
        imageUrl: r.imageUrl,
        imageCaption: r.imageCaption,
      })
    } catch (err) {
      warn(`[copilot] offline fallback failed (${err instanceof Error ? err.name : typeof err})`)
      writer.write({ type: 'error', errorText: STREAM_FAILED_TEXT })
      writer.write({ type: 'finish' })
    }
  }

  if (env.COPILOT_AGENT_DISABLED === '1') return offline('agent_disabled')
  const model = deps.getModel()
  if (!model) return offline('no_model')

  let textOpen = false
  let textSent = false
  let needsSeparator = false
  let lastStatus = ''

  try {
    const setup = deps.buildAgentCall(
      { ctx, message, history, lastActionCard, registry: deps.registry },
      deps.agentDeps,
    )
    const result = deps.streamText({
      model,
      system: setup.system,
      messages: setup.messages,
      tools: setup.tools,
      stopWhen: setup.stopWhen,
      abortSignal: signal,
      // Errors arrive as `error` parts and are handled below; stop the SDK logging them.
      onError: () => {},
    })

    for await (const part of result.stream) {
      if (signal?.aborted) return
      if (part.type === 'error') throw part.error
      if (part.type === 'abort') return
      if (part.type === 'text-start') {
        needsSeparator = textSent
      } else if (part.type === 'text-delta') {
        const delta = typeof part.text === 'string' ? part.text : ''
        if (!delta) continue
        if (!textOpen) {
          writer.write({ type: 'text-start', id: 'text' })
          textOpen = true
        }
        if (needsSeparator) {
          writer.write({ type: 'text-delta', id: 'text', delta: '\n\n' })
          needsSeparator = false
        }
        writer.write({ type: 'text-delta', id: 'text', delta })
        textSent = true
        lastStatus = ''
      } else if (part.type === 'tool-input-start' || part.type === 'tool-call') {
        const label = statusLabel(part.toolName)
        if (label !== lastStatus) {
          lastStatus = label
          writer.write({ type: 'data-status', data: { label }, transient: true })
        }
      }
    }
    if (signal?.aborted) return

    if (textOpen) {
      writer.write({ type: 'text-end', id: 'text' })
      textOpen = false
    }
    const [steps, text, finishReason] = await Promise.all([result.steps, result.text, result.finishReason])
    if (signal?.aborted) return
    const final = await deps.collectAgentResult({
      steps,
      text,
      finishReason,
      registry: deps.registry,
      setup,
      cleanConversationalText: clean,
    })
    writeFinal(writer, {
      reply: final.reply,
      actionCard: final.actionCard,
      imageUrl: final.imageUrl,
      imageCaption: final.imageCaption,
    })
  } catch (err) {
    if (signal?.aborted) return
    const name = err instanceof Error ? err.name : typeof err
    if (!textSent) return offline('agent_error', name)
    warn(`[copilot] stream error after text: ${name}`)
    if (textOpen) writer.write({ type: 'text-end', id: 'text' })
    writer.write({ type: 'error', errorText: STREAM_ERROR_TEXT })
    writer.write({ type: 'finish' })
  }
}
