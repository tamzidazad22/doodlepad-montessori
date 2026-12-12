import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { parseError, type ParsedError } from '@/lib/server-error-parser'
import { NextResponse } from 'next/server'

export { parseError }
export type { ParsedError }

export interface ErrorPayload {
  schoolId?: string | null
  userId?: string | null
  userEmail?: string | null
  source?: 'api' | 'client'
  endpoint?: string
  error: unknown
  metadata?: Record<string, unknown>
}

// Also sends the error to Sentry when SENTRY_DSN is set. IDs only: the email never leaves here.
async function forwardToSentry(payload: ErrorPayload): Promise<void> {
  if (!process.env.SENTRY_DSN) return
  try {
    const { captureException } = await import('@sentry/nextjs')
    captureException(payload.error, {
      tags: {
        school_id: payload.schoolId ?? undefined,
        source: payload.source ?? 'api',
        endpoint: payload.endpoint ?? undefined,
      },
      user: payload.userId ? { id: payload.userId } : undefined,
    })
  } catch {
    // Never throw — telemetry must not crash the caller
  }
}

export async function logServerError(payload: ErrorPayload): Promise<void> {
  await forwardToSentry(payload)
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

export function handleServerError(
  error: unknown,
  endpoint?: string,
  extra?: {
    schoolId?: string | null
    userId?: string | null
    userEmail?: string | null
    metadata?: Record<string, unknown>
  },
): NextResponse {
  const { message } = parseError(error)
  void logServerError({
    endpoint,
    error,
    schoolId: extra?.schoolId,
    userId: extra?.userId,
    userEmail: extra?.userEmail,
    metadata: extra?.metadata,
  })
  return NextResponse.json(
    { error: message || 'An unexpected error occurred. Try again.' },
    { status: 500 },
  )
}
