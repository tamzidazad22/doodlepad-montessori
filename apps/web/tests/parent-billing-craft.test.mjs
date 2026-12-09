import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const billing = loadTypescript(file('src/lib/billing.ts'))

const today = '2026-11-14'

test('classifyInvoiceCategory categorizes tuition, materials, and field trips accurately', () => {
  // Tuition category
  assert.equal(
    billing.classifyInvoiceCategory({ title: 'Fall 2026 Tuition', description: 'Semester tuition fees' }),
    'Tuition',
  )
  assert.equal(
    billing.classifyInvoiceCategory({ title: 'Monthly Tuition - Grade 3', description: null }),
    'Tuition',
  )
  assert.equal(
    billing.classifyInvoiceCategory({ title: 'TERM 2 TUITION INSTALLMENT', description: '' }),
    'Tuition',
  )

  // Materials / Activity category
  assert.equal(
    billing.classifyInvoiceCategory({
      title: 'Lab & Science Materials Fee',
      description: 'Covers microscope slides, safety goggles, and experiment kits',
    }),
    'Materials/Activity',
  )
  assert.equal(
    billing.classifyInvoiceCategory({
      title: 'Art Supplies Kit',
      description: 'Canvas, acrylics, and sketchbooks for visual arts term',
    }),
    'Materials/Activity',
  )
  assert.equal(
    billing.classifyInvoiceCategory({
      title: 'Spring Activity Fee',
      description: 'Curriculum workbooks and robotics supplies',
    }),
    'Materials/Activity',
  )

  // Field Trip category
  assert.equal(
    billing.classifyInvoiceCategory({
      title: 'Science Center Field Trip',
      description: 'Bus transit and planetarium exhibit ticket',
    }),
    'Field Trip',
  )
  assert.equal(
    billing.classifyInvoiceCategory({
      title: 'Annual Nature Center Excursion',
      description: 'Outdoor survival workshop and camping admission',
    }),
    'Field Trip',
  )
  assert.equal(
    billing.classifyInvoiceCategory({
      title: 'Metro Zoo Trip',
      description: 'Guided biology outing',
    }),
    'Field Trip',
  )

  // Default fallback to Tuition
  assert.equal(
    billing.classifyInvoiceCategory({ title: 'General Microschool Fee', description: null }),
    'Tuition',
  )
  assert.equal(billing.classifyInvoiceCategory({ title: null, description: null }), 'Tuition')
})

test('calculateOverdueDays and calculateDaysUntilDue compute day counts accurately', () => {
  // 5 days overdue (due 2026-11-09 relative to 2026-11-14)
  assert.equal(
    billing.calculateOverdueDays({ status: 'sent', due_date: '2026-11-09' }, today),
    5,
  )

  // 1 day overdue (due yesterday 2026-11-13)
  assert.equal(
    billing.calculateOverdueDays({ status: 'sent', due_date: '2026-11-13' }, today),
    1,
  )

  // Due today (2026-11-14) -> 0 days overdue
  assert.equal(
    billing.calculateOverdueDays({ status: 'sent', due_date: '2026-11-14' }, today),
    0,
  )

  // Due in the future (2026-11-20) -> 0 days overdue
  assert.equal(
    billing.calculateOverdueDays({ status: 'sent', due_date: '2026-11-20' }, today),
    0,
  )

  // Days until due for future invoice (2026-11-20 relative to 2026-11-14 = 6 days)
  assert.equal(
    billing.calculateDaysUntilDue({ due_date: '2026-11-20' }, today),
    6,
  )

  // Days until due for invoice due today or past -> 0
  assert.equal(billing.calculateDaysUntilDue({ due_date: '2026-11-14' }, today), 0)
  assert.equal(billing.calculateDaysUntilDue({ due_date: '2026-11-01' }, today), 0)

  // Paid invoice is never overdue regardless of past due date
  assert.equal(
    billing.calculateOverdueDays({ status: 'paid', due_date: '2026-10-01' }, today),
    0,
  )

  // Draft or void invoice is never overdue
  assert.equal(
    billing.calculateOverdueDays({ status: 'draft', due_date: '2026-10-01' }, today),
    0,
  )
  assert.equal(
    billing.calculateOverdueDays({ status: 'void', due_date: '2026-10-01' }, today),
    0,
  )

  // Null due date is never overdue
  assert.equal(
    billing.calculateOverdueDays({ status: 'sent', due_date: null }, today),
    0,
  )
})

test('getInvoiceDueStatus produces proper metadata and pill copy', () => {
  // Paid status
  const paidStatus = billing.getInvoiceDueStatus({ status: 'paid', due_date: '2026-10-01' }, today)
  assert.equal(paidStatus.variant, 'paid')
  assert.equal(paidStatus.badgeText, 'Paid')
  assert.equal(paidStatus.overdueDays, 0)

  // Overdue status
  const overdueStatus = billing.getInvoiceDueStatus(
    { status: 'sent', due_date: '2026-11-10' },
    today,
  )
  assert.equal(overdueStatus.variant, 'overdue')
  assert.equal(overdueStatus.badgeText, 'Overdue (4 days)')
  assert.equal(overdueStatus.overdueDays, 4)

  // Due in X days status
  const futureStatus = billing.getInvoiceDueStatus(
    { status: 'sent', due_date: '2026-11-17' },
    today,
  )
  assert.equal(futureStatus.variant, 'due')
  assert.equal(futureStatus.badgeText, 'Due in 3 days')
  assert.equal(futureStatus.daysUntilDue, 3)

  // Due today status
  const todayStatus = billing.getInvoiceDueStatus(
    { status: 'sent', due_date: '2026-11-14' },
    today,
  )
  assert.equal(todayStatus.variant, 'due')
  assert.equal(todayStatus.badgeText, 'Due today')

  // No due date status
  const noDueDateStatus = billing.getInvoiceDueStatus(
    { status: 'sent', due_date: null },
    today,
  )
  assert.equal(noDueDateStatus.variant, 'neutral')
  assert.equal(noDueDateStatus.badgeText, 'No due date')
})

