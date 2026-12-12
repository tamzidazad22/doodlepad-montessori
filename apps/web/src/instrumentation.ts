// Server and edge telemetry. Dormant unless configured: with no OTEL_EXPORTER_OTLP_ENDPOINT and no
// SENTRY_DSN nothing is loaded, registered or sent.
// - Traces: OpenTelemetry via @vercel/otel, exported over OTLP (standard OTEL_EXPORTER_OTLP_* vars).
// - Errors: Sentry, errors only. OpenTelemetry owns the tracer provider, so Sentry's own
//   OpenTelemetry setup is turned off (enableOpenTelemetrySetup: false).
import type { Instrumentation } from 'next'
import { APP_VERSION } from '@/lib/version'
import { resolveEnvironment, sharedSentryOptions } from '@/lib/telemetry/sentry-options'

const SERVICE_NAME = 'doodlepad-web'

function tracesConfigured(): boolean {
  return Boolean(process.env.OTEL_EXPORTER_OTLP_ENDPOINT || process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT)
}

export async function register() {
  const environment = resolveEnvironment(process.env.VERCEL_ENV, process.env.NODE_ENV)

  // Traces first, so the OpenTelemetry provider exists before Sentry starts.
  if (tracesConfigured()) {
    try {
      const [{ registerOTel }, { UrlRedactingSpanProcessor }] = await Promise.all([
        import('@vercel/otel'),
        import('@/lib/telemetry/otel-redaction'),
      ])
      registerOTel({
        serviceName: SERVICE_NAME,
        attributes: {
          'service.version': APP_VERSION,
          'deployment.environment': environment,
          'deployment.environment.name': environment,
        },
        spanProcessors: [new UrlRedactingSpanProcessor(), 'auto'],
      })
    } catch (error) {
      console.error('[telemetry] OpenTelemetry setup failed', error)
    }
  }

  const dsn = process.env.SENTRY_DSN
  if (dsn) {
    try {
      const Sentry = await import('@sentry/nextjs')
      Sentry.init({
        ...sharedSentryOptions(dsn, environment),
        // Errors only: no Sentry tracer provider and no module patching for Sentry spans.
        enableOpenTelemetrySetup: false,
        enableRuntimeChannelInjection: false,
      })
    } catch (error) {
      console.error('[telemetry] Sentry setup failed', error)
    }
  }
}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (!process.env.SENTRY_DSN) return
  try {
    const { captureRequestError } = await import('@sentry/nextjs')
    await captureRequestError(error, request, context)
  } catch {
    // Reporting must never affect the response.
  }
}
