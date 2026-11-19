import type { AnyCopilotTool, CopilotRole } from './types'

export type ParsePayloadResult =
  | { ok: true; tool: AnyCopilotTool; input: unknown }
  | { ok: false; error: string }

export interface CopilotRegistry {
  get(name: string): AnyCopilotTool | undefined
  list(): AnyCopilotTool[]
  forRole(role: CopilotRole): AnyCopilotTool[]
  /** Validate a stored payload against a tool's schema (execute route). */
  parsePayload(name: string, payload: unknown): ParsePayloadResult
}

export function createRegistry(tools: AnyCopilotTool[]): CopilotRegistry {
  const byName = new Map<string, AnyCopilotTool>()
  for (const tool of tools) {
    if (byName.has(tool.name)) throw new Error(`Duplicate copilot tool name: ${tool.name}`)
    byName.set(tool.name, tool)
  }
  const all = [...byName.values()]
  return {
    get: (name) => byName.get(name),
    list: () => [...all],
    forRole: (role) => all.filter((t) => t.roles.includes(role)),
    parsePayload(name, payload) {
      const tool = byName.get(name)
      if (!tool) return { ok: false, error: `Unknown tool: ${name}` }
      const parsed = tool.input.safeParse(payload)
      if (!parsed.success) return { ok: false, error: parsed.error.message }
      return { ok: true, tool, input: parsed.data }
    },
  }
}
