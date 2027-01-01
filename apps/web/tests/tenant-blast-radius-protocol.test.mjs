import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..', '..', '..')
const AGENTS_MD = path.join(ROOT, 'AGENTS.md')
const SCRIPT = path.join(ROOT, 'scripts', 'check-tenant-blast-radius.mjs')
// import() needs a file URL: a bare Windows path such as E:\\... is read as an unknown URL scheme.
const SCRIPT_URL = pathToFileURL(SCRIPT).href

// ---------------------------------------------------------------------------
// Helpers loaded lazily (top-level await before describe() breaks test runner)
// ---------------------------------------------------------------------------
let isSharedSurface, mapFileToModule, assessBlastRadius

// ---------------------------------------------------------------------------
// AGENTS.md tests
// ---------------------------------------------------------------------------
describe('AGENTS.md — Multi-Tenant protocol', () => {
  const content = readFileSync(AGENTS_MD, 'utf8')

  it('contains the Multi-Tenant Client Isolation section heading', () => {
    assert.ok(
      content.includes('## Multi-Tenant Client Isolation & Human Approval Protocol (Blast Radius Check)'),
      'Missing section heading'
    )
  })

  it('contains briefing point 1 — Client Origin & Target Scope', () => {
    assert.ok(content.includes('Client Origin & Target Scope'), 'Missing briefing point 1')
  })

  it('contains briefing point 2 — Touched Modules & Submodules', () => {
    assert.ok(content.includes('Touched Modules & Submodules'), 'Missing briefing point 2')
  })

  it('contains briefing point 3 — Cross-Client Impact & Risk Assessment', () => {
    assert.ok(content.includes('Cross-Client Impact & Risk Assessment'), 'Missing briefing point 3')
  })

  it('contains briefing point 4 — Backward Compatibility & Isolation Strategy', () => {
    assert.ok(content.includes('Backward Compatibility & Isolation Strategy'), 'Missing briefing point 4')
  })

  it('contains the Mandatory Human Approval Gate section', () => {
    assert.ok(content.includes('Mandatory Human Approval Gate'), 'Missing Mandatory Human Approval Gate')
  })
})

// ---------------------------------------------------------------------------
// Script execution tests
// ---------------------------------------------------------------------------
describe('check-tenant-blast-radius.mjs — CLI execution', () => {
  it('exits with code 0 when given a shared layout file', () => {
    let exitCode = 0
    try {
      execFileSync('node', [SCRIPT, 'src/app/(school)/layout.tsx'], { encoding: 'utf8' })
    } catch (err) {
      exitCode = err.status ?? 1
    }
    assert.equal(exitCode, 0)
  })

  it('reports HIGH risk and shared surface for layout.tsx', () => {
    const stdout = execFileSync('node', [SCRIPT, 'src/app/(school)/layout.tsx'], { encoding: 'utf8' })
    assert.ok(stdout.includes('HIGH'), 'Expected HIGH risk rating for layout.tsx')
    assert.ok(stdout.includes('Shared surfaces touched'), 'Expected shared surfaces section')
  })

  it('exits with code 0 for a module-only file', () => {
    let exitCode = 0
    try {
      execFileSync('node', [SCRIPT, 'src/app/(school)/attendance/page.tsx'], { encoding: 'utf8' })
    } catch (err) {
      exitCode = err.status ?? 1
    }
    assert.equal(exitCode, 0)
  })

  it('reports module mapping for attendance file', () => {
    const stdout = execFileSync('node', [SCRIPT, 'src/app/(school)/attendance/page.tsx'], { encoding: 'utf8' })
    assert.ok(
      stdout.includes('attendance_presence') || stdout.includes('attendance'),
      'Expected attendance module in output'
    )
  })

  it('exits with code 0 when called with no arguments', () => {
    let exitCode = 0
    try {
      execFileSync('node', [SCRIPT], { encoding: 'utf8' })
    } catch (err) {
      exitCode = err.status ?? 1
    }
    assert.equal(exitCode, 0)
  })

  it('output contains the briefing template sections', () => {
    const stdout = execFileSync('node', [SCRIPT, 'src/lib/modules.ts'], { encoding: 'utf8' })
    assert.ok(stdout.includes('Nido (0-18 months)'), 'Expected Montessori environment impact lines')
    assert.ok(stdout.includes('Toddler (18 months-3)'))
    assert.ok(stdout.includes('Primary (3-6)'))
    assert.ok(stdout.includes('CLIENT ORIGIN & TARGET SCOPE'))
    assert.ok(stdout.includes('TOUCHED MODULES & SUBMODULES'))
    assert.ok(stdout.includes('CROSS-CLIENT IMPACT & RISK ASSESSMENT'))
    assert.ok(stdout.includes('BACKWARD COMPATIBILITY & ISOLATION STRATEGY'))
  })
})

