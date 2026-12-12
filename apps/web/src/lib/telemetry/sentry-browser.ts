// Browser Sentry client: errors only. No session replay, no browser tracing (OpenTelemetry owns
// traces). Loaded on demand by ./client.ts.
import * as Sentry from '@sentry/nextjs'
import { resolveEnvironment, sharedSentryOptions } from './sentry-options'

let started = false

export function startBrowserSentry(dsn: string): void {
  if (started) return
  started = true
  Sentry.init({
    ...sharedSentryOptions(dsn, resolveEnvironment(process.env.NEXT_PUBLIC_VERCEL_ENV, process.env.NODE_ENV)),
    integrations: (defaults) => defaults.filter((integration) => integration.name !== 'BrowserTracing'),
  })
}

export function captureBoundaryException(error: unknown, context: { boundary: string; digest?: string }): void {
  Sentry.captureException(error, {
    tags: { boundary: context.boundary, ...(context.digest ? { digest: context.digest } : {}) },
  })
}
