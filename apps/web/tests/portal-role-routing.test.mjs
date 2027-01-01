/**
 * Tests: Portal role routing parity — super_admin and admin treated as operator roles
 *
 * Run: node tests/portal-role-routing.test.mjs
 */

import { readFileSync } from 'fs'
import { readdirSync, statSync } from 'fs'
import { resolve, join } from 'path'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

function readSrc(rel) {
  return readFileSync(resolve(ROOT, 'src', rel), 'utf8')
}

const rolesPath = fileURLToPath(new URL('../src/lib/auth/roles.ts', import.meta.url))
const roles = loadTypescript(rolesPath)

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

// ---------------------------------------------------------------------------
// getUserRole
// ---------------------------------------------------------------------------

console.log('\n── getUserRole ──')

test('getUserRole returns super_admin for app_metadata.role = super_admin', () => {
  const result = roles.getUserRole({ app_metadata: { role: 'super_admin' } })
  assert(result === 'super_admin', `expected 'super_admin', got '${result}'`)
})

test('getUserRole returns super_admin for the confirmed primary super-admin email regardless of metadata', () => {
  const result = roles.getUserRole({
    email: 'tamzidazad1@gmail.com',
    email_confirmed_at: '2026-01-01T00:00:00Z',
    app_metadata: {},
  })
  assert(result === 'super_admin', `expected 'super_admin' for primary super-admin email, got '${result}'`)
})

test('getUserRole returns admin for app_metadata.role = admin', () => {
  const result = roles.getUserRole({ app_metadata: { role: 'admin' } })
  assert(result === 'admin', `expected 'admin', got '${result}'`)
})

test('getUserRole returns least-privileged parent as default when no role set', () => {
  const result = roles.getUserRole({ app_metadata: {} })
  assert(result === 'parent', `expected 'parent', got '${result}'`)
})

// ---------------------------------------------------------------------------
// getRoleHomePath
// ---------------------------------------------------------------------------

console.log('\n── getRoleHomePath ──')

test('getRoleHomePath returns /dashboard for operator', () => {
  const result = roles.getRoleHomePath('operator')
  assert(result === '/dashboard', `expected '/dashboard', got '${result}'`)
})

test('getRoleHomePath returns /admin/schools for super_admin', () => {
  const result = roles.getRoleHomePath('super_admin')
  assert(result === '/admin/schools', `expected '/admin/schools', got '${result}'`)
})

test('getRoleHomePath returns /admin/schools for admin', () => {
  const result = roles.getRoleHomePath('admin')
  assert(result === '/admin/schools', `expected '/admin/schools', got '${result}'`)
})

test('getRoleHomePath returns /parents for parent', () => {
  const result = roles.getRoleHomePath('parent')
  assert(result === '/parents', `expected '/parents', got '${result}'`)
})

// ---------------------------------------------------------------------------
// isOperatorRole
// ---------------------------------------------------------------------------

console.log('\n── isOperatorRole ──')

test('isOperatorRole returns true for operator', () => {
  assert(roles.isOperatorRole('operator') === true, 'isOperatorRole must return true for operator')
})

test('isOperatorRole returns true for super_admin', () => {
  assert(roles.isOperatorRole('super_admin') === true, 'isOperatorRole must return true for super_admin')
})

test('isOperatorRole returns true for admin', () => {
  assert(roles.isOperatorRole('admin') === true, 'isOperatorRole must return true for admin')
})

test('isOperatorRole returns false for parent', () => {
  assert(roles.isOperatorRole('parent') === false, 'isOperatorRole must return false for parent')
})

test('isOperatorRole returns false for student', () => {
  assert(roles.isOperatorRole('student') === false, 'isOperatorRole must return false for student')
})

test('isOperatorRole returns false for teacher_guide', () => {
  assert(roles.isOperatorRole('teacher_guide') === false, 'isOperatorRole must return false for teacher_guide')
})

// ---------------------------------------------------------------------------
// canAccessPath
// ---------------------------------------------------------------------------

