import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const {
  generateWeeklyRecurringInvoices,
  generateWildWillowPreKInvoices,
  WILD_WILLOW_PREK_DEFAULTS,
  addDays,
} = loadTypescript(file('src/lib/weekly-invoicing.ts'))

test('WILD_WILLOW_PREK_DEFAULTS defines standard 37-week term @ $127/week with $127 deposit', () => {
  assert.equal(WILD_WILLOW_PREK_DEFAULTS.academicWeeks, 37)
  assert.equal(WILD_WILLOW_PREK_DEFAULTS.weeklyTuition, 127.00)
  assert.equal(WILD_WILLOW_PREK_DEFAULTS.depositAmount, 127.00)
  assert.equal(WILD_WILLOW_PREK_DEFAULTS.depositPaid, true)
  assert.equal(WILD_WILLOW_PREK_DEFAULTS.currency, 'USD')
})

test('addDays correctly advances ISO dates without time zone drift', () => {
  assert.equal(addDays('2026-09-07', 7), '2026-09-14')
  assert.equal(addDays('2026-09-07', 14), '2026-09-21')
  assert.equal(addDays('2026-12-28', 7), '2027-01-04')
})

test('GG-103: generates remaining 36 weekly recurring invoices @ $127/week totaling $4,572 for Wild Willow Pre-K (1 deposit week prepaid)', () => {
  const schedule = generateWildWillowPreKInvoices({
    studentId: 'stu-willow-01',
    studentName: 'Rowan Meadow',
    familyId: 'fam-meadow-01',
    familyName: 'Meadow Family',
    startDate: '2026-09-07',
    depositPaid: true,
  })

  // Core contract verification
  assert.equal(schedule.programName, 'Wild Willow Pre-K')
  assert.equal(schedule.academicWeeks, 37)
  assert.equal(schedule.weeklyTuition, 127.00)
  assert.equal(schedule.termTuition, 4699.00) // 37 * $127 = $4,699
  assert.equal(schedule.depositAmount, 127.00)
  assert.equal(schedule.depositPaid, true)
  assert.equal(schedule.depositCredit, 127.00)
  assert.equal(schedule.depositWeeksCredited, 1) // 1 week prepaid
  assert.equal(schedule.remainingWeeks, 36) // 37 - 1 = 36 remaining
  assert.equal(schedule.effectiveWeeklyRate, 127.00)
  assert.equal(schedule.totalRemainingInvoiced, 4572.00) // 36 * $127 = $4,572

  // Invoices array validation
  assert.equal(schedule.invoices.length, 36)

  // Verify first generated invoice (Week 2 of 37)
  const firstInvoice = schedule.invoices[0]
  assert.equal(firstInvoice.week_number, 2)
  assert.equal(firstInvoice.remaining_week_index, 1)
  assert.equal(firstInvoice.total_program_weeks, 37)
  assert.equal(firstInvoice.amount, 127.00)
  assert.equal(firstInvoice.due_date, '2026-09-14') // Start Sept 7 + 7 days
  assert.equal(firstInvoice.period_start, '2026-09-14')
  assert.equal(firstInvoice.period_end, '2026-09-20')
  assert.equal(firstInvoice.status, 'draft')
  assert.equal(firstInvoice.student_id, 'stu-willow-01')
  assert.match(firstInvoice.title, /Wild Willow Pre-K Tuition · Week 2 of 37 · Rowan Meadow/)
  assert.match(firstInvoice.description, /Week 1 \(\$127\.00\) prepaid via registration deposit/)
  assert.equal(firstInvoice.line_items.length, 1)
  assert.equal(firstInvoice.line_items[0].amount, 127.00)

  // Verify last generated invoice (Week 37 of 37)
  const lastInvoice = schedule.invoices[35]
  assert.equal(lastInvoice.week_number, 37)
  assert.equal(lastInvoice.remaining_week_index, 36)
  assert.equal(lastInvoice.amount, 127.00)
  assert.equal(lastInvoice.due_date, addDays('2026-09-07', 36 * 7))
  assert.match(lastInvoice.title, /Week 37 of 37/)

  // Mathematical summation validation: exactly $4,572.00
  const totalInvoiced = schedule.invoices.reduce((sum, inv) => sum + inv.amount, 0)
  assert.equal(Math.round(totalInvoiced * 100) / 100, 4572.00)
})

test('GG-103: pending deposit generates full 37 weekly recurring invoices @ $127/week totaling $4,699', () => {
  const schedule = generateWildWillowPreKInvoices({
    studentId: 'stu-willow-02',
    studentName: 'Cedar Pine',
    startDate: '2026-09-07',
    depositPaid: false,
  })

  assert.equal(schedule.depositPaid, false)
  assert.equal(schedule.depositCredit, 0)
  assert.equal(schedule.depositWeeksCredited, 0)
  assert.equal(schedule.remainingWeeks, 37)
  assert.equal(schedule.totalRemainingInvoiced, 4699.00)
  assert.equal(schedule.invoices.length, 37)

  // First invoice is Week 1
  assert.equal(schedule.invoices[0].week_number, 1)
  assert.equal(schedule.invoices[0].due_date, '2026-09-07')

  // Sum of all 37 invoices equals $4,699
  const total = schedule.invoices.reduce((sum, inv) => sum + inv.amount, 0)
  assert.equal(Math.round(total * 100) / 100, 4699.00)
})

test('GG-103: integrates with sibling discount (10% discount on 2nd child in Wild Willow Pre-K)', () => {
  const schedule = generateWildWillowPreKInvoices({
    studentId: 'stu-willow-sib-02',
    studentName: 'Kai Meadow',
    familyId: 'fam-meadow-01',
    depositPaid: true,
    siblingDiscountPct: 10, // 10% sibling discount
    startDate: '2026-09-07',
  })

  // $127 - 10% ($12.70) = $114.30 net per week
  assert.equal(schedule.weeklyTuition, 127.00)
  assert.equal(schedule.effectiveWeeklyRate, 114.30)
  assert.equal(schedule.remainingWeeks, 36)
  // 36 * $114.30 = $4,114.80
  assert.equal(schedule.totalRemainingInvoiced, 4114.80)
  assert.equal(schedule.invoices.length, 36)

  const inv1 = schedule.invoices[0]
  assert.equal(inv1.amount, 114.30)
  assert.equal(inv1.line_items.length, 2)
  assert.equal(inv1.line_items[0].kind, 'tuition')
  assert.equal(inv1.line_items[0].amount, 127.00)
  assert.equal(inv1.line_items[1].kind, 'discount')
  assert.equal(inv1.line_items[1].amount, -12.70)
  assert.match(inv1.line_items[1].description, /Sibling Discount \(10%\)/)

  const total = schedule.invoices.reduce((sum, inv) => sum + inv.amount, 0)
  assert.equal(Math.round(total * 100) / 100, 4114.80)
})
