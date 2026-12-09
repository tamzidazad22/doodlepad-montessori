import type { CopilotTool, RegistryToolContext } from './types'

/** Identity helper with type inference; validates the definition eagerly. */
export function defineTool<TInput, TPreview, TResult, TCtx extends RegistryToolContext = RegistryToolContext>(
  tool: CopilotTool<TInput, TPreview, TResult, TCtx>,
): CopilotTool<TInput, TPreview, TResult, TCtx> {
  if (!tool.name) throw new Error('Copilot tool needs a name')
  if (!Array.isArray(tool.roles) || tool.roles.length === 0) {
    throw new Error(`Copilot tool "${tool.name}" must declare at least one role`)
  }
  if (tool.kind === 'write' && typeof tool.preview !== 'function') {
    throw new Error(`Copilot write tool "${tool.name}" must define preview`)
  }
  if (tool.kind === 'read' && tool.risk !== 'read') {
    throw new Error(`Copilot read tool "${tool.name}" must have risk "read"`)
  }
  return tool
}
