'use client'

import { useEffect } from 'react'
import { reportClientError } from '@/lib/client-error-logger'
import {
  isTrivialBrowserNoise,
  extractErrorMessage,
  globalClientTelemetryLimiter,
} from '@/lib/client-error-telemetry-utils'
import { reportPagePerfMetrics, installSlowFetchMonitor } from '@/lib/client-perf-telemetry'

export function ClientErrorTelemetry() {
  useEffect(() => {
    if (typeof window === 'undefined') return

    reportPagePerfMetrics()
    const uninstallFetchMonitor = installSlowFetchMonitor()

    const handleWindowError = (event: ErrorEvent) => {
      const message = extractErrorMessage(event.error || event.message)
      const filename = event.filename || ''

      if (isTrivialBrowserNoise(message, filename)) {
        return
      }

      const endpoint = window.location.pathname
      const dedupKey = `${endpoint}::${message}`

      if (!globalClientTelemetryLimiter.shouldSend(dedupKey)) {
        return
      }

      reportClientError({
        endpoint,
        error: event.error || message,
        metadata: {
          filename,
          lineno: event.lineno,
          colno: event.colno,
          source: 'window.onerror',
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
        },
      })
    }

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason
      const message = extractErrorMessage(reason)

      if (isTrivialBrowserNoise(message)) {
        return
      }

      const endpoint = window.location.pathname
      const dedupKey = `${endpoint}::unhandled::${message}`

      if (!globalClientTelemetryLimiter.shouldSend(dedupKey)) {
        return
      }

      reportClientError({
        endpoint,
        error: reason || 'Unhandled Promise Rejection',
        metadata: {
          source: 'window.onunhandledrejection',
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
        },
      })
    }

    window.addEventListener('error', handleWindowError)
    window.addEventListener('unhandledrejection', handleUnhandledRejection)

    return () => {
      window.removeEventListener('error', handleWindowError)
      window.removeEventListener('unhandledrejection', handleUnhandledRejection)
      uninstallFetchMonitor()
    }
  }, [])

  return null
}
