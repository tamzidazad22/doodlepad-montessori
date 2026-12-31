import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))

// Load billing library
const billing = loadTypescript(file('src/lib/billing.ts'))

// Load auto-invoicing library with billing dependency
const autoInvoicing = loadTypescript(file('src/lib/auto-invoicing.ts'), {
  '@/lib/billing': billing,
})

test('calculateStudentTuition generates itemized line items for tuition plans, vouchers, and sibling discounts', () => {
  const plans = [
    {
      id: 'plan_full',
      name: 'Full-Time Academic Program',
      amount: 1400,
      billing_frequency: 'monthly',
      description: 'Standard 5-day',
      is_active: true,
    },
  ]

  const student = {
    id: 'student_1',
    first_name: 'Leo',
    last_name: 'Vance',
    tuition_plan_id: 'plan_full',
    state_voucher_program: 'step_up',
    state_voucher_amount: 350,
    sibling_discount_pct: 10,
    school_id: 'sch_1',
    family_id: 'fam_1',
  }

  const result = autoInvoicing.calculateStudentTuition(
    student,
    plans,
    new Map(),
    1000,
  )

  // Base: 1400
  // Voucher deduction: 350 -> remaining 1050
  // Sibling discount: 10% of 1050 = 105 -> final 945
  assert.equal(result.amount, 945)
  assert.equal(result.baseAmount, 1400)
  assert.equal(result.voucherDeduction, 350)
  assert.equal(result.siblingDeduction, 105)

  // Verify lineItems
  assert.ok(Array.isArray(result.lineItems), 'lineItems should be an array')
  assert.equal(result.lineItems.length, 3)

  const [baseItem, voucherItem, siblingItem] = result.lineItems
  assert.equal(baseItem.id, 'base_tuition')
  assert.equal(baseItem.description, 'Tuition Plan: Full-Time Academic Program')
  assert.equal(baseItem.amount, 1400)
  assert.equal(baseItem.kind, 'tuition')

  assert.equal(voucherItem.id, 'scholarship_voucher')
  assert.equal(voucherItem.description, 'State Voucher / Scholarship Deduction')
  assert.equal(voucherItem.amount, -350)
  assert.equal(voucherItem.kind, 'scholarship')

  assert.equal(siblingItem.id, 'discount_sibling')
  assert.equal(siblingItem.description, 'Sibling Discount (10%)')
  assert.equal(siblingItem.amount, -105)
  assert.equal(siblingItem.kind, 'discount')

  // Sum of line items should equal final tuition
  const sum = result.lineItems.reduce((acc, item) => acc + item.amount, 0)
  assert.equal(sum, result.amount)
})

test('calculateStudentTuition generates fallback line items for grade fees and school default fee', () => {
  const gradeFees = new Map([['grade-2', 1150]])

  const studentGrade = {
    id: 'stud_grade',
    first_name: 'Maya',
    last_name: 'Lin',
    grade_id: 'grade-2',
    school_id: 'sch_grade',
    family_id: 'fam_2',
  }

  const resultGrade = autoInvoicing.calculateStudentTuition(
    studentGrade,
    [],
    gradeFees,
    1000,
  )

  assert.equal(resultGrade.amount, 1150)
  assert.equal(resultGrade.source, 'grade_fee')
  assert.equal(resultGrade.lineItems.length, 1)
  assert.equal(resultGrade.lineItems[0].id, 'grade_tuition')
  assert.equal(resultGrade.lineItems[0].amount, 1150)
  assert.equal(resultGrade.lineItems[0].kind, 'tuition')

  // Test school default fallback
  const studentDefault = {
    id: 'stud_def',
    first_name: 'Sam',
    last_name: 'Rivera',
    school_id: 'sch_grade',
    family_id: 'fam_3',
  }

  const resultDefault = autoInvoicing.calculateStudentTuition(
    studentDefault,
    [],
    new Map(),
    1000,
  )

  assert.equal(resultDefault.amount, 1000)
  assert.equal(resultDefault.source, 'school_monthly_fee')
  assert.equal(resultDefault.lineItems.length, 1)
  assert.equal(resultDefault.lineItems[0].id, 'school_monthly_tuition')
  assert.equal(resultDefault.lineItems[0].amount, 1000)
  assert.equal(resultDefault.lineItems[0].kind, 'tuition')
})

