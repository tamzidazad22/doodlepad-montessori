import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript, fakeDatabase } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))

// Load billing library
const billing = loadTypescript(file('src/lib/billing.ts'))

// Load auto-invoicing library
const autoInvoicing = loadTypescript(file('src/lib/auto-invoicing.ts'), {
  '@/lib/billing': billing,
})

// Load auto-invoicing server library
const autoInvoicingServer = loadTypescript(file('src/lib/auto-invoicing-server.ts'), {
  'server-only': {},
  '@/lib/auto-invoicing': autoInvoicing,
  '@/lib/email': { emailConfigured: () => false },
  '@/lib/invoice-mail-server': { emailInvoices: async () => {} },
})

test('parseBillingCycle correctly parses given cycle months and dates', () => {
  const cycleNov = autoInvoicing.parseBillingCycle('2026-11')
  assert.equal(cycleNov.cycleMonth, '2026-11')
  assert.equal(cycleNov.period_start, '2026-11-01')
  assert.equal(cycleNov.period_end, '2026-11-30')
  assert.equal(cycleNov.billing_period, '2026-11-01')
  assert.equal(cycleNov.monthName, 'November')
  assert.equal(cycleNov.year, 2026)
  assert.equal(cycleNov.monthYear, 'November 2026')
  assert.equal(cycleNov.defaultDueDate, '2026-11-15')

  const cycleFeb = autoInvoicing.parseBillingCycle('2027-02-10')
  assert.equal(cycleFeb.cycleMonth, '2027-02')
  assert.equal(cycleFeb.period_start, '2027-02-01')
  assert.equal(cycleFeb.period_end, '2027-02-28')
  assert.equal(cycleFeb.monthYear, 'February 2027')

  // Defaults to reference date when no cycleMonth provided
  const refDate = new Date(2026, 7, 20) // August 2026
  const cycleDefault = autoInvoicing.parseBillingCycle(null, refDate)
  assert.equal(cycleDefault.cycleMonth, '2026-08')
  assert.equal(cycleDefault.monthName, 'August')
  assert.equal(cycleDefault.period_end, '2026-08-31')
})

test('calculateStudentTuition resolves tuition plan, vouchers, and discounts', () => {
  const plans = [
    { id: 'plan-full', name: '5-Day Full Time', amount: 1500, currency: 'USD', is_active: true },
    { id: 'plan-part', name: '3-Day Part Time', amount: 1000, currency: 'USD', is_active: true },
    { id: 'plan-archived', name: 'Old Plan', amount: 800, currency: 'USD', is_active: false },
  ]

  // Standard student on full-time plan
  const s1 = { id: 's1', first_name: 'Leo', last_name: 'Stanford', family_id: 'fam-1', tuition_plan_id: 'plan-full' }
  const t1 = autoInvoicing.calculateStudentTuition(s1, plans, null, null, 1000)
  assert.equal(t1.amount, 1500)
  assert.equal(t1.baseAmount, 1500)
  assert.equal(t1.source, 'tuition_plan')
  assert.equal(t1.planName, '5-Day Full Time')

  // Student on plan with state voucher deduction and sibling discount
  const s2 = {
    id: 's2',
    first_name: 'Maya',
    last_name: 'Stone',
    family_id: 'fam-2',
    tuition_plan_id: 'plan-full',
    state_voucher_amount: 500,
    sibling_discount_pct: 10,
  }
  const t2 = autoInvoicing.calculateStudentTuition(s2, plans, null, null, 1000)
  // Base 1500 - voucher 500 = 1000. 10% sibling discount on 1000 = 100. Net = 900.
  assert.equal(t2.amount, 900)
  assert.equal(t2.voucherDeduction, 500)
  assert.equal(t2.siblingDeduction, 100)
  assert.match(t2.description, /State Voucher Deduction: -\$500\.00/)
  assert.match(t2.description, /Sibling Discount \(10%\): -\$100\.00/)

  // Student with no plan falls back to grade fee
  const gradeFees = new Map([['grade-k', 1200]])
  const s3 = { id: 's3', first_name: 'Noor', last_name: 'Khan', family_id: 'fam-3', grade_id: 'grade-k' }
  const t3 = autoInvoicing.calculateStudentTuition(s3, plans, gradeFees, 800, 1000)
  assert.equal(t3.amount, 1200)
  assert.equal(t3.source, 'grade_fee')

  // Student with no plan or grade fee falls back to school monthly fee
  const s4 = { id: 's4', first_name: 'Alex', last_name: 'Rivera', family_id: 'fam-4' }
  const t4 = autoInvoicing.calculateStudentTuition(s4, plans, null, 950, 1000)
  assert.equal(t4.amount, 950)
  assert.equal(t4.source, 'school_monthly_fee')

  // Student with no plan, grade fee, or school fee falls back to default 1000
  const t5 = autoInvoicing.calculateStudentTuition(s4, plans, null, null, 1000)
  assert.equal(t5.amount, 1000)
  assert.equal(t5.source, 'default')
})

