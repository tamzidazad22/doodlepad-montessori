export function isTrivialBrowserNoise(message: string, stackOrFilename?: string): boolean {
  const msg = (message || '').toLowerCase()
  const source = (stackOrFilename || '').toLowerCase()

  // Browser extensions (in filename or stack trace)
  if (
    source.includes('chrome-extension://') ||
    source.includes('moz-extension://') ||
    source.includes('safari-extension://') ||
    source.includes('safari-web-extension://')
  ) {
    return true
  }

  // Common non-actionable browser loops
  if (
    msg.includes('resizeobserver loop') ||
    msg.includes('resizeobserver loop completed with undelivered notifications') ||
    msg.includes('resizeobserver loop limit exceeded')
  ) {
    return true
  }

  // Cross-origin generic script errors with zero stack trace
  if (msg === 'script error.' || msg === 'script error') {
    return true
  }

  // Network aborts on user navigation/page reload
  if (
    msg.includes('abortcontroller') ||
    msg.includes('signal is aborted without reason') ||
    msg.includes('the user aborted a request')
  ) {
    return true
  }

  return false
}

export function extractErrorMessage(error: unknown): string {
  if (error === null || error === undefined) return 'Unknown error'
  if (typeof error === 'string') return error
  if (error && typeof error === 'object') {
    if ('message' in error && typeof error.message === 'string') {
      return error.message
    }
    if ('reason' in error) {
      return extractErrorMessage(error.reason)
    }
  }
  return String(error)
}

export interface ErrorTelemetryLimiterOptions {
  maxPerMinute?: number
  dedupWindowMs?: number
}

export class ErrorTelemetryLimiter {
  private recentErrors: Map<string, number> = new Map()
  private minuteCount = 0
  private minuteWindowStart = 0
  private readonly maxPerMinute: number
  private readonly dedupWindowMs: number

  constructor(options: ErrorTelemetryLimiterOptions = {}) {
    this.maxPerMinute = options.maxPerMinute ?? 10
    this.dedupWindowMs = options.dedupWindowMs ?? 10_000
  }

  public shouldReport(key: string, now = Date.now()): boolean {
    if (this.minuteWindowStart === 0) {
      this.minuteWindowStart = now
    }

    // Reset minute window
    if (now - this.minuteWindowStart >= 60_000) {
      this.minuteCount = 0
      this.minuteWindowStart = now
    }

    if (this.minuteCount >= this.maxPerMinute) {
      return false
    }

    const lastTime = this.recentErrors.get(key)
    if (lastTime !== undefined && now - lastTime < this.dedupWindowMs) {
      return false
    }

    this.recentErrors.set(key, now)
    this.minuteCount += 1

    // Prune cache occasionally
    if (this.recentErrors.size > 100) {
      for (const [k, time] of this.recentErrors.entries()) {
        if (now - time > this.dedupWindowMs) {
          this.recentErrors.delete(k)
        }
      }
    }

    return true
  }

  public shouldSend(key: string, now = Date.now()): boolean {
    return this.shouldReport(key, now)
  }
}

export const globalClientTelemetryLimiter = new ErrorTelemetryLimiter({
  maxPerMinute: 10,
  dedupWindowMs: 10_000,
})
