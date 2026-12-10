import { globalClientTelemetryLimiter } from '@/lib/client-error-telemetry-utils'
import { reportClientPerformance } from '@/lib/client-error-logger'

const PERF_SESSION_KEY = '__dp_perf_reported'
const SLOW_FETCH_THRESHOLD_MS = 2000

export function reportPagePerfMetrics(): void {
  if (typeof window === 'undefined' || typeof performance === 'undefined') return
  if (sessionStorage.getItem(PERF_SESSION_KEY)) return

  const measure = () => {
    const entries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
    if (!entries.length) return

    const nav = entries[0]
    const ttfb = Math.round(nav.responseStart - nav.requestStart)
    const domInteractive = Math.round(nav.domInteractive - nav.responseStart)
    const fullLoadTime = Math.round(nav.loadEventEnd - nav.startTime)

    if (fullLoadTime <= 0) return

    const endpoint = window.location.pathname
    const dedupKey = `perf::navigation::${endpoint}`

    if (!globalClientTelemetryLimiter.shouldSend(dedupKey)) return

    sessionStorage.setItem(PERF_SESSION_KEY, '1')

    reportClientPerformance({
      endpoint,
      durationMs: fullLoadTime,
      metrics: { ttfb, domInteractive, fullLoadTime },
      metadata: {
        url: window.location.href,
        userAgent: navigator.userAgent,
      },
    })
  }

  if (document.readyState === 'complete') {
    measure()
  } else {
    window.addEventListener('load', measure, { once: true })
  }
}

export function installSlowFetchMonitor(): () => void {
  if (typeof window === 'undefined') return () => {}

  const originalFetch = window.fetch

  window.fetch = async function patchedFetch(input, init) {
    const start = Date.now()
    try {
      const response = await originalFetch.call(this, input, init)
      const duration = Date.now() - start
      if (duration > SLOW_FETCH_THRESHOLD_MS) {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
        const endpoint = (() => {
          try {
            return new URL(url, window.location.origin).pathname
          } catch {
            return url
          }
        })()
        const dedupKey = `perf::slow-fetch::${endpoint}`
        if (globalClientTelemetryLimiter.shouldSend(dedupKey)) {
          reportClientPerformance({
            endpoint,
            durationMs: duration,
            metrics: { fetchDurationMs: duration },
            metadata: { type: 'slow_fetch', status: response.status },
          })
        }
      }
      return response
    } catch (err) {
      throw err
    }
  }

  return () => {
    window.fetch = originalFetch
  }
}