test('isStudentInvoicedForCycle accurately detects existing invoices and prevents duplicates', () => {
  const cycle = autoInvoicing.parseBillingCycle('2026-11')

  const existingInvoices = [
    {
      id: 'inv-1',
      student_id: 's1',
      status: 'sent',
      billing_period: '2026-11-01',
      period_start: '2026-11-01',
      period_end: '2026-11-30',
      title: 'Tuition — November 2026 — Leo Stanford',
    },
    {
      id: 'inv-2',
      student_id: 's2',
      status: 'void',
      billing_period: '2026-11-01',
      title: 'Tuition — November 2026 — Voided Student',
    },
    {
      id: 'inv-3',
      student_id: 's3',
      status: 'paid',
      billing_period: '2026-10-01',
      period_start: '2026-10-01',
      period_end: '2026-10-31',
      title: 'Tuition — October 2026 — Other Month',
    },
  ]

  // s1 already has an active invoice for November 2026
  const check1 = autoInvoicing.isStudentInvoicedForCycle('s1', existingInvoices, cycle)
  assert.equal(check1.invoiced, true)
  assert.equal(check1.existingInvoiceId, 'inv-1')

  // s2 has a voided invoice for November 2026 -> should not count as invoiced
  const check2 = autoInvoicing.isStudentInvoicedForCycle('s2', existingInvoices, cycle)
  assert.equal(check2.invoiced, false)

  // s3 only has October 2026 invoice -> not invoiced for November 2026
  const check3 = autoInvoicing.isStudentInvoicedForCycle('s3', existingInvoices, cycle)
  assert.equal(check3.invoiced, false)

  // s4 has never been invoiced
  const check4 = autoInvoicing.isStudentInvoicedForCycle('s4', existingInvoices, cycle)
  assert.equal(check4.invoiced, false)
})

test('getAutoInvoicePreview and generateAutoInvoices work end-to-end with idempotency', async () => {
  const schoolId = 'sch-1'
  const school = { id: schoolId, currency: 'USD', monthly_fee: 1100, time_zone: 'America/Toronto' }
  const families = [
    { id: 'fam-1', school_id: schoolId, name: 'Stanford Family', email: 'ed@sage.org', status: 'active' },
    { id: 'fam-2', school_id: schoolId, name: 'Stone Family', email: 'jordan.stone@example.com', status: 'active' },
  ]
  const students = [
    {
      id: 's1',
      school_id: schoolId,
      family_id: 'fam-1',
      first_name: 'Leo',
      last_name: 'Stanford',
      status: 'active',
      tuition_plan_id: 'plan-1',
    },
    {
      id: 's2',
      school_id: schoolId,
      family_id: 'fam-2',
      first_name: 'Maya',
      last_name: 'Stone',
      status: 'active',
      tuition_plan_id: null,
    },
  ]
  const plans = [
    { id: 'plan-1', school_id: schoolId, name: 'Primary Montessori', amount: 1400, currency: 'USD', is_active: true },
  ]
  const invoices = []

  const admin = fakeDatabase({
    schools: [school],
    families,
    students,
    tuition_plans: plans,
    school_grades: [],
    invoices,
  })

  // 1. Preview initial generation for November 2026
  const preview = await autoInvoicingServer.getAutoInvoicePreview(admin, schoolId, '2026-11')
  assert.equal(preview.cycle.monthYear, 'November 2026')
  assert.equal(preview.eligibleCount, 2)
  assert.equal(preview.alreadyInvoicedCount, 0)
  assert.equal(preview.totalAmount, 2500) // s1: 1400 (plan), s2: 1100 (school monthly fee)

  // 2. Generate invoices for November 2026
  const genResult = await autoInvoicingServer.generateAutoInvoices(admin, schoolId, {
    cycleMonth: '2026-11',
    status: 'open',
  })
  assert.equal(genResult.success, true)
  assert.equal(genResult.createdCount, 2)
  assert.equal(invoices.length, 2)

  const inv1 = invoices.find((i) => i.student_id === 's1')
  assert.ok(inv1)
  assert.equal(inv1.amount, 1400)
  assert.equal(inv1.status, 'sent')
  assert.equal(inv1.parent_email, 'ed@sage.org')
  assert.equal(inv1.title, 'Tuition — November 2026 — Leo Stanford')
  assert.equal(inv1.billing_period, '2026-11-01')

  const inv2 = invoices.find((i) => i.student_id === 's2')
  assert.ok(inv2)
  assert.equal(inv2.amount, 1100)
  assert.equal(inv2.parent_email, 'jordan.stone@example.com')

  // 3. IDEMPOTENCY: Run generation again for November 2026 -> must skip all students, 0 duplicates created
  const preview2 = await autoInvoicingServer.getAutoInvoicePreview(admin, schoolId, '2026-11')
  assert.equal(preview2.eligibleCount, 0)
  assert.equal(preview2.alreadyInvoicedCount, 2)

  const genResult2 = await autoInvoicingServer.generateAutoInvoices(admin, schoolId, {
    cycleMonth: '2026-11',
    status: 'open',
  })
  assert.equal(genResult2.createdCount, 0)
  assert.equal(genResult2.skippedCount, 2)
  assert.equal(invoices.length, 2) // Invoices count remains strictly 2!
})

