export interface ParsedError {
  message: string
  code: string | null
  stack: string | null
}

export function parseError(err: unknown): ParsedError {
  if (err === null || err === undefined) {
    return { message: String(err), code: null, stack: null }
  }
  if (typeof err === 'string') {
    return { message: err, code: null, stack: null }
  }
  if (typeof err !== 'object') {
    return { message: String(err), code: null, stack: null }
  }

  const e = err as Record<string, unknown>
  const message = typeof e.message === 'string' ? e.message : JSON.stringify(err)
  const stack = typeof e.stack === 'string' ? e.stack : null

  // Postgres / Supabase error codes (e.g. 23502, 42703, PT409)
  const code =
    typeof e.code === 'string'
      ? e.code
      : typeof e.status === 'number'
        ? String(e.status)
        : typeof e.statusCode === 'number'
          ? String(e.statusCode)
          : null

  return { message, code, stack }
}
