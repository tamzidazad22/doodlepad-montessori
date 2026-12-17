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
  getGivingGardensSeedRecords,
  createParentInvoicesFromCampusFinance,
  calculateProgramFinance,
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

test('getGivingGardensSeedRecords and createParentInvoicesFromCampusFinance compute tuition, deposits, and foundation aid', () => {
  const mockPrograms = [
    { id: 'prog-farm', name: 'Farm & Forest' },
    { id: 'prog-little', name: 'Little Willows' },
    { id: 'prog-wild', name: 'Wild Willow' },
    { id: 'prog-camp', name: 'Summer Camps' },
  ]

  const records = getGivingGardensSeedRecords(mockPrograms)
  assert.equal(records.length, 7)

  // Verify Owen Brandt
  const owen = records.find((r) => r.learnerName === 'Owen Brandt')
  assert.ok(owen)
  assert.equal(owen.tuition, 850)
  assert.equal(owen.depositStatus, 'paid')
  assert.equal(owen.aidTier, 'none')

  // Verify Lila Brandt sibling discount
  const lila = records.find((r) => r.learnerName === 'Lila Brandt')
  assert.ok(lila)
  assert.equal(lila.aidTier, 'sibling_discount')
  const lilaFinance = calculateProgramFinance(lila, 10)
  assert.equal(lilaFinance.aidAmount, 65) // 10% of 650
  assert.equal(lilaFinance.depositCredit, 14)
  assert.equal(lilaFinance.balanceDue, 650 - 65 - 14)

  // Verify Nora Kowalski DEKKO 50% Foundation Grant
  const nora = records.find((r) => r.learnerName === 'Nora Kowalski')
  assert.ok(nora)
  assert.equal(nora.aidTier, 'half_aid')
  const noraFinance = calculateProgramFinance(nora, 10)
  assert.equal(noraFinance.aidAmount, 425) // 50% of 850
  assert.equal(noraFinance.depositCredit, 14)
  assert.equal(noraFinance.balanceDue, 850 - 425 - 14)

  // Verify createParentInvoicesFromCampusFinance generates itemized breakdown
  const invoices = createParentInvoicesFromCampusFinance(records, mockPrograms, 'test-school-id')
  assert.equal(invoices.length, 7)

  const noraInvoice = invoices.find((inv) => inv.students?.first_name === 'Nora')
  assert.ok(noraInvoice)
  assert.equal(noraInvoice.amount, 850)
  assert.ok(noraInvoice.line_items)
  assert.equal(noraInvoice.line_items.length, 3) // tuition, DEKKO grant, seat deposit
  const tuitionItem = noraInvoice.line_items.find((li) => li.kind === 'tuition')
  assert.equal(tuitionItem?.amount, 850)
  const aidItem = noraInvoice.line_items.find((li) => li.kind === 'scholarship')
  assert.equal(aidItem?.amount, -425)
  assert.equal(aidItem?.description, 'DEKKO 50% Foundation Grant')
  const depositItem = noraInvoice.line_items.find((li) => li.kind === 'discount')
  assert.equal(depositItem?.amount, -14)

  // Filtering by specific children
  const brandtInvoices = createParentInvoicesFromCampusFinance(records, mockPrograms, 'test-school-id', {
    children: [{ first_name: 'Owen', last_name: 'Brandt' }],
  })
  assert.equal(brandtInvoices.length, 1)
  assert.equal(brandtInvoices[0].students?.first_name, 'Owen')
})
