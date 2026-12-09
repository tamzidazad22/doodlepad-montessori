import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

const health = loadTypescript(file('src/lib/admin-school-health.ts'))
const impersonation = loadTypescript(file('src/lib/support-impersonation.ts'))

test('calculateSchoolMrr sums only paid invoices in the last 30 days and formats as USD currency', () => {
  const now = new Date('2026-11-14T12:00:00Z')

  const invoices = [
    // Paid 5 days ago (in window)
    {
      school_id: 'school-1',
      amount: 1500,
      status: 'paid',
      paid_at: '2026-11-09T10:00:00Z',
    },
    // Paid 25 days ago (in window)
    {
      school_id: 'school-1',
      amount: 1250,
      status: 'paid',
      paid_at: '2026-10-20T10:00:00Z',
    },
    // Paid 40 days ago (outside 30-day window)
    {
      school_id: 'school-1',
      amount: 3000,
      status: 'paid',
      paid_at: '2026-10-01T10:00:00Z',
    },
    // Sent/unpaid (not paid)
    {
      school_id: 'school-1',
      amount: 2000,
      status: 'sent',
      paid_at: null,
    },
    // Void
    {
      school_id: 'school-1',
      amount: 500,
      status: 'void',
      paid_at: '2026-11-10T10:00:00Z',
    },
    // Paid invoice belonging to a different school
    {
      school_id: 'school-2',
      amount: 4500,
      status: 'paid',
      paid_at: '2026-11-10T10:00:00Z',
    },
  ]

  const result1 = health.calculateSchoolMrr(invoices, 'school-1', now)
  assert.equal(result1.mrrAmount, 2750)
  assert.equal(result1.mrr, '$2,750')

  const result2 = health.calculateSchoolMrr(invoices, 'school-2', now)
  assert.equal(result2.mrrAmount, 4500)
  assert.equal(result2.mrr, '$4,500')

  const result3 = health.calculateSchoolMrr(invoices, 'school-empty', now)
  assert.equal(result3.mrrAmount, 0)
  assert.equal(result3.mrr, '$0')
})

test('calculateOverdueInvoices counts sent invoices with due dates prior to now', () => {
  const now = new Date('2026-11-14T12:00:00Z')

  const invoices = [
    // Overdue: sent and due yesterday
    {
      school_id: 'school-1',
      status: 'sent',
      due_date: '2026-11-13',
    },
    // Overdue: sent and due 10 days ago
    {
      school_id: 'school-1',
      status: 'sent',
      due_date: '2026-11-04',
    },
    // Not overdue: sent and due tomorrow
    {
      school_id: 'school-1',
      status: 'sent',
      due_date: '2026-11-15',
    },
    // Not overdue: paid even if due_date was in the past
    {
      school_id: 'school-1',
      status: 'paid',
      due_date: '2026-11-01',
    },
    // Not overdue: draft
    {
      school_id: 'school-1',
      status: 'draft',
      due_date: '2026-11-01',
    },
    // Different school
    {
      school_id: 'school-2',
      status: 'sent',
      due_date: '2026-11-02',
    },
  ]

  const count1 = health.calculateOverdueInvoices(invoices, 'school-1', now)
  assert.equal(count1, 2)

  const count2 = health.calculateOverdueInvoices(invoices, 'school-2', now)
  assert.equal(count2, 1)

  const countZero = health.calculateOverdueInvoices(invoices, 'school-empty', now)
  assert.equal(countZero, 0)
})

