import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const read = (p) => readFileSync(file(p), 'utf8').replace(/\r\n/g, '\n')

const { parseError } = loadTypescript(file('src/lib/server-error-parser.ts'))
const {
  isTrivialBrowserNoise,
  ErrorTelemetryLimiter,
  extractErrorMessage,
} = loadTypescript(file('src/lib/client-error-telemetry-utils.ts'))

// ---------------------------------------------------------------------------
// 1. Server Error Parser & Ingestion Logic Tests
// ---------------------------------------------------------------------------

test('parseError handles standard Error instances', () => {
  const err = new Error('Database connection failed')
  const parsed = parseError(err)
  assert.equal(parsed.message, 'Database connection failed')
  assert.equal(parsed.code, null)
  assert.ok(typeof parsed.stack === 'string' && parsed.stack.includes('Database connection failed'))
})

test('parseError extracts Postgres and Supabase error codes', () => {
  const err = Object.assign(new Error('Unique violation'), { code: '23505' })
  const parsed = parseError(err)
  assert.equal(parsed.message, 'Unique violation')
  assert.equal(parsed.code, '23505')

  const conflictErr = Object.assign(new Error('Version conflict'), { code: 'PT409' })
  const parsedConflict = parseError(conflictErr)
  assert.equal(parsedConflict.code, 'PT409')
})

test('parseError extracts HTTP numeric status and statusCode as string', () => {
  const statusErr = { message: 'Internal Server Error', status: 500 }
  assert.equal(parseError(statusErr).code, '500')

  const statusCodeErr = { message: 'Bad Gateway', statusCode: 502 }
  assert.equal(parseError(statusCodeErr).code, '502')
})

test('parseError handles string and primitive errors', () => {
  assert.deepEqual(parseError('Simple string error'), {
    message: 'Simple string error',
    code: null,
    stack: null,
  })

  assert.deepEqual(parseError(null), {
    message: 'null',
    code: null,
    stack: null,
  })

  assert.deepEqual(parseError(undefined), {
    message: 'undefined',
    code: null,
    stack: null,
  })

  assert.deepEqual(parseError(404), {
    message: '404',
    code: null,
    stack: null,
  })
})

test('parseError handles arbitrary objects without message', () => {
  const custom = { error_detail: 'failed', num: 42 }
  const parsed = parseError(custom)
  assert.equal(parsed.message, JSON.stringify(custom))
  assert.equal(parsed.code, null)
})

// ---------------------------------------------------------------------------
// 2. Client Noise Filtering Tests
// ---------------------------------------------------------------------------

test('isTrivialBrowserNoise filters ResizeObserver loops', () => {
  assert.equal(
    isTrivialBrowserNoise('ResizeObserver loop completed with undelivered notifications.'),
    true
  )
  assert.equal(
    isTrivialBrowserNoise('ResizeObserver loop limit exceeded'),
    true
  )
})

test('isTrivialBrowserNoise filters browser extension stacks', () => {
  assert.equal(
    isTrivialBrowserNoise(
      'TypeError: Cannot read properties of undefined',
      'Error: at chrome-extension://abcdef/content.js:10:5'
    ),
    true
  )

  assert.equal(
    isTrivialBrowserNoise(
      'Error in extension script',
      'at moz-extension://12345/inject.js:4:1'
    ),
    true
  )

  assert.equal(
    isTrivialBrowserNoise(
      'Safari extension crash',
      'at safari-extension://9876/page.js:1:1'
    ),
    true
  )
})

test('isTrivialBrowserNoise filters blank script errors', () => {
  assert.equal(isTrivialBrowserNoise('Script error.'), true)
  assert.equal(isTrivialBrowserNoise('Script error.', ''), true)
  assert.equal(isTrivialBrowserNoise('Script error.', '   '), true)
})

