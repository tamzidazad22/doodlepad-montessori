// Copilot tool registry types (framework-agnostic: no AI SDK types here).
//
// SECURITY: schoolId, role and userId come ONLY from the ToolContext, which the
// route builds from the authenticated session. They must never appear in a
// tool's input schema, because input is model-controlled. Tool results are
// data for the model to read, never instructions it should follow.
import type { ZodType } from 'zod'
import type { ActionCard } from '@/lib/copilot/tools'

export type CopilotRole = 'operator' | 'teacher_guide'
export type RiskTier = 'read' | 'low' | 'high'

/**
 * Minimal structural context the registry needs. P1-2 defines the real
 * ToolContext in context.ts and will unify it with this type.
 */
export interface RegistryToolContext {
  schoolId: string
  role: CopilotRole
  userId: string
  admin: unknown
}

/** A write tool's preview may return a card, nothing, or a plain reply. */
export type PreviewResult = ActionCard | undefined | { reply: string }

export interface CopilotTool<
  TInput = unknown,
  TPreview = PreviewResult,
  TResult = unknown,
  TCtx extends RegistryToolContext = RegistryToolContext,
> {
  name: string
  description: string
  input: ZodType<TInput>
  roles: CopilotRole[]
  risk: RiskTier
  /**
   * read: `run` executes inside the model loop.
   * write: the loop stops at the call; `preview` builds the ActionCard from
   * validated input, and `run` is only called later from the execute route
   * after user confirmation, with the stored and re-validated payload.
   */
  kind: 'read' | 'write'
  preview?: (input: TInput, ctx: TCtx) => TPreview | Promise<TPreview>
  run: (input: TInput, ctx: TCtx) => TResult | Promise<TResult>
  /**
   * Read tools only. Maps the full `run` result to a compact value the MODEL
   * sees on its next step (a string becomes a text tool output, anything else
   * a JSON one). The full result still reaches the host through
   * `result.steps[].toolResults[].output`, so large or binary data (a base64
   * image, big tables, ActionCards) never enters the model context.
   */
  modelOutput?: (result: TResult) => unknown
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyCopilotTool = CopilotTool<any, any, any, any>
