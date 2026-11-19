import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const r = loadTypescript(file('src/lib/recurring-billing.ts'))

test('the next billing period is the coming 1st, across month and year ends', () => {
  assert.equal(r.nextBillingPeriod('2026-11-03'), '2026-12-01')
  assert.equal(r.nextBillingPeriod('2026-11-30'), '2026-12-01')
  assert.equal(r.nextBillingPeriod('2026-12-31'), '2027-01-01')
  assert.equal(r.nextBillingPeriod('2026-01-01'), '2026-02-01')
})

test('the monthly job drafts from the 25th on, or from the day the school chose', () => {
  assert.equal(r.isGenerationDay('2026-11-24'), false)
  assert.equal(r.isGenerationDay('2026-11-25'), true)
  assert.equal(r.isGenerationDay('2026-11-30'), true)
  assert.equal(r.isGenerationDay('2026-11-09', 10), false)
  assert.equal(r.isGenerationDay('2026-11-10', 10), true)
  assert.equal(r.isGenerationDay('2026-11-26', 10), true)
})

test('today is read in the school time zone', () => {
  const instant = new Date('2026-11-30T23:30:00Z')
  assert.equal(r.schoolToday('Asia/Dhaka', instant), '2026-12-01')
  assert.equal(r.schoolToday('America/Toronto', instant), '2026-11-30')
})

test('a family draft sums the fee per child and lists each child', () => {
  const kids = [
    { first_name: 'Ava', last_name: 'Khan' },
    { first_name: 'Noor', last_name: 'Khan' },
  ]
  assert.deepEqual(r.buildDraftInvoice(kids, 450.1, 'USD', '2026-12-01'), {
    title: 'Tuition for December 2026',
    description: 'Ava Khan: $450.10\nNoor Khan: $450.10',
    amount: 900.2,
    currency: 'USD',
    due_date: '2026-12-01',
    billing_period: '2026-12-01',
  })
})

test('with no fee set the draft is still made, at 0; with no children nothing is owed', () => {
  const kid = [{ first_name: 'Ava', last_name: 'Khan' }]
  for (const fee of [null, 0, undefined]) {
    const draft = r.buildDraftInvoice(kid, fee, 'USD', '2026-12-01')
    assert.equal(draft.amount, 0, String(fee))
    assert.equal(draft.description, 'Ava Khan: $0.00')
    assert.equal(draft.due_date, '2026-12-01')
  }
  assert.equal(r.buildDraftInvoice([], 450, 'USD', '2026-12-01'), null)
})

// createDraftInvoices against a small in-memory database.
const settings = loadTypescript(file('src/lib/school-settings.ts'), {
  '@/lib/payments': { PAYMENT_CURRENCIES: ['USD'] },
  '@/lib/recurring-billing': r,
})
const billing = loadTypescript(file('src/lib/billing.ts'))
const familyProfile = loadTypescript(file('src/lib/family-billing-profile.ts'), {
  '@/lib/billing': billing,
})
const coverage = loadTypescript(file('src/lib/invoice-coverage.ts'))
const server = loadTypescript(file('src/lib/recurring-billing-server.ts'), {
  'server-only': {},
  '@/lib/family-billing-profile': familyProfile,
  '@/lib/invoice-coverage': coverage,
  '@/lib/recurring-billing': r,
  '@/lib/school-settings': settings,
})
function memoryDb(tables) {
  return {
    from(name) {
      let rows = tables[name]
      const q = {
        select: () => q,
        eq: (k, v) => ((rows = rows.filter((x) => x[k] === v)), q),
        in: (k, v) => ((rows = rows.filter((x) => v.includes(x[k]))), q),
        not: (k) => ((rows = rows.filter((x) => x[k] != null)), q),
        order: () => q,
        maybeSingle: async () => ({ data: rows[0] ?? null }),
        upsert(input) {
          const fresh = input.filter(
            (n) => !tables.invoices.some((o) => o.family_id === n.family_id && o.billing_period === n.billing_period),
          )
          tables.invoices.push(...fresh.map((n, i) => ({ id: `n${tables.invoices.length + i}`, ...n })))
          rows = fresh.map((n, i) => ({ id: `n${i}` }))
          return q
        },
        then: (resolve) => resolve({ data: rows, error: null }),
      }
      return q
    },
  }
}
const world = (invoices = []) => ({
  schools: [{ id: 's', monthly_fee: 400, currency: 'USD' }],
  families: [
    { id: 'f1', school_id: 's', email: 'A@x.test', status: 'active' },
    { id: 'f2', school_id: 's', email: 'b@x.test', status: 'active' },
    { id: 'f3', school_id: 's', email: 'c@x.test', status: 'active' },
    { id: 'f4', school_id: 's', email: 'd@x.test', status: 'inactive' },
  ],
  students: [
    { school_id: 's', family_id: 'f1', first_name: 'Ava', last_name: 'K', status: 'active', admission_status: 'admitted' },
    { school_id: 's', family_id: 'f1', first_name: 'Noor', last_name: 'K', status: 'active', admission_status: 'admitted' },
    { school_id: 's', family_id: 'f2', first_name: 'Ben', last_name: 'L', status: 'active', admission_status: 'admitted' },
    { school_id: 's', family_id: 'f3', first_name: 'Old', last_name: 'M', status: 'inactive', admission_status: 'admitted' },
    { school_id: 's', family_id: 'f4', first_name: 'Gone', last_name: 'N', status: 'active', admission_status: 'admitted' },
  ],
  invoices,
})

