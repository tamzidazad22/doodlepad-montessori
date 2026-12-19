import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const {
  SIBLING_DISCOUNT_TIERS,
  DEFAULT_SIBLING_TIER_PERCENTAGES,
  getSiblingDiscountRate,
  calculateChildSiblingDiscount,
  calculateFamilyCheckoutStatement,
  sortChildrenByBirthOrder,
} = loadTypescript(file('src/lib/sibling-discount-engine.ts'))

test('SIBLING_DISCOUNT_TIERS defines tiered rates: Child 1 (0%), Child 2 (10%), Child 3+ (15%)', () => {
  assert.equal(SIBLING_DISCOUNT_TIERS.CHILD_1, 0)
  assert.equal(SIBLING_DISCOUNT_TIERS.CHILD_2, 10)
  assert.equal(SIBLING_DISCOUNT_TIERS.CHILD_3_PLUS, 15)
  assert.deepEqual(DEFAULT_SIBLING_TIER_PERCENTAGES, [0, 10, 15])
})

test('getSiblingDiscountRate returns correct tiered percentages by birth order', () => {
  assert.equal(getSiblingDiscountRate(1), 0)   // Child 1: 0%
  assert.equal(getSiblingDiscountRate(2), 10)  // Child 2: 10%
  assert.equal(getSiblingDiscountRate(3), 15)  // Child 3: 15%
  assert.equal(getSiblingDiscountRate(4), 15)  // Child 4: 15%
  assert.equal(getSiblingDiscountRate(10), 15) // Child 10: 15%
})

test('sortChildrenByBirthOrder correctly orders children oldest to youngest by dateOfBirth', () => {
  const children = [
    { id: 'c-3', name: 'Leo', dateOfBirth: '2021-06-15', tuitionAmount: 1200 },
    { id: 'c-1', name: 'Maya', dateOfBirth: '2016-03-20', tuitionAmount: 1200 },
    { id: 'c-2', name: 'Kai', dateOfBirth: '2018-11-10', tuitionAmount: 1200 },
  ]

  const sorted = sortChildrenByBirthOrder(children)
  assert.deepEqual(
    sorted.map((c) => c.name),
    ['Maya', 'Kai', 'Leo'],
  )
})

test('GG-104: 1-child family pays 100% full rate with 0% discount', () => {
  const statement = calculateFamilyCheckoutStatement({
    familyId: 'fam-solo',
    familyName: 'Watson Family',
    children: [
      { id: 'c-1', name: 'Emma Watson', tuitionAmount: 1250.00, programName: 'Full Pod (5-Day)' },
    ],
    dueDate: '2026-10-01',
  })

  assert.equal(statement.children.length, 1)
  const child1 = statement.children[0]
  assert.equal(child1.birthOrder, 1)
  assert.equal(child1.discountPct, 0)
  assert.equal(child1.discountAmount, 0)
  assert.equal(child1.grossTuition, 1250.00)
  assert.equal(child1.netTuition, 1250.00)

  // Consolidated statement totals
  assert.equal(statement.totalGrossTuition, 1250.00)
  assert.equal(statement.totalSiblingDiscounts, 0)
  assert.equal(statement.totalNetDue, 1250.00)
  assert.equal(statement.effectiveDiscountPct, 0)

  // Consolidated invoice
  assert.equal(statement.consolidatedInvoice.amount, 1250.00)
  assert.equal(statement.consolidatedInvoice.line_items.length, 1)
  assert.equal(statement.consolidatedInvoice.line_items[0].kind, 'tuition')
})

test('GG-104: 2-children family applies Child 1 (0%) and Child 2 (10%) discount consolidated on statement', () => {
  const statement = calculateFamilyCheckoutStatement({
    familyId: 'fam-duo',
    familyName: 'Martinez Family',
    children: [
      { id: 'c-2', name: 'Mateo Martinez', dateOfBirth: '2019-05-12', tuitionAmount: 850.00, programName: 'Core Pod' },
      { id: 'c-1', name: 'Sofia Martinez', dateOfBirth: '2016-08-25', tuitionAmount: 1250.00, programName: 'Full Pod' },
    ],
    dueDate: '2026-10-01',
  })

  assert.equal(statement.children.length, 2)

  // Child 1: Sofia (oldest, born 2016) -> 0%
  const sofia = statement.children[0]
  assert.equal(sofia.childName, 'Sofia Martinez')
  assert.equal(sofia.birthOrder, 1)
  assert.equal(sofia.discountPct, 0)
  assert.equal(sofia.discountAmount, 0)
  assert.equal(sofia.netTuition, 1250.00)

  // Child 2: Mateo (younger, born 2019) -> 10%
  const mateo = statement.children[1]
  assert.equal(mateo.childName, 'Mateo Martinez')
  assert.equal(mateo.birthOrder, 2)
  assert.equal(mateo.discountPct, 10)
  assert.equal(mateo.discountAmount, 85.00) // 10% of $850 = $85
  assert.equal(mateo.netTuition, 765.00)

  // Family Statement Consolidated Totals
  assert.equal(statement.totalGrossTuition, 2100.00) // 1250 + 850
  assert.equal(statement.totalSiblingDiscounts, 85.00)
  assert.equal(statement.totalNetDue, 2015.00) // 2100 - 85 = 2015
  assert.equal(statement.effectiveDiscountPct, 4.05) // 85 / 2100 * 100 = 4.05%

  // Consolidated Invoice
  const invoice = statement.consolidatedInvoice
  assert.equal(invoice.amount, 2015.00)
  assert.match(invoice.title, /Martinez Family \(2 Children\)/)
  assert.match(invoice.description, /Sofia Martinez.*Full Rate/)
  assert.match(invoice.description, /Mateo Martinez.*10% off/)
  assert.match(invoice.description, /Total Sibling Savings: -\$85\.00/)
  assert.match(invoice.description, /Total Net Family Due: \$2015\.00/)

  // Line items integrity: Sofia tuition, Mateo tuition, Mateo 10% discount
  assert.equal(invoice.line_items.length, 3)
  const lineSum = invoice.line_items.reduce((sum, item) => sum + item.amount, 0)
  assert.equal(Math.round(lineSum * 100) / 100, 2015.00)
})

