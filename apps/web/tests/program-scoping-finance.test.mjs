import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const {
  BILLING_PROGRAM_OPTIONS,
  TIMESHEETS_PROGRAM_OPTIONS,
  STAFF_PROGRAM_MAP,
  getStaffProgram,
  matchesTuitionPlanProgram,
  matchesInvoiceProgram,
} = loadTypescript(
  fileURLToPath(new URL('../src/lib/program-finance.ts', import.meta.url)),
)

test('BILLING_PROGRAM_OPTIONS and TIMESHEETS_PROGRAM_OPTIONS contain expected programs', () => {
  assert.deepEqual(BILLING_PROGRAM_OPTIONS, [
    'All Programs',
    'Farm & Forest',
    'Wild Willow',
    'Little Willows',
    'Summer Camps',
  ])

  assert.deepEqual(TIMESHEETS_PROGRAM_OPTIONS, [
    'All Programs',
    'Farm & Forest',
    'Wild Willow',
    'Little Willows',
  ])
})

test('matchesTuitionPlanProgram matches plan name or description by program keywords', () => {
  // All Programs matches all
  assert.equal(matchesTuitionPlanProgram({ name: 'Any Plan' }, 'All Programs'), true)

  // Farm & Forest matches 'Farm', 'Forest', 'Core', 'Full Pod'
  assert.equal(matchesTuitionPlanProgram({ name: 'Full Pod (5-Day)' }, 'Farm & Forest'), true)
  assert.equal(matchesTuitionPlanProgram({ name: 'Core Pod (3-Day)' }, 'Farm & Forest'), true)
  assert.equal(matchesTuitionPlanProgram({ name: 'Farm & Forest Pod' }, 'Farm & Forest'), true)
  assert.equal(matchesTuitionPlanProgram({ name: 'Elementary Forest School' }, 'Farm & Forest'), true)
  assert.equal(matchesTuitionPlanProgram({ name: 'Toddler Nature', description: 'Core learning' }, 'Farm & Forest'), true)
  assert.equal(matchesTuitionPlanProgram({ name: 'Wild Willow Morning' }, 'Farm & Forest'), false)

  // Wild Willow matches 'Wild Willow', 'Middle', but not 'Little Willows'
  assert.equal(matchesTuitionPlanProgram({ name: 'Wild Willow Morning' }, 'Wild Willow'), true)
  assert.equal(matchesTuitionPlanProgram({ name: 'Middle Years Nature Pod' }, 'Wild Willow'), true)
  assert.equal(matchesTuitionPlanProgram({ name: 'Little Willows Parent-Child' }, 'Wild Willow'), false)

  // Little Willows matches 'Little Willows', 'Early', 'Toddler'
  assert.equal(matchesTuitionPlanProgram({ name: 'Little Willows Parent-Child' }, 'Little Willows'), true)
  assert.equal(matchesTuitionPlanProgram({ name: 'Early Explorers' }, 'Little Willows'), true)
  assert.equal(matchesTuitionPlanProgram({ name: 'Toddler Nature Class' }, 'Little Willows'), true)
  assert.equal(matchesTuitionPlanProgram({ name: 'Wild Willow Morning' }, 'Little Willows'), false)

  // Summer Camps matches 'Summer', 'Camp'
  assert.equal(matchesTuitionPlanProgram({ name: 'Wilderness Summer Camp' }, 'Summer Camps'), true)
  assert.equal(matchesTuitionPlanProgram({ name: 'Weekly Camps', description: 'Outdoor adventures' }, 'Summer Camps'), true)
  assert.equal(matchesTuitionPlanProgram({ name: 'Full Pod (5-Day)' }, 'Summer Camps'), false)
})

test('matchesInvoiceProgram matches invoice description, title, or line items', () => {
  const invFarm = {
    id: 'inv-1',
    title: 'Monthly Tuition',
    description: 'Farm & Forest elementary pod tuition for November',
    line_items: [{ description: 'Core academic days' }],
  }

  assert.equal(matchesInvoiceProgram(invFarm, 'Farm & Forest'), true)
  assert.equal(matchesInvoiceProgram(invFarm, 'Wild Willow'), false)
  assert.equal(matchesInvoiceProgram(invFarm, 'All Programs'), true)

  const invLineItem = {
    id: 'inv-2',
    title: 'Tuition',
    description: null,
    line_items: [{ description: 'Wild Willow Half-Day Session' }],
  }

  assert.equal(matchesInvoiceProgram(invLineItem, 'Wild Willow'), true)
  assert.equal(matchesInvoiceProgram(invLineItem, 'Farm & Forest'), false)

  const invCamp = {
    id: 'inv-3',
    title: 'Summer Camp Deposit',
    description: 'Weekly day camp deposit',
    line_items: [],
  }

  assert.equal(matchesInvoiceProgram(invCamp, 'Summer Camps'), true)
  assert.equal(matchesInvoiceProgram(invCamp, 'Little Willows'), false)
})

test('matchesInvoiceProgram matches student program association via studentProfiles', () => {
  const studentProfiles = [
    {
      student_id: 'stu-1',
      student_name: 'Elena Rostova',
      plan: { name: 'Full Pod (5-Day)', description: 'Elementary farm immersion' },
    },
    {
      student_id: 'stu-2',
      student_name: 'Liam Chen',
      plan: { name: 'Little Willows Playgroup', description: 'Toddler exploration' },
    },
  ]

  // Invoice without program text, but student_id corresponds to student in Farm & Forest plan
  const invStudent1 = {
    id: 'inv-10',
    title: 'Tuition Payment',
    description: 'Standard monthly fee',
    student_id: 'stu-1',
    line_items: [],
  }

  assert.equal(matchesInvoiceProgram(invStudent1, 'Farm & Forest', studentProfiles), true)
  assert.equal(matchesInvoiceProgram(invStudent1, 'Wild Willow', studentProfiles), false)
  assert.equal(matchesInvoiceProgram(invStudent1, 'Little Willows', studentProfiles), false)

  // Student 2 is in Little Willows
  const invStudent2 = {
    id: 'inv-20',
    title: 'Monthly Fee',
    description: null,
    student_id: 'stu-2',
    line_items: [],
  }

  assert.equal(matchesInvoiceProgram(invStudent2, 'Little Willows', studentProfiles), true)
  assert.equal(matchesInvoiceProgram(invStudent2, 'Farm & Forest', studentProfiles), false)
})

test('STAFF_PROGRAM_MAP correctly maps staff members to their programs', () => {
  assert.equal(STAFF_PROGRAM_MAP['James Okoye'], 'Farm & Forest')
  assert.equal(STAFF_PROGRAM_MAP['Maria Alvarez'], 'Wild Willow')
  assert.equal(STAFF_PROGRAM_MAP['Priya Raman'], 'Farm & Forest')

  assert.equal(getStaffProgram('James Okoye'), 'Farm & Forest')
  assert.equal(getStaffProgram('james.okoye@givinggardens.org'), 'Farm & Forest')
  assert.equal(getStaffProgram('Maria Alvarez'), 'Wild Willow')
  assert.equal(getStaffProgram('Priya Raman'), 'Farm & Forest')

  // Unmapped staff returns null (defaults to All)
  assert.equal(getStaffProgram('Sarah Jenkins'), null)
  assert.equal(getStaffProgram('unknown@doodlepad.org'), null)
})
