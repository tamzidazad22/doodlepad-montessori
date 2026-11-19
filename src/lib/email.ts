import 'server-only'

// Sends mail through Resend's HTTP API. With no key configured nothing is sent and the caller
// gets a clear "not configured" result, so local development and copy-link flows keep working.

export type SendResult =
  | { sent: true; id: string | null }
  | { sent: false; reason: 'not_configured' | 'rejected' | 'unreachable'; message: string }

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM)
}

export async function sendEmail(input: {
  to: string
  subject: string
  html: string
  text: string
  /** Reuse this key when retrying the same send. */
  idempotencyKey?: string
  /** Where replies go: the school's contact email. Falls back to EMAIL_REPLY_TO. */
  replyTo?: string | null
  idempotencyKey?: string
}): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY
  const from = process.env.EMAIL_FROM
  if (!key || !from)
    return { sent: false, reason: 'not_configured', message: 'Email is not set up yet.' }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        ...(input.idempotencyKey ? { 'Idempotency-Key': input.idempotencyKey } : {}),
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
        ...((input.replyTo || process.env.EMAIL_REPLY_TO)
          ? { reply_to: input.replyTo || process.env.EMAIL_REPLY_TO }
          : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      // Log what Resend said (never the key) so a misconfigured domain or sender is easy to find.
      console.error('Email rejected by Resend:', res.status, body?.name, body?.message)
      return {
        sent: false,
        reason: 'rejected',
        message: 'The email service did not accept the message.',
      }
    }
    return { sent: true, id: typeof body.id === 'string' ? body.id : null }
  } catch (error) {
    console.error('Email could not reach Resend:', error instanceof Error ? error.message : error)
    return { sent: false, reason: 'unreachable', message: 'The email service could not be reached.' }
  }
}
