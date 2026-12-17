import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const { AID_TIERS, calculateProgramFinance, formatProgramMoney } = loadTypescript(
  fileURLToPath(new URL('../src/lib/program-finance.ts', import.meta.url)),
)

const record = (overrides = {}) => ({
  id: 'finance-1',
  learnerName: 'Willow Learner',
  householdName: 'Willow Family',
  programId: 'summer-camp',
  tuition: 1000,
  depositAmount: 14,
  depositStatus: 'pending',
  paymentLink: '',
  aidTier: 'none',
  workTradeEntries: [],
  ...overrides,
})

test('financial aid tiers match the Giving Gardens award structure', () => {
  assert.deepEqual(
    AID_TIERS.map(({ value, rate }) => [value, rate]),
    [
      ['none', 0],
      ['full', 1],
      ['half', 0.5],
      ['quarter', 0.25],
    ],
  )
})

test('paid deposits, aid, and work-trade hours offset the balance once', () => {
  const summary = calculateProgramFinance(
    record({
      depositStatus: 'paid',
      aidTier: 'half',
      workTradeEntries: [
        { id: 'work-1', date: '2026-12-17', description: 'Garden setup', hours: 4 },
        { id: 'work-2', date: '2026-12-18', description: 'Trail care', hours: 2.5 },
      ],
    }),
    10,
  )

  assert.equal(summary.aidAmount, 500)
  assert.equal(summary.depositCredit, 14)
  assert.equal(summary.volunteerHours, 6.5)
  assert.equal(summary.workTradeCredit, 65)
  assert.equal(summary.balanceDue, 421)
})

test('credits never create a negative family balance', () => {
  const summary = calculateProgramFinance(
    record({ aidTier: 'full', depositStatus: 'paid' }),
    10,
  )
  assert.equal(summary.balanceDue, 0)
  assert.equal(formatProgramMoney(summary.balanceDue), '$0.00')
})
