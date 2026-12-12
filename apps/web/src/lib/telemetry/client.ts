// Browser-side entry points. Light on purpose: the Sentry SDK is only downloaded when
// NEXT_PUBLIC_SENTRY_DSN is set at build time. Without it these functions do nothing.

/** Starts the browser Sentry client. Called from instrumentation-client.ts. */
export function startClientTelemetry(): void {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN
  if (!dsn) return
  import('./sentry-browser')
    .then((sentry) => sentry.startBrowserSentry(dsn))
    .catch(() => {})
}

/** Sends an error caught by an error boundary to Sentry. Never throws. */
export function captureClientException(error: unknown, context: { boundary: string; digest?: string }): void {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN
  if (!dsn) return
  import('./sentry-browser')
    .then((sentry) => {
      sentry.startBrowserSentry(dsn)
      sentry.captureBoundaryException(error, context)
    })
    .catch(() => {})
}
