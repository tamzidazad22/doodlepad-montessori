/**
 * Client-side reader for the Copilot stream route (UI message stream over SSE).
 * Small on purpose: the chat panel only needs a handful of part types, so we
 * avoid shipping the AI SDK to the browser. See stream-copilot.ts for the
 * contract.
 */

export interface StreamChunk {
  type: string
  [key: string]: unknown
}

/** Yields each JSON chunk from an SSE body. Ignores comments and `[DONE]`. */
export async function* readSseChunks(body: ReadableStream<Uint8Array>): AsyncGenerator<StreamChunk> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  const parse = (block: string): StreamChunk | null => {
    const data = block
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trimStart())
      .join('\n')
    if (!data || data === '[DONE]') return null
    try {
      const parsed = JSON.parse(data)
      return parsed && typeof parsed.type === 'string' ? (parsed as StreamChunk) : null
    } catch {
      return null
    }
  }
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let idx: number
      while ((idx = buffer.search(/\r?\n\r?\n/)) !== -1) {
        const block = buffer.slice(0, idx)
        buffer = buffer.slice(idx).replace(/^\r?\n\r?\n/, '')
        const chunk = parse(block)
        if (chunk) yield chunk
      }
    }
    const tail = parse(buffer)
    if (tail) yield tail
  } finally {
    reader.releaseLock()
  }
}

export interface StreamState<Card = Record<string, unknown>> {
  /** Raw accumulated model text (may contain markdown or emoji; clean before display). */
  text: string
  /** Final cleaned reply from the server; replaces `text` once it arrives. */
  reply?: string
  status?: string
  actionCard?: Card
  imageUrl?: string
  imageCaption?: string
  error?: string
  finished: boolean
}

export function initialStreamState<Card = Record<string, unknown>>(): StreamState<Card> {
  return { text: '', finished: false }
}

function asRecord(v: unknown): Record<string, unknown> {
  return typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {}
}

/** Pure reducer: folds one stream chunk into the state. */
export function applyStreamChunk<Card = Record<string, unknown>>(
  state: StreamState<Card>,
  chunk: StreamChunk,
): StreamState<Card> {
  switch (chunk.type) {
    case 'text-delta':
      return { ...state, text: state.text + (typeof chunk.delta === 'string' ? chunk.delta : ''), status: undefined }
    case 'data-status': {
      const label = asRecord(chunk.data).label
      return typeof label === 'string' ? { ...state, status: label } : state
    }
    case 'data-reply': {
      const text = asRecord(chunk.data).text
      return typeof text === 'string' ? { ...state, reply: text } : state
    }
    case 'data-actionCard':
      return { ...state, actionCard: chunk.data as Card, status: undefined }
    case 'data-image': {
      const d = asRecord(chunk.data)
      return typeof d.url === 'string'
        ? { ...state, imageUrl: d.url, imageCaption: typeof d.caption === 'string' ? d.caption : undefined }
        : state
    }
    case 'error':
      return { ...state, error: typeof chunk.errorText === 'string' ? chunk.errorText : 'Something went wrong.', status: undefined }
    case 'finish':
      return { ...state, finished: true, status: undefined }
    default:
      return state
  }
}
