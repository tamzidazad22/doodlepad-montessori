import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CATEGORIES,
  PRESETS,
  STUDENT_COUNTS,
  calculateConsolidationSavings,
  getDoodlepadPricing,
} from '../src/lib/consolidation-calculator.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8')

const expectedScore = ({ activeToolCount, totalWeeklyHours, totalAnnualSpend }) => Math.round(
  Math.min(40, (activeToolCount / 6) * 40)
  + Math.min(40, (totalWeeklyHours / 30) * 40)
  + Math.min(20, (totalAnnualSpend / 2400) * 20),
)

test('calculator data defines all six operational categories and their tool economics', () => {
  assert.deepEqual(CATEGORIES.map(({ id }) => id), [
    'billing',
    'messaging',
    'admissions',
    'attendance',
    'scheduling',
    'portfolios',
  ])

  assert.deepEqual(CATEGORIES.map(({ tools }) => tools.length), [7, 6, 6, 5, 5, 5])
  assert.deepEqual(STUDENT_COUNTS, [12, 20, 32, 50])

  const quickBooks = CATEGORIES[0].tools.find(({ id }) => id === 'quickbooks')
  const manualBilling = CATEGORIES[0].tools.find(({ id }) => id === 'spreadsheets_manual')
  const binders = CATEGORIES[5].tools.find(({ id }) => id === 'pen_paper_binders')

  assert.deepEqual(quickBooks, {
    id: 'quickbooks',
    label: 'QuickBooks Online',
    monthlyUSD: 60,
    weeklyHours: 5,
  })
  assert.equal(manualBilling?.monthlyUSD, 0)
  assert.equal(manualBilling?.weeklyHours, 7.5)
  assert.equal(binders?.monthlyUSD, 20)
  assert.equal(binders?.weeklyHours, 7)
})

test('Doodlepad pricing changes after 25 learners', () => {
  assert.deepEqual(getDoodlepadPricing(10), { monthly: 99, annual: 1188 })
  assert.deepEqual(getDoodlepadPricing(25), { monthly: 99, annual: 1188 })
  assert.deepEqual(getDoodlepadPricing(26), { monthly: 189, annual: 2268 })
  assert.deepEqual(getDoodlepadPricing(50), { monthly: 189, annual: 2268 })
})

test('starter preset captures low software spend and substantial manual work', () => {
  const result = calculateConsolidationSavings(PRESETS.starter.tools, PRESETS.starter.studentCount)

  assert.equal(PRESETS.starter.label, 'Starter Microschool')
  assert.equal(result.totalMonthlySpend, 30)
  assert.equal(result.totalAnnualSpend, 360)
  assert.equal(result.totalWeeklyHours, 33.5)
  assert.equal(result.totalMonthlyHours, 140.7)
  assert.equal(result.doodlepadMonthly, 99)
  assert.equal(result.doodlepadAnnual, 1188)
  assert.equal(result.netAnnualSavings, 0)
  assert.equal(result.weeklyHoursSaved, 23.5)
  assert.equal(result.activeToolCount, 6)
  assert.equal(result.consolidationScore, expectedScore(result))
  assert.equal(result.scoreBadge, 'Extreme Fragmentation — Huge Savings & Time Recovery')
})

test('typical preset calculates direct annual savings and weekly time recovery', () => {
  const result = calculateConsolidationSavings(PRESETS.typical.tools, PRESETS.typical.studentCount)

  assert.equal(PRESETS.typical.label, 'Typical Operating Microschool')
  assert.equal(result.totalMonthlySpend, 134)
  assert.equal(result.totalAnnualSpend, 1608)
  assert.equal(result.totalWeeklyHours, 24.5)
  assert.equal(result.totalMonthlyHours, 102.9)
  assert.equal(result.doodlepadMonthly, 99)
  assert.equal(result.netAnnualSavings, 420)
  assert.equal(result.weeklyHoursSaved, 17.2)
  assert.equal(result.consolidationScore, 86)
  assert.equal(result.consolidationScore, expectedScore(result))
  assert.equal(result.scoreBadge, 'Extreme Fragmentation — Huge Savings & Time Recovery')
})

test('software-sprawl preset uses growing-school pricing and remains a strong opportunity', () => {
  const result = calculateConsolidationSavings(PRESETS.sprawl.tools, PRESETS.sprawl.studentCount)

  assert.equal(PRESETS.sprawl.label, 'Heavy Software Sprawl')
  assert.equal(result.totalMonthlySpend, 360)
  assert.equal(result.totalAnnualSpend, 4320)
  assert.equal(result.totalWeeklyHours, 18)
  assert.equal(result.totalMonthlyHours, 75.6)
  assert.equal(result.doodlepadMonthly, 189)
  assert.equal(result.doodlepadAnnual, 2268)
  assert.equal(result.netAnnualSavings, 2052)
  assert.equal(result.weeklyHoursSaved, 12.6)
  assert.equal(result.consolidationScore, 84)
  assert.equal(result.consolidationScore, expectedScore(result))
  assert.equal(result.scoreBadge, 'Extreme Fragmentation — Huge Savings & Time Recovery')
})

