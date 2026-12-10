import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const tp = loadTypescript(file('src/lib/tuition-plans.ts'))

test('STARTER_TUITION_PLANS provides standard 5-day, 3-day, and 2-day micro-school tiers', () => {
  assert.equal(tp.STARTER_TUITION_PLANS.length, 3)
  const [full, core, enrichment] = tp.STARTER_TUITION_PLANS

  assert.equal(full.name, 'Full Pod (5-Day)')
  assert.equal(full.amount, 1250)
  assert.equal(full.schedule_days, 5)

  assert.equal(core.name, 'Core Pod (3-Day)')
  assert.equal(core.amount, 850)
  assert.equal(core.schedule_days, 3)

  assert.equal(enrichment.name, 'Enrichment (2-Day)')
  assert.equal(enrichment.amount, 600)
  assert.equal(enrichment.schedule_days, 2)
})

test('calculateTuitionBreakdown computes standard single-child plan amount with zero discount and zero voucher', () => {
  const result = tp.calculateTuitionBreakdown({
    grossAmount: 1250,
    siblingDiscountPct: 0,
    stateVoucherAmount: 0,
  })

  assert.equal(result.gross_amount, 1250)
  assert.equal(result.sibling_discount_pct, 0)
  assert.equal(result.sibling_discount_amount, 0)
  assert.equal(result.subtotal_after_discount, 1250)
  assert.equal(result.state_voucher_amount, 0)
  assert.equal(result.voucher_covered_amount, 0)
  assert.equal(result.parent_copay, 1250)
  assert.match(result.breakdown_text, /Gross Plan Tuition: \$1250\.00/)
  assert.match(result.breakdown_text, /Parent Out-of-Pocket Co-Pay: \$1250\.00/)
})

test('calculateTuitionBreakdown correctly applies sibling discount percentages', () => {
  // 10% discount on $1250 plan = $125 discount -> $1125 subtotal
  const result10 = tp.calculateTuitionBreakdown({
    grossAmount: 1250,
    siblingDiscountPct: 10,
    stateVoucherAmount: 0,
  })

  assert.equal(result10.gross_amount, 1250)
  assert.equal(result10.sibling_discount_pct, 10)
  assert.equal(result10.sibling_discount_amount, 125)
  assert.equal(result10.subtotal_after_discount, 1125)
  assert.equal(result10.parent_copay, 1125)

  // 15% discount on $850 plan = $127.50 discount -> $722.50 subtotal
  const result15 = tp.calculateTuitionBreakdown({
    grossAmount: 850,
    siblingDiscountPct: 15,
    stateVoucherAmount: 0,
  })

  assert.equal(result15.gross_amount, 850)
  assert.equal(result15.sibling_discount_pct, 15)
  assert.equal(result15.sibling_discount_amount, 127.5)
  assert.equal(result15.subtotal_after_discount, 722.5)
  assert.equal(result15.parent_copay, 722.5)
})

test('calculateTuitionBreakdown deducts state voucher allocation and computes parent co-pay', () => {
  // Florida Step Up PEP voucher of $750 against $1250 full pod
  const result = tp.calculateTuitionBreakdown({
    grossAmount: 1250,
    siblingDiscountPct: 0,
    stateVoucherAmount: 750,
  })

  assert.equal(result.gross_amount, 1250)
  assert.equal(result.state_voucher_amount, 750)
  assert.equal(result.voucher_covered_amount, 750)
  assert.equal(result.parent_copay, 500)
  assert.match(result.breakdown_text, /State Voucher Deduction: -\$750\.00/)
  assert.match(result.breakdown_text, /Parent Out-of-Pocket Co-Pay: \$500\.00/)
})

test('calculateTuitionBreakdown combines sibling discount and state voucher without parent co-pay dropping below zero', () => {
  // 10% sibling discount on $850 ($85 discount -> $765 subtotal) + $800 voucher -> copay is $0
  const result = tp.calculateTuitionBreakdown({
    grossAmount: 850,
    siblingDiscountPct: 10,
    stateVoucherAmount: 800,
  })

  assert.equal(result.gross_amount, 850)
  assert.equal(result.sibling_discount_amount, 85)
  assert.equal(result.subtotal_after_discount, 765)
  assert.equal(result.state_voucher_amount, 800)
  assert.equal(result.voucher_covered_amount, 765) // capped at subtotal
  assert.equal(result.parent_copay, 0) // never negative
})