// ---------------------------------------------------------------------------
// Helper function tests (imported inside describe so top-level await is avoided)
// ---------------------------------------------------------------------------
describe('isSharedSurface()', () => {
  before(async () => {
    const mod = await import(SCRIPT_URL)
    isSharedSurface = mod.isSharedSurface
  })

  it('flags layout.tsx as shared', () => {
    assert.ok(isSharedSurface('src/app/(school)/layout.tsx'))
    assert.ok(isSharedSurface('app/layout.jsx'))
  })

  it('flags src/lib/navigation.ts as shared', () => {
    assert.ok(isSharedSurface('src/lib/navigation.ts'))
  })

  it('flags src/lib/modules.ts as shared', () => {
    assert.ok(isSharedSurface('src/lib/modules.ts'))
  })

  it('flags supabase migration files as shared', () => {
    assert.ok(isSharedSurface('supabase/migrations/20240101_create_schools.sql'))
  })

  it('flags types/database.types.ts as shared', () => {
    assert.ok(isSharedSurface('types/database.types.ts'))
  })

  it('flags middleware.ts as shared', () => {
    assert.ok(isSharedSurface('middleware.ts'))
    assert.ok(isSharedSurface('src/middleware.ts'))
  })

  it('flags src/lib/auth.ts as shared', () => {
    assert.ok(isSharedSurface('src/lib/auth.ts'))
  })

  it('flags auth, role and route-access surfaces as shared', () => {
    assert.ok(isSharedSurface('apps/web/src/lib/auth/roles.ts'))
    assert.ok(isSharedSurface('src/lib/auth/route-guard.ts'))
    assert.ok(isSharedSurface('src/lib/role-hierarchy.ts'))
    assert.ok(isSharedSurface('apps/web/src/proxy.ts'))
    assert.ok(isSharedSurface('src/lib/screen-capabilities.ts'))
  })

  it('flags next.config and removed-route redirects as shared', () => {
    assert.ok(isSharedSurface('apps/web/next.config.ts'))
    assert.ok(isSharedSurface('next.config.mjs'))
    assert.ok(isSharedSurface('apps/web/src/lib/removed-routes.ts'))
  })

  it('does NOT flag isolated module screens as shared', () => {
    assert.equal(isSharedSurface('src/app/(school)/attendance/page.tsx'), false)
    assert.equal(isSharedSurface('src/app/(dashboard)/montessori/page.tsx'), false)
    assert.equal(isSharedSurface('src/components/attendance/AttendanceRow.tsx'), false)
  })
})

describe('mapFileToModule()', () => {
  before(async () => {
    const mod = await import(SCRIPT_URL)
    mapFileToModule = mod.mapFileToModule
  })

  it('maps attendance files correctly', () => {
    const result = mapFileToModule('src/app/(school)/attendance/page.tsx')
    assert.ok(result, 'Expected a module match')
    assert.equal(result.module, 'attendance_presence')
    assert.equal(result.domain, 'operations')
    assert.equal(result.legacy, 'attendance')
  })

  it('maps billing files correctly', () => {
    const result = mapFileToModule('src/app/(school)/billing/invoices/page.tsx')
    assert.ok(result, 'Expected a module match')
    assert.equal(result.module, 'tuition_billing')
    assert.equal(result.domain, 'finance')
  })

  it('maps Montessori records files correctly', () => {
    const result = mapFileToModule('src/app/(dashboard)/montessori/page.tsx')
    assert.ok(result, 'Expected a module match')
    assert.equal(result.module, 'curriculum_pedagogy')
    assert.equal(result.domain, 'academics')
    assert.equal(result.legacy, 'curriculum')
  })

  it('maps class / environment roster files correctly', () => {
    const result = mapFileToModule('src/app/(dashboard)/classes/page.tsx')
    assert.ok(result, 'Expected a module match')
    assert.equal(result.module, 'classes_cohorts')
    assert.equal(result.legacy, 'scheduling')
  })

  it('maps daily-care files correctly', () => {
    const result = mapFileToModule('src/app/(school)/daily-care/page.tsx')
    assert.ok(result, 'Expected a module match')
    assert.equal(result.module, 'daily_care_logs')
  })

  it('maps messaging/communication files correctly', () => {
    const result = mapFileToModule('src/app/(school)/messaging/page.tsx')
    assert.ok(result, 'Expected a module match')
    assert.equal(result.module, 'messaging_announcements')
  })

  it('maps forms files correctly', () => {
    const result = mapFileToModule('src/app/(school)/forms/waivers/page.tsx')
    assert.ok(result, 'Expected a module match')
    assert.equal(result.module, 'forms_waivers')
    assert.equal(result.domain, 'admissions')
  })

  it('maps childcare subsidy / voucher files correctly', () => {
    const result = mapFileToModule('src/app/(dashboard)/vouchers/page.tsx')
    assert.ok(result, 'Expected a module match')
    assert.equal(result.module, 'vouchers_esa')
    assert.equal(result.domain, 'finance')
  })

  it('returns null for unrecognised files', () => {
    const result = mapFileToModule('some/random/unrelated/file.ts')
    assert.equal(result, null)
  })
})

describe('assessBlastRadius()', () => {
  before(async () => {
    const mod = await import(SCRIPT_URL)
    assessBlastRadius = mod.assessBlastRadius
  })

  it('rates HIGH when a shared surface is included', () => {
    const result = assessBlastRadius(['src/app/layout.tsx', 'src/app/(school)/attendance/page.tsx'])
    assert.equal(result.riskRating, 'HIGH')
    assert.ok(result.sharedFiles.length > 0)
  })

  it('rates MEDIUM when multiple modules are touched without shared surfaces', () => {
    const result = assessBlastRadius([
      'src/app/(school)/attendance/page.tsx',
      'src/app/(school)/billing/page.tsx',
    ])
    assert.equal(result.riskRating, 'MEDIUM')
    assert.equal(result.sharedFiles.length, 0)
  })

  it('rates LOW for a single isolated module file', () => {
    const result = assessBlastRadius(['src/app/(school)/attendance/page.tsx'])
    assert.equal(result.riskRating, 'LOW')
  })

  it('returns empty arrays for empty input', () => {
    const result = assessBlastRadius([])
    assert.equal(result.files.length, 0)
    assert.equal(result.sharedFiles.length, 0)
    assert.equal(result.moduleHits.length, 0)
    assert.equal(result.riskRating, 'LOW')
  })
})
