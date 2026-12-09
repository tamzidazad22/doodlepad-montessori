/**
 * Input hygiene for the Copilot routes and the model prompt. No imports, so it
 * loads anywhere (route handlers, tests, the system prompt builder).
 *
 * Everything the client sends and every DB-supplied string that reaches the
 * model is untrusted text. These helpers coerce types safely and keep such
 * text on a single line so it cannot forge prompt structure.
 */

export const MAX_MESSAGE_LENGTH = 4000
export const MAX_NAME_LENGTH = 80
export const MAX_TITLE_LENGTH = 120

// Section markers and block delimiters used by the system prompt. Stripped from
// untrusted values so they only ever appear where the prompt builder put them.
const SECTION_MARKER = /(School Context|Behavior Guidelines|User Role|BEGIN SCHOOL DATA|END SCHOOL DATA)\s*:?/gi

// C0/C1 control characters plus zero-width, bidi-override and BOM characters.
// Built from a string so the source holds only ASCII escapes.
const INVISIBLE_OR_CONTROL = new RegExp(
  '[\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]',
  'g',
)

/**
 * Collapses all whitespace (including newlines) to single spaces, strips
 * control characters and prompt section markers, and caps the length.
 * Non-strings become ''. Apostrophes, accents and ampersands are untouched.
 */
export function sanitizePromptValue(value: unknown, maxLen: number = MAX_NAME_LENGTH): string {
  if (typeof value !== 'string') return ''
  const cleaned = value
    .replace(INVISIBLE_OR_CONTROL, ' ')
    .replace(SECTION_MARKER, ' ')
    .replace(/={3,}/g, '=')
    .replace(/\s+/g, ' ')
    .trim()
  const chars = Array.from(cleaned)
  return chars.length > maxLen ? chars.slice(0, maxLen).join('').trim() : cleaned
}

/** Ids stay intact when they look like UUIDs or short slugs; anything else is dropped. */
export function sanitizePromptId(value: unknown): string {
  return typeof value === 'string' && /^[0-9A-Za-z_-]{1,64}$/.test(value) ? value : ''
}

export interface ParsedCopilotBody {
  message: string
  history: unknown[]
  lastActionCard?: {
    type?: string
    id?: string
    title?: string
    summary?: string
    confirmLabel?: string
  }
}

export type ParseCopilotBodyResult =
  | ({ ok: true } & ParsedCopilotBody)
  | { ok: false; status: 400; error: string }

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

function cardField(card: Record<string, unknown>, key: string, max: number): string | undefined {
  const v = card[key]
  if (typeof v !== 'string') return undefined
  const s = sanitizePromptValue(v, max)
  return s || undefined
}

/** Safely reads message/prompt, history and lastActionCard from an untrusted JSON body. */
export function parseCopilotBody(body: unknown): ParseCopilotBodyResult {
  const b: Record<string, unknown> = isRecord(body) ? body : {}
  const candidates = [b.message, b.prompt]
  const picked = candidates.find((c): c is string => typeof c === 'string' && c.trim().length > 0)
  const message = picked ? picked.trim() : ''
  if (!message) return { ok: false, status: 400, error: 'Please enter a message or command.' }
  if (message.length > MAX_MESSAGE_LENGTH) return { ok: false, status: 400, error: 'Please shorten your message.' }

  const history = Array.isArray(b.history) ? b.history : Array.isArray(b.messages) ? b.messages : []

  let lastActionCard: ParsedCopilotBody['lastActionCard']
  if (isRecord(b.lastActionCard)) {
    const c = b.lastActionCard
    lastActionCard = {
      type: cardField(c, 'type', MAX_NAME_LENGTH),
      id: cardField(c, 'id', MAX_NAME_LENGTH),
      title: cardField(c, 'title', MAX_TITLE_LENGTH),
      summary: cardField(c, 'summary', MAX_TITLE_LENGTH * 2),
      confirmLabel: cardField(c, 'confirmLabel', MAX_NAME_LENGTH),
    }
  }
  return { ok: true, message, history, lastActionCard }
}