test('custom preset starts with an empty stack', () => {
  const result = calculateConsolidationSavings(PRESETS.custom.tools, PRESETS.custom.studentCount)

  assert.equal(PRESETS.custom.label, 'Custom Stack')
  assert.equal(result.totalMonthlySpend, 0)
  assert.equal(result.totalWeeklyHours, 0)
  assert.equal(result.activeToolCount, 0)
  assert.equal(result.consolidationScore, 0)
})

test('an all-free stack still surfaces the time cost of fragmented workflows', () => {
  const allFreeTools = {
    billing: 'spreadsheets_manual',
    messaging: 'whatsapp_groups',
    admissions: 'google_forms',
    attendance: 'google_sheets_att',
    scheduling: 'spreadsheets_sched',
    portfolios: 'google_drive_portfolios',
  }
  const result = calculateConsolidationSavings(allFreeTools, 20)

  assert.equal(result.totalMonthlySpend, 0)
  assert.equal(result.totalAnnualSpend, 0)
  assert.equal(result.netAnnualSavings, 0)
  assert.equal(result.totalWeeklyHours, 32.5)
  assert.equal(result.weeklyHoursSaved, 22.8)
  assert.equal(result.activeToolCount, 6)
  assert.equal(result.consolidationScore, 80)
  assert.equal(result.scoreBadge, 'Extreme Fragmentation — Huge Savings & Time Recovery')
})

test('an all-high-cost stack reports capped cost leakage and growing-tier savings', () => {
  const highCostTools = {
    billing: 'brightwheel',
    messaging: 'parentsquare',
    admissions: 'docusign',
    attendance: 'brightwheel_att',
    scheduling: 'when_i_work',
    portfolios: 'transparent_classroom',
  }
  const result = calculateConsolidationSavings(highCostTools, 50)

  assert.equal(result.totalMonthlySpend, 390)
  assert.equal(result.totalAnnualSpend, 4680)
  assert.equal(result.doodlepadAnnual, 2268)
  assert.equal(result.netAnnualSavings, 2412)
  assert.equal(result.totalWeeklyHours, 17.5)
  assert.equal(result.weeklyHoursSaved, 12.3)
  assert.equal(result.consolidationScore, 83)
  assert.equal(result.consolidationScore, expectedScore(result))
})

test('empty, explicit-none, and unknown selections do not invent spend or savings', () => {
  const empty = calculateConsolidationSavings({}, 12)
  const ignored = calculateConsolidationSavings({ billing: 'none', messaging: 'not-a-tool' }, 12)

  for (const result of [empty, ignored]) {
    assert.equal(result.totalMonthlySpend, 0)
    assert.equal(result.totalAnnualSpend, 0)
    assert.equal(result.totalWeeklyHours, 0)
    assert.equal(result.totalMonthlyHours, 0)
    assert.equal(result.netAnnualSavings, 0)
    assert.equal(result.weeklyHoursSaved, 0)
    assert.equal(result.activeToolCount, 0)
    assert.equal(result.consolidationScore, 0)
    assert.equal(result.scoreBadge, 'Starting Out — Consolidate Early Before Sprawl Sets In')
  }
})

test('informal attendance retains its specified two hours of weekly overhead', () => {
  const result = calculateConsolidationSavings({ attendance: 'none_informal' }, 12)

  assert.equal(result.totalMonthlySpend, 0)
  assert.equal(result.totalWeeklyHours, 2)
  assert.equal(result.totalMonthlyHours, 8.4)
  assert.equal(result.weeklyHoursSaved, 1.4)
  assert.equal(result.activeToolCount, 1)
})

test('score formula reaches each rating band from system count, time, and cost leakage', () => {
  const moderate = calculateConsolidationSavings({
    billing: 'spreadsheets_manual',
    messaging: 'email_only',
    admissions: 'google_forms',
  }, 20)
  const significant = calculateConsolidationSavings({
    billing: 'spreadsheets_manual',
    messaging: 'email_only',
    admissions: 'google_forms',
    attendance: 'google_sheets_att',
    scheduling: 'spreadsheets_sched',
  }, 20)

  assert.equal(moderate.consolidationScore, 45)
  assert.equal(moderate.scoreBadge, 'Moderate Sprawl — Meaningful Hours Saved')
  assert.equal(significant.consolidationScore, 69)
  assert.equal(significant.scoreBadge, 'Significant Friction — High Consolidation Opportunity')
})

test('client component is exported and mounted between essentials and operations showcase', () => {
  const componentSource = readSource('src/components/marketing/ToolConsolidationCalculator.tsx')
  const pageSource = readSource('src/app/page.tsx')

  assert.match(componentSource, /^'use client'/)
  assert.match(componentSource, /export function ToolConsolidationCalculator\s*\(/)
  assert.match(pageSource, /import \{ ToolConsolidationCalculator \} from '@\/components\/marketing\/ToolConsolidationCalculator'/)

  const essentialsIndex = pageSource.indexOf('id="essentials"')
  const calculatorIndex = pageSource.indexOf('<ToolConsolidationCalculator />')
  const operationsIndex = pageSource.indexOf('<OperationsShowcase />')

  assert.ok(essentialsIndex >= 0)
  assert.ok(calculatorIndex > essentialsIndex)
  assert.ok(operationsIndex > calculatorIndex)
})
