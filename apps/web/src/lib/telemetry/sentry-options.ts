// Options shared by every Sentry.init call (server, edge, browser). Sentry only reports errors here:
// OpenTelemetry owns traces, so no tracesSampleRate and no session replay.
import { APP_VERSION } from '@/lib/version'
import { scrubBreadcrumb, scrubEvent } from './scrub'

/** VERCEL_ENV (production, preview, development) when on Vercel, otherwise NODE_ENV. */
export function resolveEnvironment(vercelEnv?: string, nodeEnv?: string): string {
  return vercelEnv || nodeEnv || 'development'
}

export function sharedSentryOptions(dsn: string, environment: string) {
  return {
    dsn,
    release: APP_VERSION,
    environment,
    sendDefaultPii: false,
    // 'static' keeps beforeSendTransaction in force. Sentry sends no transactions here anyway
    // (no tracesSampleRate), this only guarantees the scrubber would see them.
    traceLifecycle: 'static' as const,
    beforeSend: <T extends object>(event: T) => scrubEvent(event),
    beforeSendTransaction: <T extends object>(event: T) => scrubEvent(event),
    beforeBreadcrumb: <T extends object>(breadcrumb: T) => scrubBreadcrumb(breadcrumb),
  }
}
