interface ClientErrorPayload {
  endpoint: string
  error: unknown
  metadata?: Record<string, unknown>
  schoolId?: string
  userEmail?: string
}

function extractMessage(error: unknown): string {
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message)
  }
  return String(error)
}

export function reportClientError({
  endpoint,
  error,
  metadata,
  schoolId,
  userEmail,
}: ClientErrorPayload): void {
  const body = JSON.stringify({
    source: 'client',
    endpoint,
    error_message: extractMessage(error).slice(0, 2000),
    school_id: schoolId,
    user_email: userEmail,
    metadata,
  })

  if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    const blob = new Blob([body], { type: 'application/json' })
    const sent = navigator.sendBeacon('/api/admin/errors', blob)
    if (sent) return
  }

  fetch('/api/admin/errors', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  }).catch(() => {})
}

interface ClientPerfPayload {
  endpoint: string
  durationMs: number
  metrics?: Record<string, number>
  metadata?: Record<string, unknown>
  schoolId?: string
  userEmail?: string
}

export function reportClientPerformance({
  endpoint,
  durationMs,
  metrics,
  metadata,
  schoolId,
  userEmail,
}: ClientPerfPayload): void {
  const body = JSON.stringify({
    source: 'perf',
    endpoint,
    error_message: `Page load: ${durationMs}ms`,
    school_id: schoolId,
    user_email: userEmail,
    metadata: { ...metadata, metrics, durationMs },
  })

  if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    const blob = new Blob([body], { type: 'application/json' })
    const sent = navigator.sendBeacon('/api/admin/errors', blob)
    if (sent) return
  }

  fetch('/api/admin/errors', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  }).catch(() => {})
}
