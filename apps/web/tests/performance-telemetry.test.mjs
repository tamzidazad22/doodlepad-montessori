import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const read = (p) => readFileSync(file(p), 'utf8').replace(/\r\n/g, '\n')

// ---------------------------------------------------------------------------
// 1. Performance payload structure
// ---------------------------------------------------------------------------

test('client-error-logger exports reportClientPerformance', () => {
  const content = read('src/lib/client-error-logger.ts')
  assert.match(content, /export function reportClientPerformance\(/)
})

test('reportClientPerformance sends source: perf payload', () => {
  const content = read('src/lib/client-error-logger.ts')
  assert.match(content, /source:\s*['"]perf['"]/)
})

// ---------------------------------------------------------------------------
// 2. API route supports source: 'perf'
// ---------------------------------------------------------------------------

test('GET /api/admin/errors route allows source=perf filter', () => {
  const content = read('src/app/api/admin/errors/route.ts')
  assert.match(content, /source === ['"]perf['"]/)
})

test('POST /api/admin/errors route accepts source: perf', () => {
  const content = read('src/app/api/admin/errors/route.ts')
  assert.match(content, /body\.source === ['"]perf['"]/)
})

// ---------------------------------------------------------------------------
// 3. AdminErrorsClient perf filter and vitals card
// ---------------------------------------------------------------------------

test('AdminErrorsClient includes perf in filter options', () => {
  const content = read('src/app/admin/errors/AdminErrorsClient.tsx')
  assert.match(content, /['"]perf['"]/)
})

test('AdminErrorsClient renders ResponsivenessCard component', () => {
  const content = read('src/app/admin/errors/AdminErrorsClient.tsx')
  assert.match(content, /ResponsivenessCard/)
})

test('AdminErrorsClient renders PerfRow component for perf logs', () => {
  const content = read('src/app/admin/errors/AdminErrorsClient.tsx')
  assert.match(content, /PerfRow/)
})

test('AdminErrorsClient ErrorLog type includes perf source', () => {
  const content = read('src/app/admin/errors/AdminErrorsClient.tsx')
  assert.match(content, /source:\s*['"]api['"]\s*\|\s*['"]client['"]\s*\|\s*['"]perf['"]/)
})

// ---------------------------------------------------------------------------
// 4. client-perf-telemetry module exists and exports correctly
// ---------------------------------------------------------------------------

test('client-perf-telemetry exports reportPagePerfMetrics', () => {
  const content = read('src/lib/client-perf-telemetry.ts')
  assert.match(content, /export function reportPagePerfMetrics\(/)
})

test('client-perf-telemetry exports installSlowFetchMonitor', () => {
  const content = read('src/lib/client-perf-telemetry.ts')
  assert.match(content, /export function installSlowFetchMonitor\(/)
})

test('client-perf-telemetry uses session storage to prevent duplicate reports', () => {
  const content = read('src/lib/client-perf-telemetry.ts')
  assert.match(content, /sessionStorage/)
})

test('client-perf-telemetry uses globalClientTelemetryLimiter for throttling', () => {
  const content = read('src/lib/client-perf-telemetry.ts')
  assert.match(content, /globalClientTelemetryLimiter/)
})

// ---------------------------------------------------------------------------
// 5. ClientErrorTelemetry component integrates perf measurement
// ---------------------------------------------------------------------------

test('ClientErrorTelemetry imports and calls reportPagePerfMetrics', () => {
  const content = read('src/components/telemetry/ClientErrorTelemetry.tsx')
  assert.match(content, /reportPagePerfMetrics/)
})

test('ClientErrorTelemetry installs slow fetch monitor', () => {
  const content = read('src/components/telemetry/ClientErrorTelemetry.tsx')
  assert.match(content, /installSlowFetchMonitor/)
})

// ---------------------------------------------------------------------------
// 6. Performance throttling via ErrorTelemetryLimiter
// ---------------------------------------------------------------------------

test('ErrorTelemetryLimiter throttles perf reports same as errors', () => {
  const { ErrorTelemetryLimiter } = loadTypescript(
    file('src/lib/client-error-telemetry-utils.ts'),
  )
  const limiter = new ErrorTelemetryLimiter({ dedupWindowMs: 10_000, maxPerMinute: 5 })
  const baseTime = 5_000_000

  // First perf report allowed
  assert.equal(limiter.shouldSend('perf::navigation::/', baseTime), true)

  // Same route within dedup window -> dropped
  assert.equal(limiter.shouldSend('perf::navigation::/', baseTime + 1_000), false)

  // After dedup window -> allowed
  assert.equal(limiter.shouldSend('perf::navigation::/', baseTime + 11_000), true)
})
