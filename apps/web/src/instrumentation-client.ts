// Browser telemetry. Dormant unless NEXT_PUBLIC_SENTRY_DSN is set at build time.
import { startClientTelemetry } from '@/lib/telemetry/client'

startClientTelemetry()