test('calculateFinancialMetrics accurately computes gross, discounts, vouchers, net, paid, and outstanding', () => {
  const sampleInvoices = [
    // Paid invoice with itemized line items
    {
      id: 'inv_1',
      status: 'paid',
      amount: 1100,
      currency: 'USD',
      due_date: '2026-06-01',
      paid_at: '2026-06-02',
      created_at: '2026-05-15',
      parent_email: 'parent1@example.com',
      title: 'June Tuition - Leo',
      line_items: [
        { id: 'tuition', description: 'Base Tuition', amount: 1500, kind: 'tuition' },
        { id: 'voucher', description: 'Massachusetts EEC State Childcare Voucher', amount: -300, kind: 'scholarship' },
        { id: 'sibling', description: 'Sibling Discount', amount: -100, kind: 'discount' },
      ],
    },
    // Sent invoice with itemized line items
    {
      id: 'inv_2',
      status: 'sent',
      amount: 900,
      currency: 'USD',
      due_date: '2026-06-15',
      paid_at: null,
      created_at: '2026-06-01',
      parent_email: 'parent2@example.com',
      title: 'June Tuition - Maya',
      line_items: [
        { id: 'tuition', description: 'Base Tuition', amount: 1000, kind: 'tuition' },
        { id: 'sibling', description: 'Sibling Discount', amount: -100, kind: 'discount' },
      ],
    },
    // Sent invoice without explicit line items (fallback to invoice amount)
    {
      id: 'inv_3',
      status: 'sent',
      amount: 400,
      currency: 'USD',
      due_date: '2026-06-20',
      paid_at: null,
      created_at: '2026-06-01',
      parent_email: 'parent3@example.com',
      title: 'June Tuition - Sam',
    },
    // Void invoice should be excluded from active net, paid, outstanding
    {
      id: 'inv_4',
      status: 'void',
      amount: 1200,
      currency: 'USD',
      due_date: '2026-06-01',
      paid_at: null,
      created_at: '2026-05-01',
      parent_email: 'parent4@example.com',
      title: 'Voided Invoice',
      line_items: [
        { id: 'tuition', description: 'Base Tuition', amount: 1200, kind: 'tuition' },
      ],
    },
  ]

  const metrics = billing.calculateFinancialMetrics(sampleInvoices)

  // Gross billed (non-void):
  // inv_1: 1500
  // inv_2: 1000
  // inv_3: 400
  // Total gross: 2900
  assert.equal(metrics.grossBilled, 2900)

  // Discounts granted (non-void):
  // inv_1: |-300| + |-100| = 400
  // inv_2: |-100| = 100
  // Total discounts: 500
  assert.equal(metrics.discountsGranted, 500)

  // Voucher credits (non-void):
  // inv_1: 300
  assert.equal(metrics.voucherCredits, 300)

  // Net billed (non-void): 1100 + 900 + 400 = 2400
  assert.equal(metrics.netBilled, 2400)

  // Total paid: inv_1 = 1100
  assert.equal(metrics.totalPaid, 1100)

  // Total outstanding: inv_2 (900) + inv_3 (400) = 1300
  assert.equal(metrics.totalOutstanding, 1300)
})

test('exportInvoicesCsv generates itemized accounting columns and accurate line item breakdowns', () => {
  const invoices = [
    {
      id: 'inv_itemized',
      school_id: 'sch_1',
      family_id: 'fam_1',
      parent_email: 'billing@linfamily.com',
      title: 'Tuition & Kit Fee',
      description: 'Monthly tuition plan with supplies',
      amount: 1325,
      currency: 'USD',
      status: 'paid',
      due_date: '2026-07-01',
      period_start: '2026-07-01',
      period_end: '2026-07-31',
      paid_at: '2026-07-02',
      payment_method: 'card',
      payment_reference: 'ch_test123',
      created_at: '2026-06-25T12:00:00Z',
      line_items: [
        { id: 'base', description: 'Tuition Plan', amount: 1500, kind: 'tuition' },
        { id: 'voucher', description: 'State Voucher', amount: -250, kind: 'scholarship' },
        { id: 'fee', description: 'Lab & Supply Fee', amount: 75, kind: 'fee' },
      ],
      students: { first_name: 'Arthur', last_name: 'Lin', grade_level: 'Grade 3' },
    },
  ]

  const familyByEmail = new Map([['billing@linfamily.com', 'The Lin Family']])
  const csv = billing.exportInvoicesCsv(invoices, familyByEmail)
  const lines = csv.trim().split(/\r?\n/)
  assert.equal(lines.length, 2)

  const header = lines[0]
  assert.ok(header.includes('"Gross Tuition"'), 'CSV header includes Gross Tuition')
  assert.ok(header.includes('"Discounts & Scholarships"'), 'CSV header includes Discounts & Scholarships')
  assert.ok(header.includes('"Fees"'), 'CSV header includes Fees')
  assert.ok(header.includes('"Line Items Breakdown"'), 'CSV header includes Line Items Breakdown')

  const row = lines[1]
  // Invoices amount, currency, status backwards-compatibility preserved:
  assert.ok(row.includes('"1325.00","USD","paid"'))
  // Itemized columns:
  assert.ok(row.includes('"1500.00"'), 'Gross tuition matches 1500.00')
  assert.ok(row.includes('"250.00"'), 'Discounts match 250.00')
  assert.ok(row.includes('"75.00"'), 'Fee matches 75.00')
  assert.ok(row.includes('Tuition Plan: +$1500.00'), 'Breakdown includes line item')
  assert.ok(row.includes('State Voucher: -$250.00'), 'Breakdown includes voucher')
  assert.ok(row.includes('Lab & Supply Fee: +$75.00'), 'Breakdown includes fee')
})

test('serializeInvoiceWithLineItems and parseInvoiceLineItems roundtrip cleanly', () => {
  const originalDescription = 'Standard monthly tuition for 2026-2027 term'
  const items = [
    { id: 'base_tuition', description: 'Full Program', amount: 1200, kind: 'tuition' },
    { id: 'scholarship_voucher', description: 'MA EEC Subsidy', amount: -300, kind: 'scholarship' },
    { id: 'discount_sibling', description: '10% Sibling', amount: -90, kind: 'discount' },
  ]

  const serialized = billing.serializeInvoiceWithLineItems(originalDescription, items)
  assert.ok(serialized.startsWith(originalDescription))
  assert.ok(serialized.includes(billing.LINE_ITEMS_MARKER))

  // Clean description test
  const cleaned = billing.cleanInvoiceDescription(serialized)
  assert.equal(cleaned, originalDescription)

  // Parse from invoice object with description
  const parsedFromDesc = billing.parseInvoiceLineItems({
    description: serialized,
  })
  assert.deepEqual(parsedFromDesc, items)

  // Parse from invoice object with line_items array
  const parsedFromProp = billing.parseInvoiceLineItems({
    description: originalDescription,
    line_items: items,
  })
  assert.deepEqual(parsedFromProp, items)
})
