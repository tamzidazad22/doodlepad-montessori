/**
 * Tests: Admin/Product auth isolation and super-admin role routing
 *
 * Run: node tests/auth-isolation-and-admin-separation.test.mjs
 */

import { readFileSync } from 'fs'
import { resolve } from 'path'

const ROOT = new URL('..', import.meta.url).pathname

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

console.log('\n── Admin Auth API Routes ──')

test('admin login route exists', () => {
  const src = readSrc('app/api/admin/auth/login/route.ts')
  assert(src.includes('dp_admin_token'), 'login route must set dp_admin_token cookie')
  assert(src.includes("persistSession: false"), 'login route must not persist session to sb-* cookies')
  assert(src.includes('isPlatformAdmin'), 'login route must check isPlatformAdmin')
})

test('admin login route never touches sb-* cookies', () => {
  const src = readSrc('app/api/admin/auth/login/route.ts')
  assert(!src.includes("cookies().set('sb-"), 'must not write sb-* cookies')
  assert(!src.includes('createClient()'), 'must not use the SSR createClient that manages sb-* cookies')
})

test('admin logout route exists and clears only dp_admin_token', () => {
  const src = readSrc('app/api/admin/auth/logout/route.ts')
  assert(src.includes('dp_admin_token'), 'logout must clear dp_admin_token')
  assert(!src.includes("signOut"), 'logout must not call supabase.auth.signOut() which clears sb-* cookies')
})

console.log('\n── requirePlatformAdmin isolation ──')

test('requirePlatformAdmin reads dp_admin_token first', () => {
  const src = readSrc('lib/admin-access.ts')
  assert(src.includes('dp_admin_token'), 'must check dp_admin_token cookie')
  assert(src.includes('getUserFromAdminToken'), 'must validate token without touching session')
})

test('requirePlatformAdmin has backward-compat fallback to standard session', () => {
  const src = readSrc('lib/admin-access.ts')
  assert(src.includes('createClient'), 'must have fallback to standard session for compat')
})

console.log('\n── Platform Admin Role Routing ──')

test('getUserRole returns super_admin for super_admin app_metadata role', () => {
  const src = readSrc('lib/auth/roles.ts')
  assert(src.includes("rawRole === 'super_admin'") && src.includes("return 'super_admin'"),
    'getUserRole must return super_admin for super_admin role')
})

test('getUserRole returns admin for admin app_metadata role', () => {
  const src = readSrc('lib/auth/roles.ts')
  assert(src.includes("rawRole === 'admin'") && src.includes("return 'admin'"),
    'getUserRole must return admin for admin role')
})

test('getRoleHomePath routes super_admin to /admin', () => {
  const src = readSrc('lib/auth/roles.ts')
  assert(src.includes("'super_admin'") && src.includes("return '/admin'"),
    'getRoleHomePath must return /admin for super_admin')
})

test('getRoleHomePath routes admin to /admin', () => {
  const src = readSrc('lib/auth/roles.ts')
  assert(src.includes("'admin'") && src.includes("return '/admin'"),
    'getRoleHomePath must return /admin for admin')
})

console.log('\n── Auth Callback Routing ──')

test('callback redirects platform admins to /admin', () => {
  const src = readSrc('app/auth/callback/route.ts')
  assert(src.includes('/admin') && src.includes("super_admin"),
    'callback must redirect super_admin to /admin')
})

test('callback checks for existing school before sending operator to /getting-started', () => {
  const src = readSrc('app/auth/callback/route.ts')
  assert(src.includes("schools"), 'callback must query schools table')
  assert(src.includes('/dashboard'), 'callback must offer /dashboard redirect when school exists')
  assert(src.includes('/getting-started'), 'callback must still offer /getting-started when no school')
})

console.log('\n── Signout clean reload ──')

test('Sidebar signout uses window.location.href not router.push', () => {
  const src = readSrc('components/layout/Sidebar.tsx')
  assert(src.includes("window.location.href = '/login'"),
    "Sidebar signout must use window.location.href = '/login'")
  const count = (src.match(/router\.push\(['"]\/login['"]\)/g) || []).length
  assert(count === 0, 'Sidebar must not have router.push for signout')
})

test('JoinForm signout uses window.location.assign', () => {
  const src = readSrc('app/(auth)/join/JoinForm.tsx')
  assert(src.includes("window.location.assign('/login')"),
    "JoinForm signout must use window.location.assign('/login')")
})

test('admin page handleSignIn posts to /api/admin/auth/login', () => {
  const src = readSrc('app/admin/page.tsx')
  assert(src.includes('/api/admin/auth/login'),
    'admin page must POST to /api/admin/auth/login')
  assert(!src.includes('supabase.auth.signInWithPassword'),
    'handleSignIn must not use supabase.auth.signInWithPassword directly')
})

test('admin page handleSignOut posts to /api/admin/auth/logout', () => {
  const src = readSrc('app/admin/page.tsx')
  assert(src.includes('/api/admin/auth/logout'),
    'admin page must POST to /api/admin/auth/logout')
})

console.log(`\n${'─'.repeat(50)}`)
console.log(`Total: ${passed + failed} | Passed: ${passed} | Failed: ${failed}`)
if (failed > 0) process.exit(1)
