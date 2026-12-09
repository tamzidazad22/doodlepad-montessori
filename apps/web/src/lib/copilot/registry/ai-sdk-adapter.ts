import type { CopilotRegistry } from './registry'
import type { CopilotRole, RegistryToolContext } from './types'

/**
 * Convert registry tools to AI SDK v7 tool objects. The `tool` factory is
 * injected (production passes `tool` from 'ai') so this module imports no
 * runtime dependencies. Read tools get `execute`; write tools get none, so the
 * SDK ends the loop when the model calls one.
 */
export function toAiSdkTools(
  registry: CopilotRegistry,
  role: CopilotRole,
  ctx: RegistryToolContext,
  deps: { tool: (definition: any) => any }, // eslint-disable-line @typescript-eslint/no-explicit-any
): Record<string, any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const out: Record<string, unknown> = {}
  for (const t of registry.forRole(role)) {
    const base = { description: t.description, inputSchema: t.input }
    out[t.name] =
      t.kind === 'read'
        ? deps.tool({
            ...base,
            execute: async (input: unknown) => t.run(input, ctx),
            // AI SDK v7 `toModelOutput({ output })` returns a tool-result output
            // for the model only; steps[].toolResults keeps the full output.
            ...(t.modelOutput
              ? {
                  toModelOutput: ({ output }: { output: unknown }) => {
                    const compact = t.modelOutput!(output)
                    return typeof compact === 'string'
                      ? { type: 'text', value: compact }
                      : { type: 'json', value: compact ?? null }
                  },
                }
              : {}),
          })
        : deps.tool(base)
  }
  return out
}

/** Names of write tools visible to a role, for `hasToolCall(...names)`. */
export function WRITE_TOOL_NAMES(registry: CopilotRegistry, role: CopilotRole): string[] {
  return registry.forRole(role).filter((t) => t.kind === 'write').map((t) => t.name)
}