test('getInvoiceReceiptUrl resolves external Stripe URLs and generates printable paths for paid invoices', () => {
  // External Stripe receipt URL
  const stripeReceipt = billing.getInvoiceReceiptUrl({
    id: 'inv_101',
    status: 'paid',
    receipt_url: 'https://pay.stripe.com/receipts/acct_123/ch_456',
  })
  assert.equal(stripeReceipt, 'https://pay.stripe.com/receipts/acct_123/ch_456')

  // Paid invoice without external receipt_url generates internal printable receipt URL
  const internalReceipt = billing.getInvoiceReceiptUrl({
    id: 'inv_202',
    status: 'paid',
    receipt_url: null,
  })
  assert.equal(internalReceipt, '/parents/billing/receipt/inv_202')

  // Unpaid invoices (sent, draft, void) have no receipt URL
  assert.equal(
    billing.getInvoiceReceiptUrl({ id: 'inv_303', status: 'sent', receipt_url: null }),
    null,
  )
  assert.equal(
    billing.getInvoiceReceiptUrl({ id: 'inv_404', status: 'draft', receipt_url: null }),
    null,
  )
  assert.equal(
    billing.getInvoiceReceiptUrl({ id: 'inv_505', status: 'void', receipt_url: null }),
    null,
  )

  // Insecure schemes are safely ignored and fallback to internal receipt route
  const sanitized = billing.getInvoiceReceiptUrl({
    id: 'inv_606',
    status: 'paid',
    receipt_url: 'javascript:alert(1)',
  })
  assert.equal(sanitized, '/parents/billing/receipt/inv_606')
})

test('ParentBilling component implements craftsmanship, 1-tap checkout, and printable receipts', () => {
  const componentSource = fs.readFileSync(
    file('src/app/(dashboard)/parents/billing/ParentBilling.tsx'),
    'utf-8',
  )

  // 1. Brand craftsmanship & cards
  assert.ok(
    componentSource.includes('rounded-[13px]'),
    'Parent billing cards must use rounded-[13px] brand shape',
  )

  // 2. Category badge and itemized metadata
  assert.ok(
    componentSource.includes('classifyInvoiceCategory'),
    'Parent billing must classify invoices by category (Tuition, Materials/Activity, Field Trip)',
  )
  assert.ok(
    componentSource.includes('getInvoiceDueStatus'),
    'Parent billing must compute due and overdue status badges',
  )

  // 3. Student attribution pill
  assert.ok(
    componentSource.includes('studentName') && componentSource.includes('invoice.students'),
    'Parent billing cards must include exact student name attribution pill',
  )

  // 4. Modernized 1-Tap Checkout Experience
  assert.ok(
    componentSource.includes('Pay online'),
    'Must include Pay online CTA',
  )
  assert.ok(
    componentSource.includes('VISA') &&
      componentSource.includes('Mastercard') &&
      componentSource.includes('Apple Pay'),
    'Pay online button must feature card and mobile wallet indicators (Visa, Mastercard, Apple Pay)',
  )
  assert.ok(
    componentSource.includes('Connecting to secure checkout…'),
    'Pay button must display instant connecting loading state to eliminate double-clicks',
  )
  assert.ok(
    componentSource.includes('disabled={paying !== null}'),
    'Pay button must be disabled when checkout is launching to prevent double-clicks',
  )

  // 5. Printable Receipt & History View
  assert.ok(
    componentSource.includes('Receipt'),
    'Paid invoices must include clean Receipt button',
  )
  assert.ok(
    componentSource.includes('View Receipt / Tax Statement'),
    'Paid invoices must include View Receipt / Tax Statement button',
  )
  assert.ok(
    componentSource.includes('selectedReceipt') && componentSource.includes('window.print()'),
    'Receipt viewer must allow parents to view/print receipt or download PDF via window.print()',
  )

  // 6. Line items breakdown and net total due
  assert.ok(
    componentSource.includes('Net Total Due'),
    'Parent billing must display Net Total Due for itemized invoices',
  )
  assert.ok(
    componentSource.includes('Card / Bank'),
    'Pay online button must mention Card / Bank options',
  )
  assert.ok(
    componentSource.includes('credit'),
    'Itemized tuition breakdown must include credit badges',
  )
  assert.ok(
    componentSource.includes('base tuition'),
    'Itemized tuition breakdown must include base tuition badges',
  )

  // 7. Zero tacky sparkles or wands
  assert.equal(
    /Sparkles|Sparkle|Wand2|Wand|✨/.test(componentSource),
    false,
    'Parent billing must strictly omit wands or sparkles',
  )
})
