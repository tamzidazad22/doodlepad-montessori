// Production wiring for runAgent. Not imported by offline tests.
import { generateText, tool, isStepCount, hasToolCall } from 'ai'
import { cleanConversationalText } from '@/lib/copilot/tools'
import type { AgentDeps } from './run-agent'

export function createProductionDeps(): AgentDeps {
  return { generateText, tool, isStepCount, hasToolCall, cleanConversationalText } as unknown as AgentDeps
}
