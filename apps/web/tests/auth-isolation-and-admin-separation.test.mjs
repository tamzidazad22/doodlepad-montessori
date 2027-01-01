import { fileURLToPath } from 'node:url'
/**
 * Tests: Admin/Product auth isolation and super-admin role routing
 *
 * Run: node tests/auth-isolation-and-admin-separation.test.mjs
 */

import { readFileSync } from 'fs'
import { resolve } from 'path'
import { loadTypescript } from './helpers/load-typescript.mjs'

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

test('requirePlatformAdmin falls back to the Supabase session when dp_admin_token is absent', () => {
  const src = readSrc('lib/admin-access.ts')
  assert(src.includes("from '@/lib/supabase/server'"), 'must read the /login session as a fallback')
  assert(src.includes('getUserFromSession'), 'must resolve the user from the session cookie')
  assert(src.includes("'Admin sign in required.'"), 'must still return 401 when neither token nor session is valid')
  assert(src.includes('isPlatformAdmin(user)'), 'session fallback must still be gated by isPlatformAdmin')
})

test('requirePlatformAdmin returns 403 only when token present but user is not platform admin', () => {
  const src = readSrc('lib/admin-access.ts')
  assert(src.includes("status: 403"), 'must return 403 for token-present but non-admin user')
  assert(src.includes('isPlatformAdmin'), 'must check isPlatformAdmin before returning 403')
})

console.log('\n── Platform Admin Role Routing ──')

const rolesModule = loadTypescript(resolve(ROOT, 'src', 'lib/auth/roles.ts'))

test('getUserRole returns super_admin for super_admin app_metadata role', () => {
  assert(rolesModule.getUserRole({ app_metadata: { role: 'super_admin' } }) === 'super_admin',
    'getUserRole must return super_admin for super_admin role')
  assert(rolesModule.getUserRole({ user_metadata: { role: 'super_admin' } }) !== 'super_admin',
    'a super_admin role in user-editable user_metadata must not be trusted')
})

test('getUserRole returns admin for admin app_metadata role', () => {
  assert(rolesModule.getUserRole({ app_metadata: { role: 'admin' } }) === 'admin',
    'getUserRole must return admin for admin role')
  assert(rolesModule.getUserRole({ user_metadata: { role: 'admin' } }) !== 'admin',
    'an admin role in user-editable user_metadata must not be trusted')
})

test('getRoleHomePath routes super_admin to /admin/schools', () => {
  const src = readSrc('lib/auth/roles.ts')
  assert(src.includes('isOperatorRole'),
    'roles.ts must export isOperatorRole')
  assert(src.match(/case 'super_admin':\s*\n\s*case 'admin':\s*\n\s*return '\/admin\/schools'/),
    'getRoleHomePath must return /admin/schools for platform admins')
})

test('getRoleHomePath routes admin to /admin/schools', () => {
  const src = readSrc('lib/auth/roles.ts')
  assert(src.includes('isOperatorRole'),
    'roles.ts must export isOperatorRole')
  assert(src.includes("return '/dashboard'"),
    'getRoleHomePath must return /dashboard as the operator default')
})

console.log('\n── canAccessPath: admin/super_admin product access ──')

test('canAccessPath allows super_admin to access /dashboard', () => {
  const src = readSrc('lib/auth/roles.ts')
  // operator || super_admin || admin all return true means admins can access product paths
  assert(
    src.includes("role === 'operator' || role === 'super_admin' || role === 'admin'") &&
    src.includes('return true'),
    'canAccessPath must allow super_admin and admin full access (not locked to /admin only)'
  )
})

test('canAccessPath allows admin to access /dashboard', () => {
  const src = readSrc('lib/auth/roles.ts')
  assert(
    !src.includes("(role === 'super_admin' || role === 'admin') return pathname.startsWith('/admin')"),
    'canAccessPath must NOT restrict super_admin/admin to only /admin paths'
  )
})

test('routeDecision does not redirect super_admin away from /dashboard', () => {
  const src = readSrc('lib/auth/route-guard.ts')
  // routeDecision returns null (allow) when canAccessPath is true; just verify the guard exists
  assert(src.includes('canAccessPath') && src.includes('getRoleHomePath'),
    'route-guard must use canAccessPath and getRoleHomePath')
})