test('isTrivialBrowserNoise allows legitimate runtime errors', () => {
  assert.equal(
    isTrivialBrowserNoise(
      "Cannot read properties of undefined (reading 'map')",
      'TypeError: Cannot read properties of undefined\n    at StudentList (http://localhost:3000/students:45:12)'
    ),
    false
  )

  assert.equal(
    isTrivialBrowserNoise(
      'Unhandled Promise Rejection: Failed to fetch',
      'Error: Failed to fetch\n    at fetchRoster (http://localhost:3000/roster:12:9)'
    ),
    false
  )
})

test('extractErrorMessage normalizes diverse error types', () => {
  assert.equal(extractErrorMessage('string message'), 'string message')
  assert.equal(extractErrorMessage(new Error('err message')), 'err message')
  assert.equal(extractErrorMessage({ message: 'object message' }), 'object message')
  assert.equal(extractErrorMessage(null), 'Unknown error')
})

// ---------------------------------------------------------------------------
// 3. Deduplication Logic Tests
// ---------------------------------------------------------------------------

test('ErrorTelemetryLimiter deduplicates identical errors within 10 seconds', () => {
  const limiter = new ErrorTelemetryLimiter({ dedupWindowMs: 10_000, maxPerMinute: 10 })
  const baseTime = 1_000_000

  // First occurrence -> allowed
  assert.equal(limiter.shouldReport('err-key-1', baseTime), true)

  // Duplicate after 2 seconds -> dropped
  assert.equal(limiter.shouldReport('err-key-1', baseTime + 2_000), false)

  // Duplicate after 9.9 seconds -> dropped
  assert.equal(limiter.shouldReport('err-key-1', baseTime + 9_900), false)

  // Different error at same time -> allowed
  assert.equal(limiter.shouldReport('err-key-2', baseTime + 5_000), true)

  // Original error after 10.1 seconds -> allowed
  assert.equal(limiter.shouldReport('err-key-1', baseTime + 10_100), true)
})

// ---------------------------------------------------------------------------
// 4. Rate Limiting Tests
// ---------------------------------------------------------------------------

test('ErrorTelemetryLimiter throttles to max 10 error reports per minute', () => {
  const limiter = new ErrorTelemetryLimiter({ dedupWindowMs: 1_000, maxPerMinute: 10 })
  const baseTime = 2_000_000

  // Report 10 distinct errors within 30 seconds -> all allowed
  for (let i = 1; i <= 10; i++) {
    const allowed = limiter.shouldReport(`distinct-err-${i}`, baseTime + i * 1_000)
    assert.equal(allowed, true, `Error ${i} should be allowed`)
  }

  // 11th distinct error within same minute window -> throttled (dropped)
  assert.equal(
    limiter.shouldReport('distinct-err-11', baseTime + 35_000),
    false,
    '11th error within 1 minute should be rate-limited'
  )

  // After 61 seconds from the first errors, rolling window opens up
  assert.equal(
    limiter.shouldReport('distinct-err-12', baseTime + 62_000),
    true,
    'Error after 1 minute window expiration should be allowed'
  )
})

// ---------------------------------------------------------------------------
// 5. Shared Route Error Handling Verification
// ---------------------------------------------------------------------------

test('all shared route modules import logServerError and call it in serverError', () => {
  const routeFiles = [
    'src/lib/montessori-route.ts',
    'src/lib/gradebook-route.ts',
    'src/lib/newsletter-route.ts',
    'src/lib/weekly-theme-route.ts',
  ]

  for (const filePath of routeFiles) {
    const content = read(filePath)
    assert.match(
      content,
      /import\s+{[^}]*logServerError[^}]*}\s+from\s+['"]@\/lib\/server-error-logger['"]/,
      `${filePath} must import logServerError`
    )
    assert.match(
      content,
      /logServerError\(/,
      `${filePath} serverError must call logServerError`
    )
  }
})

test('server-error-logger exports handleServerError with proper signature', () => {
  const content = read('src/lib/server-error-logger.ts')
  assert.match(content, /export function handleServerError\(/)
  assert.match(content, /export async function logServerError\(/)
  assert.match(content, /export\s+{[^}]*parseError[^}]*}/)
})
