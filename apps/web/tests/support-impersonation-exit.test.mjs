import { fileURLToPath } from 'node:url'
/**
 * Tests: Support impersonation exit — cookie cleared without requiring platform-admin auth
 *
 * Run: node tests/support-impersonation-exit.test.mjs
 */

import { readFileSync } from 'fs'
import { resolve } from 'path'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

function readSrc(rel) {
  return readFileSync(resolve(ROOT, 'src', rel), 'utf8')
}

let passed = 0
let failed = 0

function test(name, fn) {
  try {
    fn()
    console.log(`  ✓ ${name}`)
    passed++
  } catch (err) {
    console.error(`  ✗ ${name}`)
    console.error(`    ${err.message}`)
    failed++
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

console.log('\n── DELETE /api/admin/impersonate ──')

test('DELETE does NOT gate on requirePlatformAdmin returning an error', () => {
  const src = readSrc('app/api/admin/impersonate/route.ts')
  // The old pattern was: requirePlatformAdmin() → if ('error' in access) return 403
  // New code must NOT short-circuit on that guard inside DELETE.
  // We verify by checking there is no early return after the requirePlatformAdmin check.
  const deleteBlock = src.slice(src.indexOf('export async function DELETE'))
  // After requirePlatformAdmin call there must NOT be an early "return NextResponse.json({ error" block
  // that fires when 'error' in access — meaning we don't block the deletion.
  assert(
    !deleteBlock.match(/requirePlatformAdmin[\s\S]{0,200}if\s*\(\s*'error'\s*in\s*access\s*\)\s*return\s+NextResponse\.json\(\s*\{\s*error/),
    'DELETE must not return 403 when requirePlatformAdmin fails',
  )
})

test('DELETE always clears the impersonation cookie (maxAge: 0)', () => {
  const src = readSrc('app/api/admin/impersonate/route.ts')
  const deleteBlock = src.slice(
    src.indexOf('export async function DELETE'),
    src.indexOf('export async function GET'),
  )
  assert(deleteBlock.includes('maxAge: 0'), 'DELETE must set maxAge: 0 to clear the cookie')
  assert(deleteBlock.includes("value: ''"), 'DELETE must set value to empty string')
  assert(deleteBlock.includes('SUPPORT_IMPERSONATION_COOKIE'), 'DELETE must reference the cookie name constant')
})

test('DELETE always returns success: true with redirectTo /admin/schools', () => {
  const src = readSrc('app/api/admin/impersonate/route.ts')
  const deleteBlock = src.slice(
    src.indexOf('export async function DELETE'),
    src.indexOf('export async function GET'),
  )
  assert(deleteBlock.includes('success: true'), 'DELETE must return success: true')
  assert(deleteBlock.includes("'/admin/schools'"), 'DELETE must redirect to /admin/schools')
})

test('DELETE uses cookie data for audit logging when platform admin check is unavailable', () => {
  const src = readSrc('app/api/admin/impersonate/route.ts')
  const deleteBlock = src.slice(
    src.indexOf('export async function DELETE'),
    src.indexOf('export async function GET'),
  )
  // Should fall back to parsed.adminId / parsed.adminEmail from cookie
  assert(deleteBlock.includes('parsed.adminId'), 'DELETE must use parsed.adminId as fallback for audit')
  assert(deleteBlock.includes('parsed.adminEmail'), 'DELETE must use parsed.adminEmail as fallback for audit')
})

console.log('\n── GET /api/admin/impersonate?exit=true ──')

test('GET handles ?exit=true without requiring auth', () => {
  const src = readSrc('app/api/admin/impersonate/route.ts')
  const getBlock = src.slice(src.indexOf('export async function GET'))
  assert(getBlock.includes("exit") && getBlock.includes("'true'"), 'GET must handle exit=true param')
  assert(getBlock.includes('NextResponse.redirect'), 'GET ?exit=true must redirect')
  assert(getBlock.includes("'/dashboard'"), 'GET ?exit=true must redirect to /dashboard')
})

test('GET ?exit=true clears the impersonation cookie', () => {
  const src = readSrc('app/api/admin/impersonate/route.ts')
  const getBlock = src.slice(src.indexOf('export async function GET'))
  // The redirect branch should also set maxAge: 0
  assert(getBlock.includes('maxAge: 0'), 'GET ?exit=true must set maxAge: 0 to clear the cookie')
})

test('GET status check no longer requires platform admin', () => {
  const src = readSrc('app/api/admin/impersonate/route.ts')
  const getBlock = src.slice(src.indexOf('export async function GET'))
  // The old code gated the status check behind requirePlatformAdmin. New code does not.
  assert(
    !getBlock.match(/requirePlatformAdmin[\s\S]{0,200}if\s*\(\s*'error'\s*in\s*access\s*\)\s*return\s+NextResponse\.json\(\s*\{\s*error/),
    'GET status check must not return 403 when user is not a platform admin',
  )
})

console.log('\n── SupportImpersonationBanner fallback ──')

test('banner falls back to ?exit=true redirect when DELETE fails', () => {
  const src = readSrc('components/admin/SupportImpersonationBanner.tsx')
  assert(src.includes('?exit=true'), 'banner must fall back to /api/admin/impersonate?exit=true')
  assert(
    src.includes("window.location.href = '/api/admin/impersonate?exit=true'"),
    'banner must set window.location.href to the exit redirect URL',
  )
})

test('banner does not alert/block user when DELETE returns non-ok', () => {
  const src = readSrc('components/admin/SupportImpersonationBanner.tsx')
  // The old code called alert() on error which trapped the user.
  // New code must not contain an alert in the error path.
  assert(!src.includes('alert('), 'banner must not use alert() — it traps the user')
})

test('banner sets exiting state before the fetch', () => {
  const src = readSrc('components/admin/SupportImpersonationBanner.tsx')
  // setExiting(true) must come before the fetch call
  const setExitingIdx = src.indexOf('setExiting(true)')
  const fetchIdx = src.indexOf("fetch('/api/admin/impersonate'")
  assert(setExitingIdx !== -1, 'setExiting(true) must be present')
  assert(fetchIdx !== -1, 'fetch call must be present')
  assert(setExitingIdx < fetchIdx, 'setExiting(true) must precede the fetch call')
})

console.log()
console.log(`Results: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
