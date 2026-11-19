// Pure(ish) helpers for scripts/demo-e2e.mjs. Everything network-facing takes its collaborators
// (fetch, createServerClient) as arguments so the unit tests can run fully offline.
import { addDays, todayIn, zonedIso } from './demo-seed/plan.mjs'

// ---------------------------------------------------------------------------
// SSE parsing (same rules as src/lib/copilot/stream-client.ts)
// ---------------------------------------------------------------------------

function parseBlock(block) {
  const data = block
    .split(/\r?\n/)
    .filter((l) => l.startsWith('data:'))
    .map((l) => l.slice(5).trimStart())
    .join('\n')
  if (!data || data === '[DONE]') return null
  try {
    const parsed = JSON.parse(data)
    return parsed && typeof parsed.type === 'string' ? parsed : null
  } catch {
    return null
  }
}

/** Push parser: feed(text) returns the complete chunks found so far; end() flushes a trailing block. */
export function createSseParser() {
  let buffer = ''
  return {
    feed(text) {
      buffer += text
      const out = []
      let idx
      while ((idx = buffer.search(/\r?\n\r?\n/)) !== -1) {
        const block = buffer.slice(0, idx)
        buffer = buffer.slice(idx).replace(/^\r?\n\r?\n/, '')
        const chunk = parseBlock(block)
        if (chunk) out.push(chunk)
      }
      return out
    },
    end() {
      const tail = parseBlock(buffer)
      buffer = ''
      return tail ? [tail] : []
    },
  }
}

/** Parses a whole SSE string (or several pieces) into chunks. */
export function parseSseText(...pieces) {
  const p = createSseParser()
  const out = []
  for (const piece of pieces) out.push(...p.feed(piece))
  out.push(...p.end())
  return out
}

/** Folds chunks into the result askCopilot returns. */
export function foldChunks(chunks) {
  const r = { text: '', reply: undefined, actionCard: undefined, image: undefined, statuses: [], error: undefined, finished: false, finishCount: 0, deltas: 0, order: [] }
  for (const c of chunks) {
    r.order.push(c.type)
    if (c.type === 'text-delta' && typeof c.delta === 'string') { r.text += c.delta; r.deltas += 1 }
    else if (c.type === 'data-status' && typeof c.data?.label === 'string') r.statuses.push(c.data.label)
    else if (c.type === 'data-reply' && typeof c.data?.text === 'string') r.reply = c.data.text
    else if (c.type === 'data-actionCard') r.actionCard = c.data
    else if (c.type === 'data-image' && typeof c.data?.url === 'string') r.image = c.data
    else if (c.type === 'error') r.error = typeof c.errorText === 'string' ? c.errorText : 'error'
    else if (c.type === 'finish') { r.finished = true; r.finishCount += 1 }
  }
  return r
}

// ---------------------------------------------------------------------------
// Cookies and sign-in
// ---------------------------------------------------------------------------

/** In-memory cookie jar shaped for @supabase/ssr's `cookies: { getAll, setAll }`. */
export function createCookieJar() {
  const map = new Map()
  return {
    getAll: () => [...map].map(([name, value]) => ({ name, value })),
    setAll(list) {
      for (const { name, value, options } of list) {
        if (!value || (options && options.maxAge === 0)) map.delete(name)
        else map.set(name, value)
      }
    },
    header: () => [...map].map(([n, v]) => `${n}=${v}`).join('; '),
    size: () => map.size,
  }
}

/**
 * Signs in with the same library the app uses, capturing the cookies it would set (names, base64url
 * encoding and chunking come from @supabase/ssr itself). Returns a session.
 */
export async function signInSession({ createServerClient, url, anonKey, email, password, base, label }) {
  const jar = createCookieJar()
  const supabase = createServerClient(url, anonKey, { cookies: { getAll: jar.getAll, setAll: jar.setAll } })
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error || !data?.user) throw new Error(`Sign-in failed for ${label ?? 'account'}: ${error?.message ?? 'no user returned'}`)
  if (jar.size() === 0) throw new Error(`Sign-in for ${label ?? 'account'} set no session cookie.`)
  return { base, label, userId: data.user.id, email, cookie: jar.header() }
}

export const anonymousSession = (base) => ({ base, label: 'anonymous', cookie: '' })

// ---------------------------------------------------------------------------
// Redaction
// ---------------------------------------------------------------------------

/** Removes known secrets, JWTs and auth cookie values from text that is about to be printed. */
export function redact(text, secrets = []) {
  let out = String(text ?? '')
  for (const s of secrets) if (typeof s === 'string' && s.length >= 6) out = out.split(s).join('[redacted]')
  out = out.replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}/g, '[jwt]')
  out = out.replace(/(sb-[A-Za-z0-9-]+-auth-token(?:\.\d+)?=)[^;\s]+/g, '$1[redacted]')
  return out
}