test('calculateFamilyTuitionBatch applies dynamic sibling discounts by birth order (100%, 10% off, 15% off)', () => {
  const children = [
    {
      student_id: 'child-1-oldest',
      student_name: 'Maya Lin',
      date_of_birth: '2016-04-12',
      plan: { id: 'p1', name: 'Full Pod', amount: 1200, schedule_days: 5, currency: 'USD', billing_frequency: 'monthly', is_active: true },
      state_voucher_amount: 0,
    },
    {
      student_id: 'child-2-middle',
      student_name: 'Kai Lin',
      date_of_birth: '2018-09-20',
      plan: { id: 'p1', name: 'Full Pod', amount: 1200, schedule_days: 5, currency: 'USD', billing_frequency: 'monthly', is_active: true },
      state_voucher_amount: 0,
    },
    {
      student_id: 'child-3-youngest',
      student_name: 'Leo Lin',
      date_of_birth: '2021-01-15',
      plan: { id: 'p2', name: 'Core Pod', amount: 800, schedule_days: 3, currency: 'USD', billing_frequency: 'monthly', is_active: true },
      state_voucher_amount: 500, // Arizona ESA voucher
    },
  ]

  const batch = tp.calculateFamilyTuitionBatch(children)

  assert.equal(batch.items.length, 3)

  // Oldest child: 0% discount, full $1200
  const item1 = batch.items[0]
  assert.equal(item1.child.student_name, 'Maya Lin')
  assert.equal(item1.breakdown.gross_amount, 1200)
  assert.equal(item1.breakdown.sibling_discount_pct, 0)
  assert.equal(item1.breakdown.sibling_discount_amount, 0)
  assert.equal(item1.breakdown.parent_copay, 1200)

  // 2nd child: 10% discount on $1200 -> $120 discount, copay $1080
  const item2 = batch.items[1]
  assert.equal(item2.child.student_name, 'Kai Lin')
  assert.equal(item2.breakdown.gross_amount, 1200)
  assert.equal(item2.breakdown.sibling_discount_pct, 10)
  assert.equal(item2.breakdown.sibling_discount_amount, 120)
  assert.equal(item2.breakdown.parent_copay, 1080)

  // 3rd child: 15% discount on $800 -> $120 discount -> $680 subtotal - $500 voucher -> copay $180
  const item3 = batch.items[2]
  assert.equal(item3.child.student_name, 'Leo Lin')
  assert.equal(item3.breakdown.gross_amount, 800)
  assert.equal(item3.breakdown.sibling_discount_pct, 15)
  assert.equal(item3.breakdown.sibling_discount_amount, 120)
  assert.equal(item3.breakdown.subtotal_after_discount, 680)
  assert.equal(item3.breakdown.state_voucher_amount, 500)
  assert.equal(item3.breakdown.parent_copay, 180)

  // Batch totals
  assert.equal(batch.totalGross, 3200) // 1200 + 1200 + 800
  assert.equal(batch.totalDiscounts, 240) // 0 + 120 + 120
  assert.equal(batch.totalVouchers, 500)
  assert.equal(batch.totalParentCopay, 2460) // 1200 + 1080 + 180
})

test('determineVoucherClaimStatus classifies claimed, pending, and none correctly', () => {
  // Claimed: Program, ID, and amount all present
  assert.equal(
    tp.determineVoucherClaimStatus('fl_step_up_pep', 'SU-2026-991', 750),
    'claimed',
  )

  // Pending: Program present but missing ID or amount
  assert.equal(
    tp.determineVoucherClaimStatus('az_esa', '', 650),
    'pending',
  )
  assert.equal(
    tp.determineVoucherClaimStatus('ut_fits_all', 'UT-4412', 0),
    'pending',
  )

  // None: No voucher
  assert.equal(
    tp.determineVoucherClaimStatus('none', null, 0),
    'none',
  )
})