test('drafts go to active families with active children, one per family, never sent', async () => {
  const tables = world()
  assert.equal(await server.createDraftInvoices(memoryDb(tables), 's', '2026-12-01'), 2)
  const byFamily = Object.fromEntries(tables.invoices.map((i) => [i.family_id, i]))
  assert.equal(byFamily.f1.amount, 800)
  assert.equal(byFamily.f2.amount, 400)
  assert.equal(byFamily.f1.parent_email, 'a@x.test')
  assert.ok(tables.invoices.every((i) => i.status === 'draft' && i.sent_at === null && i.due_date === '2026-12-01'))
})

test('running again, or after the operator voided or sent one, creates nothing new', async () => {
  const tables = world([{ family_id: 'f1', billing_period: '2026-12-01', status: 'void' }])
  assert.equal(await server.createDraftInvoices(memoryDb(tables), 's', '2026-12-01'), 1)
  assert.equal(await server.createDraftInvoices(memoryDb(tables), 's', '2026-12-01'), 0)
  assert.equal(tables.invoices.length, 2)
  assert.equal(await server.createDraftInvoices(memoryDb(tables), 's', '2027-01-01'), 2)
})

test('a school without a monthly fee still gets drafts, at 0, to fill in', async () => {
  const tables = world()
  tables.schools[0].monthly_fee = null
  assert.equal(await server.createDraftInvoices(memoryDb(tables), 's', '2026-12-01'), 2)
  assert.ok(tables.invoices.every((i) => i.amount === 0 && i.status === 'draft'))
})

test('a new family can be drafted on its own', async () => {
  const tables = world()
  assert.equal(await server.createDraftInvoices(memoryDb(tables), 's', '2026-12-01', ['f2']), 1)
  assert.deepEqual(tables.invoices.map((i) => i.family_id), ['f2'])
})

test('a child still waiting on the admission fee is not billed tuition', async () => {
  const tables = world()
  tables.students.push({ school_id: 's', family_id: 'f1', first_name: 'New', last_name: 'K', status: 'active', admission_status: 'pending_payment' })
  assert.equal(await server.createDraftInvoices(memoryDb(tables), 's', '2026-12-01', ['f1']), 1)
  assert.equal(tables.invoices[0].amount, 800, 'only the two admitted children')
})

test('a family whose children are all unadmitted gets no draft until one is admitted', async () => {
  const tables = world()
  for (const s of tables.students.filter((x) => x.family_id === 'f2')) s.admission_status = 'pending_payment'
  assert.equal(await server.createDraftInvoices(memoryDb(tables), 's', '2026-12-01', ['f2']), 0)
  tables.students.find((x) => x.family_id === 'f2').admission_status = 'admitted'
  assert.equal(await server.createDraftInvoices(memoryDb(tables), 's', '2026-12-01', ['f2']), 1)
})

test('a school that does not charge recurring tuition gets no drafts', async () => {
  const tables = world()
  tables.schools[0].recurring_enabled = false
  assert.equal(await server.createDraftInvoices(memoryDb(tables), 's', '2026-12-01'), 0)
  assert.equal(tables.invoices.length, 0)
  tables.schools[0].recurring_enabled = true
  assert.equal(await server.createDraftInvoices(memoryDb(tables), 's', '2026-12-01'), 2)
})

test('recurring drafts use the family monthly rate and the full calendar month', async () => {
  const tables = world()
  tables.families[0].payment_split_notes = familyProfile.serializeFamilyBillingProfile({
    ...familyProfile.getDefaultBillingProfile('f1'),
    tier: 'tier_2',
    discountPercent: 25,
    slidingScaleMonthlyRate: 950,
  })
  assert.equal(await server.createDraftInvoices(memoryDb(tables), 's', '2028-02-01'), 2)
  const draft = tables.invoices.find((invoice) => invoice.family_id === 'f1')
  assert.equal(draft.amount, 950)
  assert.equal(draft.period_start, '2028-02-01')
  assert.equal(draft.period_end, '2028-02-29')
  assert.match(draft.description, /Sliding scale monthly tuition/)
})