test('GG-104: 3+ children family applies Child 1 (0%), Child 2 (10%), Child 3+ (15%) discount', () => {
  const statement = calculateFamilyCheckoutStatement({
    familyId: 'fam-trio',
    familyName: 'Chen Family',
    children: [
      { id: 'c-1', name: 'Lucas Chen', birthOrder: 1, tuitionAmount: 1000.00, programName: 'Campus Pod' },
      { id: 'c-2', name: 'Chloe Chen', birthOrder: 2, tuitionAmount: 1000.00, programName: 'Campus Pod' },
      { id: 'c-3', name: 'Ethan Chen', birthOrder: 3, tuitionAmount: 1000.00, programName: 'Campus Pod' },
      { id: 'c-4', name: 'Oliver Chen', birthOrder: 4, tuitionAmount: 1000.00, programName: 'Campus Pod' },
    ],
  })

  assert.equal(statement.children.length, 4)

  // Child 1: 0% ($0 discount -> $1,000 net)
  assert.equal(statement.children[0].discountPct, 0)
  assert.equal(statement.children[0].discountAmount, 0)
  assert.equal(statement.children[0].netTuition, 1000.00)

  // Child 2: 10% ($100 discount -> $900 net)
  assert.equal(statement.children[1].discountPct, 10)
  assert.equal(statement.children[1].discountAmount, 100.00)
  assert.equal(statement.children[1].netTuition, 900.00)

  // Child 3: 15% ($150 discount -> $850 net)
  assert.equal(statement.children[2].discountPct, 15)
  assert.equal(statement.children[2].discountAmount, 150.00)
  assert.equal(statement.children[2].netTuition, 850.00)

  // Child 4: 15% ($150 discount -> $850 net)
  assert.equal(statement.children[3].discountPct, 15)
  assert.equal(statement.children[3].discountAmount, 150.00)
  assert.equal(statement.children[3].netTuition, 850.00)

  // Totals
  assert.equal(statement.totalGrossTuition, 4000.00)
  assert.equal(statement.totalSiblingDiscounts, 400.00) // 0 + 100 + 150 + 150
  assert.equal(statement.totalNetDue, 3600.00)
  assert.equal(statement.effectiveDiscountPct, 10.00)

  // Consolidated Invoice
  assert.equal(statement.consolidatedInvoice.amount, 3600.00)
  const lineSum = statement.consolidatedInvoice.line_items.reduce((s, item) => s + item.amount, 0)
  assert.equal(Math.round(lineSum * 100) / 100, 3600.00)
})

test('GG-104: integrates with Wild Willow Pre-K weekly rates for 2 siblings', () => {
  const statement = calculateFamilyCheckoutStatement({
    familyId: 'fam-giving-gardens',
    familyName: 'Meadow Family',
    children: [
      { id: 'c-1', name: 'Rowan Meadow', birthOrder: 1, tuitionAmount: 127.00, cadence: 'weekly', programName: 'Wild Willow Pre-K' },
      { id: 'c-2', name: 'Kai Meadow', birthOrder: 2, tuitionAmount: 127.00, cadence: 'weekly', programName: 'Wild Willow Pre-K' },
    ],
  })

  // Child 1: $127.00 (0% off)
  assert.equal(statement.children[0].grossTuition, 127.00)
  assert.equal(statement.children[0].discountAmount, 0)
  assert.equal(statement.children[0].netTuition, 127.00)

  // Child 2: $127.00 - 10% ($12.70) = $114.30
  assert.equal(statement.children[1].grossTuition, 127.00)
  assert.equal(statement.children[1].discountPct, 10)
  assert.equal(statement.children[1].discountAmount, 12.70)
  assert.equal(statement.children[1].netTuition, 114.30)

  // Family weekly checkout statement
  assert.equal(statement.totalGrossTuition, 254.00)
  assert.equal(statement.totalSiblingDiscounts, 12.70)
  assert.equal(statement.totalNetDue, 241.30)
  assert.equal(statement.consolidatedInvoice.amount, 241.30)

  const lineSum = statement.consolidatedInvoice.line_items.reduce((s, i) => s + i.amount, 0)
  assert.equal(Math.round(lineSum * 100) / 100, 241.30)
})