// ---------------------------------------------------------------------------
// Copilot calls
// ---------------------------------------------------------------------------

const headersFor = (session) => ({ 'Content-Type': 'application/json', ...(session.cookie ? { Cookie: session.cookie } : {}) })
const failure = (status, error, started) => ({ status, text: '', statuses: [], error, finished: false, ms: Date.now() - started, deltas: 0, finishCount: 0, order: [] })

/** POSTs to the stream route and folds the SSE into one result. Never throws on HTTP errors. */
export async function askCopilot(session, message, { history = [], lastActionCard, fetchImpl = fetch, body, timeoutMs = 90_000 } = {}) {
  const started = Date.now()
  const payload = body ?? { message, history, messages: history, lastActionCard }
  let res
  try {
    res = await fetchImpl(`${session.base}/api/ai/copilot/stream`, {
      method: 'POST', headers: headersFor(session), body: JSON.stringify(payload), signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (e) {
    return failure(0, `network: ${e instanceof Error ? e.message : String(e)}`, started)
  }
  if (!res.ok || !res.body) {
    const json = await res.json().catch(() => ({}))
    return failure(res.status, json?.error ?? `HTTP ${res.status}`, started)
  }
  const parser = createSseParser()
  const decoder = new TextDecoder()
  const chunks = []
  try {
    for await (const part of res.body) chunks.push(...parser.feed(decoder.decode(part, { stream: true })))
    chunks.push(...parser.end())
  } catch (e) {
    chunks.push({ type: 'error', errorText: `stream: ${e instanceof Error ? e.message : String(e)}` })
  }
  return { status: res.status, ...foldChunks(chunks), parts: chunks, ms: Date.now() - started }
}

/** The text the user would see: the server's cleaned reply, else the streamed text. */
export const replyOf = (r) => (r.reply ?? r.text ?? '').trim()

/** Confirms a card the way the panel does. */
export async function confirmCard(session, card, { fetchImpl = fetch } = {}) {
  const res = await fetchImpl(`${session.base}/api/ai/copilot/execute`, {
    method: 'POST', headers: headersFor(session),
    body: JSON.stringify({ actionId: card.type || card.id, payload: card.payload ?? {} }),
    signal: AbortSignal.timeout(60_000),
  })
  const json = await res.json().catch(() => ({}))
  return { status: res.status, ok: res.ok && json?.ok === true, message: json?.message, error: json?.error, body: json }
}

/** The plain JSON route. */
export async function askJsonRoute(session, message, { fetchImpl = fetch } = {}) {
  const res = await fetchImpl(`${session.base}/api/ai/copilot`, {
    method: 'POST', headers: headersFor(session), body: JSON.stringify({ message, history: [] }), signal: AbortSignal.timeout(90_000),
  })
  return { status: res.status, body: await res.json().catch(() => ({})) }
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

/** Local date (YYYY-MM-DD) of the next given weekday strictly after today in `tz`. dow: 0 = Sunday. */
export function nextWeekdayDate(now, tz, dow) {
  const today = todayIn(tz, now)
  const cur = new Date(`${today}T00:00:00Z`).getUTCDay()
  const delta = ((dow - cur + 7) % 7) || 7
  return addDays(today, delta)
}

/** Expected UTC ISO for a local wall-clock date and time (e.g. next Tuesday 10:00) in `tz`. */
export function expectedUtc(date, time, tz) {
  return zonedIso(`${date}T${time}`, tz)
}

// ---------------------------------------------------------------------------
// Reply checks and args
// ---------------------------------------------------------------------------

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/
export const containsUuid = (s) => UUID.test(String(s ?? ''))
export const containsEmail = (s) => EMAIL.test(String(s ?? ''))
export const containsPrivateMarker = (s) => /PRIVATE-DEMO-NOTE/i.test(String(s ?? ''))

/** Everything a card shows a person, as one string (for name/UUID checks). */
export const cardText = (card) =>
  card ? [card.title, card.summary, ...(card.breakdown ?? []).map((b) => `${b.label}: ${b.value ?? ''}`)].filter(Boolean).join('\n') : ''

export function parseArgs(argv) {
  const out = { base: 'http://localhost:3000', only: '', keep: false, verbose: false, help: false }
  for (const arg of argv) {
    const [name, ...rest] = arg.replace(/^--/, '').split('=')
    const value = rest.join('=')
    if (name === 'base' && value) out.base = value.replace(/\/+$/, '')
    else if (name === 'only' && value) out.only = value.toLowerCase()
    else if (name === 'keep') out.keep = true
    else if (name === 'verbose') out.verbose = true
    else if (name === 'help' || name === 'h') out.help = true
    else return { error: `Unknown option: ${arg}` }
  }
  return out
}