test('calculateLastActivityAt returns latest timestamp between feed and attendance', () => {
  const feedItems = [
    { school_id: 'school-1', created_at: '2026-11-10T09:00:00Z' },
    { school_id: 'school-1', timestamp: '2026-11-12T14:30:00Z' },
    { school_id: 'school-2', timestamp: '2026-11-14T16:00:00Z' },
  ]

  const attendanceItems = [
    { school_id: 'school-1', date: '2026-11-13' },
    { school_id: 'school-1', created_at: '2026-11-11T08:15:00Z' },
  ]

  const lastActivity1 = health.calculateLastActivityAt({
    feedItems,
    attendanceItems,
    schoolId: 'school-1',
  })
  // Nov 13 attendance record (12:00 UTC) is newer than Nov 12 feed item
  assert.ok(lastActivity1)
  assert.equal(new Date(lastActivity1).toISOString(), '2026-11-13T12:00:00.000Z')

  const lastActivity2 = health.calculateLastActivityAt({
    feedItems,
    attendanceItems,
    schoolId: 'school-2',
  })
  assert.equal(lastActivity2, '2026-11-14T16:00:00.000Z')

  const lastActivityEmpty = health.calculateLastActivityAt({
    feedItems,
    attendanceItems,
    schoolId: 'school-3',
  })
  assert.equal(lastActivityEmpty, null)
})

test('support impersonation cookie serialization and audit logging work end-to-end', () => {
  impersonation.clearImpersonationAuditLogs()

  const cookieData = {
    schoolId: 'sch_oak_grove_123',
    schoolName: 'Oak Grove Microschool',
    adminId: 'admin_tamzid',
    adminEmail: 'tamzidazad1@gmail.com',
    impersonatedAt: '2026-11-14T12:00:00.000Z',
  }

  const rawCookie = impersonation.createImpersonationCookieValue(cookieData)
  assert.ok(typeof rawCookie === 'string')

  const parsed = impersonation.parseImpersonationCookie(rawCookie)
  assert.deepEqual(parsed, cookieData)

  // Invalid cookie handling
  assert.equal(impersonation.parseImpersonationCookie(''), null)
  assert.equal(impersonation.parseImpersonationCookie('{ invalid json'), null)
  assert.equal(impersonation.parseImpersonationCookie('{}'), null)

  // Audit event logging
  const event = impersonation.logImpersonationAudit({
    action: 'start',
    adminId: cookieData.adminId,
    adminEmail: cookieData.adminEmail,
    schoolId: cookieData.schoolId,
    schoolName: cookieData.schoolName,
    timestamp: '2026-11-14T12:00:00.000Z',
  })

  assert.ok(event.id.startsWith('audit-'))
  assert.equal(event.action, 'start')
  assert.equal(event.schoolName, 'Oak Grove Microschool')

  const logs = impersonation.getImpersonationAuditLogs()
  assert.equal(logs.length, 1)
  assert.equal(logs[0].id, event.id)

  // Log stop action
  impersonation.logImpersonationAudit({
    action: 'stop',
    adminId: cookieData.adminId,
    adminEmail: cookieData.adminEmail,
    schoolId: cookieData.schoolId,
    schoolName: cookieData.schoolName,
    timestamp: '2026-11-14T12:30:00.000Z',
  })

  const updatedLogs = impersonation.getImpersonationAuditLogs()
  assert.equal(updatedLogs.length, 2)
  assert.equal(updatedLogs[0].action, 'stop')
})

test('admin schools route queries invoices, feed, and attendance to enrich health metrics', () => {
  const routeSource = readSource('src/app/api/admin/schools/route.ts')

  assert.ok(
    routeSource.includes("from('invoices')"),
    'route.ts must query invoices for MRR and overdue metrics',
  )
  assert.ok(
    routeSource.includes('calculateSchoolMrr'),
    'route.ts must call calculateSchoolMrr',
  )
  assert.ok(
    routeSource.includes('calculateOverdueInvoices'),
    'route.ts must call calculateOverdueInvoices',
  )
  assert.ok(
    routeSource.includes('calculateLastActivityAt'),
    'route.ts must call calculateLastActivityAt',
  )
  assert.ok(
    routeSource.includes('mrr,') || routeSource.includes('mrr:'),
    'route.ts must return mrr in enriched schools payload',
  )
  assert.ok(
    routeSource.includes('overdueInvoices,') || routeSource.includes('overdueInvoices:'),
    'route.ts must return overdueInvoices in enriched schools payload',
  )
  assert.ok(
    routeSource.includes('lastActivityAt,') || routeSource.includes('lastActivityAt:'),
    'route.ts must return lastActivityAt in enriched schools payload',
  )
})