console.log('\n── canAccessPath: product route access ──')

const productRoutes = ['/dashboard', '/staff', '/students', '/settings', '/classes', '/forms', '/getting-started']

for (const route of productRoutes) {
  test(`canAccessPath allows super_admin to access ${route}`, () => {
    const result = roles.canAccessPath('super_admin', route)
    assert(result === true, `super_admin must be able to access ${route}`)
  })

  test(`canAccessPath allows admin to access ${route}`, () => {
    const result = roles.canAccessPath('admin', route)
    assert(result === true, `admin must be able to access ${route}`)
  })

  test(`canAccessPath allows operator to access ${route}`, () => {
    const result = roles.canAccessPath('operator', route)
    assert(result === true, `operator must be able to access ${route}`)
  })
}

// ---------------------------------------------------------------------------
// Static source scan: no bare role !== 'operator' guards
// ---------------------------------------------------------------------------

console.log('\n── Static scan: no bare role !== operator guards ──')

function walkFiles(dir, ext) {
  const entries = readdirSync(dir)
  const results = []
  for (const entry of entries) {
    const full = join(dir, entry)
    const stat = statSync(full)
    if (stat.isDirectory()) {
      results.push(...walkFiles(full, ext))
    } else if (entry.endsWith(ext)) {
      results.push(full)
    }
  }
  return results
}

const dashboardDir = resolve(ROOT, 'src/app/(dashboard)')
const setupDir = resolve(ROOT, 'src/app/(setup)')

const allPageFiles = [
  ...walkFiles(dashboardDir, 'page.tsx'),
  ...walkFiles(setupDir, 'page.tsx'),
  ...walkFiles(dashboardDir, 'layout.tsx'),
  ...walkFiles(setupDir, 'layout.tsx'),
]

test('no page.tsx or layout.tsx uses bare role !== \'operator\' guard without isOperatorRole', () => {
  const bareGuardPattern = /role\s*!==\s*['"]operator['"]/
  const violations = []
  for (const file of allPageFiles) {
    const src = readFileSync(file, 'utf8')
    if (bareGuardPattern.test(src)) {
      violations.push(file.replace(ROOT, ''))
    }
  }
  assert(
    violations.length === 0,
    `Found bare role !== 'operator' guards (use isOperatorRole) in:\n    ${violations.join('\n    ')}`,
  )
})

test('no page.tsx or layout.tsx redirects super_admin or admin to /admin', () => {
  const adminRedirectPattern = /redirect\(['"](\/admin)['"]\)/
  const violations = []
  for (const file of allPageFiles) {
    const src = readFileSync(file, 'utf8')
    if (adminRedirectPattern.test(src)) {
      violations.push(file.replace(ROOT, ''))
    }
  }
  assert(
    violations.length === 0,
    `Found redirect to /admin in product pages:\n    ${violations.join('\n    ')}`,
  )
})

// ---------------------------------------------------------------------------
// staff.ts: getSchoolIdForTeachingUser recognizes operator roles
// ---------------------------------------------------------------------------

console.log('\n── staff.ts operator role recognition ──')

test('staff.ts uses isOperatorRole for the operator branch in getSchoolIdForTeachingUser', () => {
  const src = readSrc('lib/staff.ts')
  assert(
    src.includes("isOperatorRole(role)"),
    'staff.ts must use isOperatorRole(role) in getSchoolIdForTeachingUser'
  )
  assert(
    !src.includes("role === 'operator'"),
    "staff.ts must not use bare role === 'operator' (use isOperatorRole)"
  )
})

test('staff.ts imports isOperatorRole from @/lib/auth/roles', () => {
  const src = readSrc('lib/staff.ts')
  assert(
    src.includes("isOperatorRole") && src.includes("@/lib/auth/roles"),
    'staff.ts must import isOperatorRole from @/lib/auth/roles'
  )
})

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

console.log(`\nTotal: ${passed + failed} | Passed: ${passed} | Failed: ${failed}`)
if (failed > 0) process.exit(1)