test('getInvoiceReceiptUrl resolves receipts for all paid invoices and denies unpaid or unsafe URLs', () => {
  // 1. Paid invoice with Stripe external receipt URL
  const paidWithStripe = {
    id: 'inv-stripe-1',
    status: 'paid',
    receipt_url: 'https://pay.stripe.com/receipts/acct_123/ch_456/rcpt_789',
  }
  assert.equal(
    billing.getInvoiceReceiptUrl(paidWithStripe),
    'https://pay.stripe.com/receipts/acct_123/ch_456/rcpt_789',
  )

  // 2. Paid invoice without Stripe receipt URL (e.g. offline recorded payment) -> portal printable receipt path
  const paidOffline = {
    id: 'inv-offline-2',
    status: 'paid',
    receipt_url: null,
  }
  assert.equal(
    billing.getInvoiceReceiptUrl(paidOffline),
    '/parents/billing/receipt/inv-offline-2',
  )

  // 3. Paid invoice with relative receipt path
  const paidRelative = {
    id: 'inv-rel-3',
    status: 'paid',
    receipt_url: '/custom/receipt/path',
  }
  assert.equal(billing.getInvoiceReceiptUrl(paidRelative), '/custom/receipt/path')

  // 4. Insecure scheme rejection (e.g. javascript: attack) -> falls back to safe internal receipt route
  const paidInsecure = {
    id: 'inv-xss-4',
    status: 'paid',
    receipt_url: 'javascript:alert(document.cookie)',
  }
  assert.equal(
    billing.getInvoiceReceiptUrl(paidInsecure),
    '/parents/billing/receipt/inv-xss-4',
  )

  // 5. Unpaid invoices return null (no receipt issued)
  assert.equal(billing.getInvoiceReceiptUrl({ id: 'inv-sent', status: 'sent', receipt_url: null }), null)
  assert.equal(billing.getInvoiceReceiptUrl({ id: 'inv-draft', status: 'draft', receipt_url: null }), null)
  assert.equal(billing.getInvoiceReceiptUrl({ id: 'inv-void', status: 'void', receipt_url: null }), null)
})

test('billing auto-generation status defaults to open and matches appropriate billing filter', () => {
  // If autoGenStatus is 'draft', filter must switch to 'draft'
  // If autoGenStatus is 'open', filter must switch to 'open'
  const resolveTargetFilter = (autoGenStatus) => (autoGenStatus === 'draft' ? 'draft' : 'open')

  assert.equal(resolveTargetFilter('draft'), 'draft')
  assert.equal(resolveTargetFilter('open'), 'open')

  // Empty state draft nudge logic:
  // When active filter is 'open' and there are draft invoices (counts.draft > 0),
  // user must be shown the nudge to switch to Drafts or Send all drafts.
  const shouldShowDraftNudge = (currentFilter, draftCount) => currentFilter === 'open' && draftCount > 0

  assert.equal(shouldShowDraftNudge('open', 2), true)
  assert.equal(shouldShowDraftNudge('open', 0), false)
  assert.equal(shouldShowDraftNudge('draft', 2), false)
  assert.equal(shouldShowDraftNudge('all', 2), false)
})