test('formatVoucherReconciliationCsv exports state-compliant RFC-4180 CSV with quotes and escaping', () => {
  const rows = [
    {
      student_id: 's-1',
      student_name: 'Emma "Emmy" Watson',
      family_name: 'Watson, John & Mary',
      plan_name: 'Full Pod (5-Day)',
      schedule_days: 5,
      gross_tuition: 1250.0,
      sibling_discount: 0,
      net_tuition: 1250.0,
      voucher_program: 'Florida Step Up for Students (PEP)',
      voucher_id: 'FL-PEP-9021',
      voucher_amount: 750.0,
      parent_copay: 500.0,
      status: 'claimed',
      currency: 'USD',
    },
    {
      student_id: 's-2',
      student_name: 'Noah Watson',
      family_name: 'Watson, John & Mary',
      plan_name: 'Core Pod (3-Day)',
      schedule_days: 3,
      gross_tuition: 850.0,
      sibling_discount: 85.0,
      net_tuition: 765.0,
      voucher_program: 'Florida Step Up for Students (PEP)',
      voucher_id: 'FL-PEP-9022',
      voucher_amount: 750.0,
      parent_copay: 15.0,
      status: 'claimed',
      currency: 'USD',
    },
  ]

  const csv = tp.formatVoucherReconciliationCsv(rows)
  assert.ok(csv.startsWith('"Student ID","Student Name"'))
  // Check embedded quotes escaped as ""
  assert.ok(csv.includes('"Emma ""Emmy"" Watson"'))
  // Check comma in family name kept intact in quotes
  assert.ok(csv.includes('"Watson, John & Mary"'))
  assert.ok(csv.includes('"1250.00"'))
  assert.ok(csv.includes('"750.00"'))
  assert.ok(csv.includes('"500.00"'))
  assert.ok(csv.includes('"claimed"'))
})

test('in-memory fallback stores allow creating and updating plans and student tuition profiles', () => {
  tp.resetInMemoryStore()
  const initialPlans = tp.getInMemoryTuitionPlans()
  assert.equal(initialPlans.length, 3)

  // Save new plan
  const created = tp.saveInMemoryTuitionPlan({
    name: 'Outdoor Friday Nature Pod',
    amount: 400,
    schedule_days: 1,
    description: 'Weekly forest day',
  })
  assert.ok(created.id)
  assert.equal(created.name, 'Outdoor Friday Nature Pod')
  assert.equal(created.amount, 400)
  assert.equal(created.schedule_days, 1)

  const updatedPlans = tp.getInMemoryTuitionPlans()
  assert.equal(updatedPlans.length, 4)

  // Update student profile
  const studentProfile = tp.updateInMemoryStudentTuition('stu-101', {
    tuition_plan_id: created.id,
    state_voucher_program: 'az_esa',
    state_voucher_id: 'AZ-ESA-2026',
    state_voucher_amount: 350,
    sibling_discount_pct: 0,
  })

  assert.equal(studentProfile.student_id, 'stu-101')
  assert.equal(studentProfile.tuition_plan_id, created.id)
  assert.equal(studentProfile.state_voucher_program, 'az_esa')
  assert.equal(studentProfile.state_voucher_id, 'AZ-ESA-2026')
  assert.equal(studentProfile.state_voucher_amount, 350)
})

test('TuitionPlan supports all billing frequencies including quarterly, annual, term, weekly, monthly', () => {
  const frequencies = ['monthly', 'quarterly', 'annual', 'term', 'weekly']
  for (const freq of frequencies) {
    const plan = tp.saveInMemoryTuitionPlan({
      name: `Test Plan ${freq}`,
      amount: 1000,
      billing_frequency: freq,
      schedule_days: 5,
    })
    assert.equal(plan.billing_frequency, freq)
  }
})

test('deleteInMemoryTuitionPlan removes plan from memory', () => {
  const plan = tp.saveInMemoryTuitionPlan({
    name: 'Temporary Test Plan',
    amount: 500,
    schedule_days: 2,
  })
  const beforePlans = tp.getInMemoryTuitionPlans()
  assert.ok(beforePlans.some((p) => p.id === plan.id))

  const deleted = tp.deleteInMemoryTuitionPlan(plan.id)
  assert.equal(deleted, true)

  const afterPlans = tp.getInMemoryTuitionPlans()
  assert.equal(afterPlans.some((p) => p.id === plan.id), false)
})


