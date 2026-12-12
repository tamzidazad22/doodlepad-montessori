// Removes personal data from telemetry before it leaves the app. Pure functions, no SDK imports,
// so the same rules run in the browser, on the server, at the edge and in unit tests.
// Telemetry may carry IDs only: never emails, names, cookies, auth headers or query strings.

export const REDACTED = '[redacted]'

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/gi

// Keys whose values are dropped wherever they appear (headers, extras, breadcrumb data, ...).
const SENSITIVE_KEY =
  /e-?mail|cookie|authori[sz]ation|password|passwd|secret|token|api[-_]?key|session|phone|first[-_]?name|last[-_]?name|full[-_]?name|display[-_]?name|student[-_]?name|parent[-_]?name|guardian[-_]?name|ip[-_]?address/i

// Attributes and fields that hold URLs: their query string and fragment are removed.
const URL_KEY = /^(url|href|from|to|http\.url|url\.full|http\.target|target)$/i

const MAX_DEPTH = 10

/** Replaces every email address in a string. */
export function scrubString(value: string): string {
  return value.replace(EMAIL, REDACTED)
}

/** Drops the query string and fragment of a URL or path, then removes any email left in it. */
export function stripQuery(url: string): string {
  const cut = url.search(/[?#]/)
  return scrubString(cut === -1 ? url : url.slice(0, cut))
}

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY.test(key)
}

/** Deep copy with emails replaced, sensitive keys dropped and URLs stripped of their query. */
export function scrubValue(value: unknown, depth = 0, seen: WeakSet<object> = new WeakSet()): unknown {
  if (typeof value === 'string') return scrubString(value)
  if (value === null || typeof value !== 'object') return value
  if (depth >= MAX_DEPTH || seen.has(value)) return REDACTED
  seen.add(value)
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, depth + 1, seen))
  const out: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value)) {
    if (isSensitiveKey(key)) continue
    out[key] =
      typeof item === 'string' && URL_KEY.test(key) ? stripQuery(item) : scrubValue(item, depth + 1, seen)
  }
  return out
}

type Loose = Record<string, unknown>

function asObject(value: unknown): Loose | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Loose) : undefined
}

function scrubRequest(request: unknown): Loose | undefined {
  const req = asObject(request)
  if (!req) return undefined
  const out: Loose = {}
  if (typeof req.method === 'string') out.method = req.method
  if (typeof req.url === 'string') out.url = stripQuery(req.url)
  const headers = asObject(req.headers)
  if (headers) out.headers = scrubValue(headers)
  if (req.data !== undefined) out.data = scrubValue(req.data)
  // cookies, query_string and env are dropped entirely.
  return out
}

/** Keeps only the user id. */
function scrubUser(user: unknown): Loose | undefined {
  const u = asObject(user)
  if (!u) return undefined
  return u.id === undefined || u.id === null ? undefined : { id: String(u.id) }
}

export function scrubBreadcrumb<T extends object>(breadcrumb: T): T {
  const crumb = { ...(breadcrumb as Loose) }
  if (typeof crumb.message === 'string') crumb.message = scrubString(crumb.message)
  if (crumb.data !== undefined) crumb.data = scrubValue(crumb.data)
  return crumb as T
}

/**
 * Scrubs a Sentry event (error or transaction). Typed loosely so this module never imports the
 * SDK; it returns the same shape it was given.
 */
export function scrubEvent<T extends object>(event: T): T {
  const e = { ...(event as Loose) }

  if (typeof e.message === 'string') e.message = scrubString(e.message)
  if (e.logentry !== undefined) e.logentry = scrubValue(e.logentry)
  if (typeof e.transaction === 'string') e.transaction = stripQuery(e.transaction)

  const exception = asObject(e.exception)
  if (exception && Array.isArray(exception.values)) {
    e.exception = {
      ...exception,
      values: exception.values.map((value) => {
        const v = asObject(value)
        if (!v) return value
        return typeof v.value === 'string' ? { ...v, value: scrubString(v.value) } : v
      }),
    }
  }

  if (e.request !== undefined) e.request = scrubRequest(e.request)
  if (e.user !== undefined) {
    const user = scrubUser(e.user)
    if (user) e.user = user
    else delete e.user
  }
  for (const key of ['extra', 'contexts', 'tags', 'spans', 'measurements'] as const) {
    if (e[key] !== undefined) e[key] = scrubValue(e[key])
  }
  if (Array.isArray(e.breadcrumbs)) {
    e.breadcrumbs = e.breadcrumbs.map((crumb) =>
      crumb && typeof crumb === 'object' ? scrubBreadcrumb(crumb as object) : crumb,
    )
  }
  return e as T
}

const SPAN_URL_ATTRIBUTES = ['http.url', 'url.full', 'http.target', 'next.url'] as const

/**
 * Returns the span attribute updates that remove query strings and emails, for the OpenTelemetry
 * span processor. Empty when nothing needs changing.
 */
export function spanAttributeRedactions(attributes: Record<string, unknown>): Record<string, string> {
  const updates: Record<string, string> = {}
  for (const key of SPAN_URL_ATTRIBUTES) {
    const value = attributes[key]
    if (typeof value === 'string') {
      const clean = stripQuery(value)
      if (clean !== value) updates[key] = clean
    }
  }
  if (typeof attributes['url.query'] === 'string' && attributes['url.query'] !== '') {
    updates['url.query'] = REDACTED
  }
  return updates
}
