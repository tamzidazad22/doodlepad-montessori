import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'

interface ErrorPayload {
  schoolId?: string | null
  userId?: string | null
  userEmail?: string | null
  source?: 'api' | 'client'
  endpoint?: string
  error: unknown
  metadata?: Record<string, unknown>
}

interface ParsedError {
  message: string
  code: string | null
  stack: string | null
}

function parseError(err: unknown): ParsedError {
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

  // Postgres / Supabase error codes (e.g. 23502, 42703)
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

export async function logServerError(payload: ErrorPayload): Promise<void> {
  try {
    const { message, code, stack } = parseError(payload.error)
    const admin = createAdminClient()
    await admin.from('system_error_logs').insert({
      school_id: payload.schoolId ?? null,
      user_id: payload.userId ?? null,
      user_email: payload.userEmail ?? null,
      source: payload.source ?? 'api',
      endpoint: payload.endpoint ?? null,
      error_message: message.slice(0, 2000),
      error_code: code,
      error_stack: stack ? stack.slice(0, 4000) : null,
      metadata: payload.metadata ?? null,
    })
  } catch {
    // Never throw — logging must not crash the caller
  }
}