test('admin impersonate route implements audited POST and DELETE with requirePlatformAdmin', () => {
  const routeSource = readSource('src/app/api/admin/impersonate/route.ts')

  assert.ok(
    routeSource.includes('export async function POST'),
    'impersonate route must export POST handler',
  )
  assert.ok(
    routeSource.includes('export async function DELETE'),
    'impersonate route must export DELETE handler',
  )
  assert.ok(
    routeSource.includes('requirePlatformAdmin()'),
    'impersonate route must enforce requirePlatformAdmin',
  )
  assert.ok(
    routeSource.includes('SUPPORT_IMPERSONATION_COOKIE'),
    'impersonate route must use SUPPORT_IMPERSONATION_COOKIE',
  )
  assert.ok(
    routeSource.includes('logImpersonationAudit'),
    'impersonate route must record audit logs',
  )
  assert.ok(
    routeSource.includes('httpOnly: true'),
    'impersonate cookie must be HTTP-only',
  )
})

test('admin schools page displays health grid, overdue badge, and View as Operator action', () => {
  const pageSource = readSource('src/app/admin/schools/page.tsx')

  // Health metrics display
  assert.ok(
    pageSource.includes('s.activeStudents'),
    'Page must display active students',
  )
  assert.ok(
    pageSource.includes('s.families'),
    'Page must display families count',
  )
  assert.ok(
    !pageSource.includes('{s.mrr'),
    'Page must not display MRR in school row',
  )
  assert.ok(
    pageSource.includes('s.overdueInvoices'),
    'Page must reference overdueInvoices count',
  )
  assert.ok(
    pageSource.includes('Overdue'),
    'Page must display Overdue badge',
  )

  // "View as Operator" action button
  assert.ok(
    pageSource.includes('View as Operator'),
    'Page must contain "View as Operator" action button',
  )
  assert.ok(
    pageSource.includes('handleViewAsOperator'),
    'Page must bind action to handleViewAsOperator',
  )
  assert.ok(
    pageSource.includes('/api/admin/impersonate'),
    'Page must call /api/admin/impersonate endpoint',
  )

  // Verify icon usage: Building2 or ExternalLink, zero sparkles
  assert.ok(
    pageSource.includes('Building2'),
    'View as Operator button must use Building2 icon',
  )
  assert.equal(
    /Sparkles|Sparkle|Wand2|Wand|✨/.test(pageSource),
    false,
    'Page must strictly contain zero sparkles or wands',
  )
})

test('support impersonation banner displays operator support mode and provides exit action', () => {
  const bannerSource = readSource('src/components/admin/SupportImpersonationBanner.tsx')

  assert.ok(
    bannerSource.includes('Viewing as Operator for'),
    'Banner must state "Viewing as Operator for"',
  )
  assert.ok(
    bannerSource.includes('(Platform Support Mode)'),
    'Banner must state "(Platform Support Mode)"',
  )
  assert.ok(
    bannerSource.includes('Exit Support View'),
    'Banner must provide "Exit Support View" button',
  )
  assert.ok(
    bannerSource.includes("fetch('/api/admin/impersonate'"),
    'Banner exit button must call DELETE /api/admin/impersonate',
  )
  assert.ok(
    bannerSource.includes('bg-amber-500'),
    'Banner must use high-visibility amber styling',
  )
})

test('dashboard layout integrates support impersonation banner', () => {
  const layoutSource = readSource('src/app/(dashboard)/layout.tsx')

  assert.ok(
    layoutSource.includes('getSupportImpersonation'),
    'Dashboard layout must check getSupportImpersonation()',
  )
  assert.ok(
    layoutSource.includes('<SupportImpersonationBanner'),
    'Dashboard layout must render SupportImpersonationBanner',
  )
})