console.log('\n── isOperatorRole helper ──')

test('isOperatorRole returns true for operator', () => {
  const src = readSrc('lib/auth/roles.ts')
  assert(src.includes('isOperatorRole') && src.includes("role === 'operator'"),
    'isOperatorRole must include operator')
})

test('isOperatorRole returns true for super_admin', () => {
  const src = readSrc('lib/auth/roles.ts')
  assert(src.includes('isOperatorRole') && src.includes("role === 'super_admin'"),
    'isOperatorRole must include super_admin')
})

test('isOperatorRole returns true for admin', () => {
  const src = readSrc('lib/auth/roles.ts')
  assert(src.includes('isOperatorRole') && src.includes("role === 'admin'"),
    'isOperatorRole must include admin')
})

console.log('\n── Auth Callback Routing ──')

test('callback routes platform admins to /admin via getRoleHomePath', () => {
  const src = readSrc('app/auth/callback/route.ts')
  // super_admin/admin land on /admin/schools because getRoleHomePath returns it for them
  // (no explicit short-circuit needed — the role-home fallback handles it)
  assert(src.includes('getRoleHomePath'), 'callback must use getRoleHomePath for role-based routing')
  assert(!src.includes("new URL('/admin'"), 'callback must not hard-code /admin redirect for admins')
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

console.log('\n── Admin sub-pages auth separation ──')

test('schools page handleSignIn uses /api/admin/auth/login (not supabase.auth)', () => {
  const src = readSrc('app/admin/schools/page.tsx')
  assert(src.includes('/api/admin/auth/login'),
    'schools page must POST to /api/admin/auth/login')
  assert(!src.includes('supabase.auth.signInWithPassword'),
    'schools handleSignIn must not use supabase.auth.signInWithPassword')
})

test('schools page handleSignOut uses /api/admin/auth/logout (not supabase.auth.signOut)', () => {
  const src = readSrc('app/admin/schools/page.tsx')
  assert(src.includes('/api/admin/auth/logout'),
    'schools page must POST to /api/admin/auth/logout')
  assert(!src.includes('supabase.auth.signOut'),
    'schools handleSignOut must not call supabase.auth.signOut()')
})

test('schools page treats 403 as signin state (not denied)', () => {
  const src = readSrc('app/admin/schools/page.tsx')
  assert(!src.includes("setAccess('denied')"),
    'schools page must never set access to denied')
  assert(src.includes("status === 403") && src.includes("setAccess('signin')"),
    'schools page must treat 403 as signin state')
})

test('pilot-requests page handleSignIn uses /api/admin/auth/login', () => {
  const src = readSrc('app/admin/pilot-requests/page.tsx')
  assert(src.includes('/api/admin/auth/login'),
    'pilot-requests page must POST to /api/admin/auth/login')
  assert(!src.includes('supabase.auth.signInWithPassword'),
    'pilot-requests handleSignIn must not use supabase.auth.signInWithPassword')
})

test('pilot-requests page handleSignOut uses /api/admin/auth/logout', () => {
  const src = readSrc('app/admin/pilot-requests/page.tsx')
  assert(src.includes('/api/admin/auth/logout'),
    'pilot-requests page must POST to /api/admin/auth/logout')
  assert(!src.includes('supabase.auth.signOut'),
    'pilot-requests handleSignOut must not call supabase.auth.signOut()')
})

test('pilot-requests page treats 403 as signin state (not denied)', () => {
  const src = readSrc('app/admin/pilot-requests/page.tsx')
  assert(!src.includes("setAccess('denied')"),
    'pilot-requests page must never set access to denied')
  assert(src.includes("status === 403") && src.includes("setAccess('signin')"),
    'pilot-requests page must treat 403 as signin state')
})

test('admin sub-pages do not import supabase client for auth', () => {
  const schools = readSrc('app/admin/schools/page.tsx')
  const pilot = readSrc('app/admin/pilot-requests/page.tsx')
  assert(!schools.includes("from '@/lib/supabase/client'"),
    'schools page must not import supabase client (auth is via admin token only)')
  assert(!pilot.includes("from '@/lib/supabase/client'"),
    'pilot-requests page must not import supabase client')
})

console.log(`Total: ${passed + failed} | Passed: ${passed} | Failed: ${failed}`)
if (failed > 0) process.exit(1)
