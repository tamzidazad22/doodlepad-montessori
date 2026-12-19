import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const {
  AID_TIERS,
  calculateDepositTermOffset,
  calculateProgramFinance,
  formatProgramMoney,
  GRANT_COMPETENCY_OUTCOMES,
  calculateGrantReportSummary,
  generateGrantReportCsv,
} = loadTypescript(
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

test('grant report summary aggregates DEKKO awards, vouchers, and volunteer hours', () => {
  const records = [
    record({
      id: 'f-1',
      learnerName: 'Rowan Meadow',
      householdName: 'Meadow Family',
      programId: 'wild-willow',
      tuition: 600,
      aidTier: 'full',
      workTradeEntries: [{ id: 'w-1', date: '2026-12-10', description: 'Trail work', hours: 5 }],
    }),
    record({
      id: 'f-2',
      learnerName: 'Sage Forest',
      householdName: 'Forest Family',
      programId: 'farm-forest',
      tuition: 700,
      aidTier: 'half',
      workTradeEntries: [{ id: 'w-2', date: '2026-12-11', description: 'Composting', hours: 3 }],
    }),
    record({
      id: 'f-3',
      learnerName: 'Fern River',
      householdName: 'River Family',
      programId: 'teen-collective',
      tuition: 800,
      aidTier: 'quarter',
      workTradeEntries: [],
    }),
    record({
      id: 'f-4',
      learnerName: 'Cedar Pine',
      householdName: 'Pine Family',
      programId: 'summer-camps',
      tuition: 500,
      aidTier: 'none',
      workTradeEntries: [],
    }),
  ]

  const grantSummary = calculateGrantReportSummary(records, 10)
  assert.equal(grantSummary.totalLearnersServed, 4)
  assert.equal(grantSummary.totalAidGranted, 600 + 350 + 200) // full: 600, half: 350, quarter: 200
  assert.equal(grantSummary.dekkoFullCount, 1)
  assert.equal(grantSummary.dekkoFullAid, 600)
  assert.equal(grantSummary.dekkoHalfCount, 1)
  assert.equal(grantSummary.dekkoHalfAid, 350)
  assert.equal(grantSummary.voucherQuarterCount, 1)
  assert.equal(grantSummary.voucherQuarterAid, 200)
  assert.equal(grantSummary.totalVolunteerHours, 8)
  assert.equal(grantSummary.volunteerCreditValue, 80)

  // Verify competency rates
  assert.deepEqual(
    grantSummary.competencyOutcomes.map((c) => [c.id, c.masteryRate]),
    [
      ['sel', 92],
      ['bushcraft', 88],
      ['agriculture', 95],
    ],
  )
})

test('generateGrantReportCsv produces comprehensive 501(c)(3) CSV with all required grant metrics', () => {
  const records = [
    record({
      id: 'f-1',
      learnerName: 'Willow Smith',
      householdName: 'Smith Family',
      programId: 'wild-willow',
      tuition: 1000,
      aidTier: 'half',
      depositStatus: 'paid',
      depositAmount: 14,
      workTradeEntries: [{ id: 'w-1', date: '2026-12-10', description: 'Soil bed prep', hours: 4 }],
    }),
  ]

  const csv = generateGrantReportCsv(records, {
    schoolName: 'Giving Gardens of Indiana',
    hourlyRate: 10,
    timestamp: '2026-12-17T09:30:00.000Z',
  })

  assert.match(csv, /"501\(c\)\(3\) Grant & Foundation Outcome Report"/)
  assert.match(csv, /"Giving Gardens of Indiana"/)
  assert.match(csv, /DEKKO Foundation/)
  assert.match(csv, /Total Learners Served across Nature Programs/)
  assert.match(csv, /Total Financial Aid & Subsidy Value Granted/)
  assert.match(csv, /SEL Emotional Regulation & Teamwork.*92%/)
  assert.match(csv, /Bushcraft & Outdoor Risk Assessment.*88%/)
  assert.match(csv, /Regenerative Agriculture & Soil Stewardship.*95%/)
  assert.match(csv, /Willow Smith/)
  assert.match(csv, /Soil bed prep/)
})

test('calculateDepositTermOffset credits 1-week deposit against term balance when paid (GG-102)', () => {
  const result = calculateDepositTermOffset({
    termTuition: 4699,
    weeklyTuition: 127,
    totalWeeks: 37,
    depositAmount: 127,
    depositPaid: true,
  })

  assert.equal(result.termTuition, 4699)
  assert.equal(result.weeklyTuition, 127)
  assert.equal(result.totalWeeks, 37)
  assert.equal(result.depositAmount, 127)
  assert.equal(result.depositPaid, true)
  assert.equal(result.depositCredit, 127)
  assert.equal(result.creditedWeeks, 1)
  assert.equal(result.remainingWeeks, 36)
  assert.equal(result.remainingTermBalance, 4572)
  assert.equal(
    result.statementLineItem,
    'Registration Deposit Offset: -$127.00 (1 Week Prepaid)',
  )
})

test('calculateDepositTermOffset retains full balance and weeks when deposit is pending (GG-102)', () => {
  const result = calculateDepositTermOffset({
    termTuition: 4699,
    weeklyTuition: 127,
    totalWeeks: 37,
    depositAmount: 127,
    depositPaid: false,
  })

  assert.equal(result.termTuition, 4699)
  assert.equal(result.weeklyTuition, 127)
  assert.equal(result.totalWeeks, 37)
  assert.equal(result.depositAmount, 127)
  assert.equal(result.depositPaid, false)
  assert.equal(result.depositCredit, 0)
  assert.equal(result.creditedWeeks, 0)
  assert.equal(result.remainingWeeks, 37)
  assert.equal(result.remainingTermBalance, 4699)
  assert.equal(result.statementLineItem, 'Deposit Pending')
})
