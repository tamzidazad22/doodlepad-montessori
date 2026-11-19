import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

test('formatPaymentBadgeLabel formats labels cleanly for all standard payment methods', async () => {
  const { formatPaymentBadgeLabel } = await import('../src/lib/payroll.ts')

  // Direct Deposit
  assert.equal(
    formatPaymentBadgeLabel('2026-11-19', 'Direct Deposit / EFT'),
    'Paid · Nov 19 (Direct Deposit)'
  )

  // Paper Check
  assert.equal(
    formatPaymentBadgeLabel('2026-11-19', 'Paper Check'),
    'Paid · Nov 19 (Check)'
  )

  // External Payroll
  assert.equal(
    formatPaymentBadgeLabel('2026-11-19', 'External Payroll (Gusto/QuickBooks)'),
    'Paid · Nov 19 (External Payroll)'
  )

  // Cash / Other
  assert.equal(
    formatPaymentBadgeLabel('2026-11-19', 'Cash / Other'),
    'Paid · Nov 19 (Cash / Other)'
  )

  // Fallback if null or unknown method
  assert.equal(
    formatPaymentBadgeLabel('2026-11-19', null),
    'Paid · Nov 19'
  )
  assert.equal(
    formatPaymentBadgeLabel(null, 'Paper Check'),
    'Paid (Check)'
  )
})

test('aggregatePayrollItems maps recorded payments to items and updates item status to paid', async () => {
  const { aggregatePayrollItems } = await import('../src/lib/payroll.ts')

  const staff = [
    { id: 'staff-1', name: 'Alice Smith', email: 'alice@doodlepad.test', role: 'Lead Guide' },
    { id: 'staff-2', name: 'Bob Jones', email: 'bob@doodlepad.test', role: 'Assistant Guide' },
  ]

  const payments = {
    'staff-1': {
      staff_id: 'staff-1',
      paid: true,
      paid_at: '2026-11-19T10:00:00Z',
      payment_date: '2026-11-19',
      payment_method: 'Direct Deposit / EFT',
      payment_reference: 'DD-1001',
    },
  }

  const items = aggregatePayrollItems({
    staff,
    compensationProfiles: {},
    sessions: [],
    timeEntries: [],
    startDate: '2026-11-01',
    endDate: '2026-11-14',
    payments,
  })

  assert.equal(items.length, 2)

  // staff-1 is paid
  const item1 = items.find((it) => it.staff_id === 'staff-1')
  assert.ok(item1)
  assert.equal(item1.is_paid, true)
  assert.equal(item1.status, 'paid')
  assert.equal(item1.payment_date, '2026-11-19')
  assert.equal(item1.payment_method, 'Direct Deposit / EFT')
  assert.equal(item1.payment_reference, 'DD-1001')

  // staff-2 is unpaid with ready status (accounting-first default)
  const item2 = items.find((it) => it.staff_id === 'staff-2')
  assert.ok(item2)
  assert.equal(item2.is_paid, false)
  assert.equal(item2.status, 'ready')
})

test('PayrollClient contains Accounting & Record Keeping headers and quiet ADP action', () => {
  const clientPath = path.resolve('src/app/(dashboard)/payroll/PayrollClient.tsx')
  const content = fs.readFileSync(clientPath, 'utf8')

  // Verify Header Title & Subtitle
  assert.ok(content.includes('Payroll & Compensation'), 'Should have "Payroll & Compensation" title')
  assert.ok(
    content.includes('Review instructional hours, audit compensation, and record salary payments for staff.'),
    'Should have accounting-focused subtitle'
  )

  // Verify Primary Action is Mark All as Paid
  assert.ok(content.includes('Mark All as Paid'), 'Should have Mark All as Paid button')

  // Verify Individual Row action has Mark Paid
  assert.ok(content.includes('Mark Paid'), 'Should have individual Mark Paid action')

  // Verify Quiet ADP integration
  assert.ok(content.includes('Sync to ADP'), 'Quiet ADP sync should exist')

  // Verify Timesheet & Shift Audit (operational alerts exclude MISSING_ADP_OID)
  assert.ok(
    content.includes('Timesheet & Shift Audit'),
    'Should have Timesheet & Shift Audit card title'
  )
  assert.ok(
    content.includes('All timesheets & shifts validated'),
    'Should show clean timesheet message when no unclosed shifts or negative hours'
  )

  // Verify Record Payment Modal fields
  assert.ok(content.includes('Record Payment'), 'Should have Record Payment modal')
  assert.ok(content.includes('payment_date'), 'Modal includes payment date')
  assert.ok(content.includes('payment_method'), 'Modal includes payment method')
  assert.ok(content.includes('payment_reference'), 'Modal includes reference/note')
})

test('API route handles mark_paid and unmark_paid actions and restores saved payments', () => {
  const routePath = path.resolve('src/app/api/payroll/route.ts')
  const content = fs.readFileSync(routePath, 'utf8')

  assert.ok(content.includes("action === 'mark_paid'"), 'POST route handles mark_paid action')
  assert.ok(content.includes("action === 'unmark_paid'"), 'POST route handles unmark_paid action')
  assert.ok(content.includes('savedPayments'), 'GET route restores saved payments from payload_snapshot')
  assert.ok(content.includes('allItemsPaid'), 'Determines cycle status as paid when all items paid')
})
