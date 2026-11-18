// Converts the client's chat history into AI SDK model messages.
import type { ActionCard } from '@/lib/copilot/tools'
import { sanitizePromptValue, MAX_MESSAGE_LENGTH, MAX_NAME_LENGTH, MAX_TITLE_LENGTH } from '@/lib/copilot/sanitize'

export interface ClientHistoryItem {
  role?: string
  content?: unknown
  text?: unknown
}

export interface AgentMessage {
  role: 'user' | 'assistant'
  content: string
}

export const MAX_HISTORY_TURNS = 6

function itemText(item: ClientHistoryItem): string {
  const raw = typeof item.content === 'string' ? item.content : typeof item.text === 'string' ? item.text : ''
  return raw.trim().slice(0, MAX_MESSAGE_LENGTH)
}

export function describeActionCard(card: Pick<ActionCard, 'title' | 'summary'>): string {
  // Card text comes from the client: single-line, marker-free and capped.
  const title = sanitizePromptValue(card?.title, MAX_NAME_LENGTH) || 'Untitled action'
  const summary = sanitizePromptValue(card?.summary, MAX_TITLE_LENGTH * 2)
  return summary ? `${title} (${summary})` : title
}

/**
 * Last ~6 client turns plus the new user message, as alternating user/assistant
 * model messages starting with a user turn (Gemini requires that). The action
 * card currently on screen is noted at the start of the final user message.
 * Everything here is untrusted text; it never carries identity or role.
 */
export function normalizeHistory(
  history: unknown,
  lastActionCard?: Pick<ActionCard, 'title' | 'summary'> | null,
  message?: string,
): AgentMessage[] {
  const items: ClientHistoryItem[] = Array.isArray(history) ? history.slice(-MAX_HISTORY_TURNS) : []
  const out: AgentMessage[] = []
  for (const item of items) {
    if (!item || typeof item !== 'object') continue
    const content = itemText(item)
    if (!content) continue
    const role: AgentMessage['role'] = item.role === 'user' ? 'user' : 'assistant'
    const prev = out[out.length - 1]
    if (prev && prev.role === role) prev.content += `\n${content}`
    else out.push({ role, content })
  }
  while (out.length && out[0].role !== 'user') out.shift()

  const finalText = (message || '').trim()
  if (finalText) {
    const prev = out[out.length - 1]
    // The client may already include the new message as the last history item.
    if (prev && prev.role === 'user' && prev.content === finalText) out.pop()
    const note = lastActionCard && typeof lastActionCard === 'object' ? `[Action card currently on screen: ${describeActionCard(lastActionCard)}]\n` : ''
    const last = out[out.length - 1]
    if (last && last.role === 'user') last.content += `\n${note}${finalText}`
    else out.push({ role: 'user', content: `${note}${finalText}` })
  }
  return out
}
