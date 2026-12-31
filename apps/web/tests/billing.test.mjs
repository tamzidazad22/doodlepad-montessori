import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const b = loadTypescript(file('src/lib/billing.ts'))

const inv = (o) => ({ status: 'sent', amount: 100, currency: 'USD', due_date: null, paid_at: null, ...o })
const today = '2026-06-15'

test('an open invoice is overdue only when its due date has passed', () => {
  assert.equal(b.isOverdue(inv({ due_date: '2026-06-14' }), today), true)
  assert.equal(b.isOverdue(inv({ due_date: '2026-06-15' }), today), false)
  assert.equal(b.isOverdue(inv({}), today), false)
  assert.equal(b.isOverdue(inv({ status: 'paid', due_date: '2026-01-01' }), today), false)
  assert.equal(b.isOverdue(inv({ status: 'draft', due_date: '2026-01-01' }), today), false)
})

test('filters sort every invoice into the right list and Open includes late ones', () => {
  const list = [
    inv({ due_date: '2026-06-01' }),
    inv({}),
    inv({ status: 'draft' }),
    inv({ status: 'paid' }),
    inv({ status: 'void' }),
  ]
  assert.deepEqual(b.countByFilter(list, today), { all: 5, open: 2, overdue: 1, draft: 1, paid: 1, void: 1 })
})

test('matchesFilter with all matches every status', () => {
  const statuses = ['sent', 'draft', 'paid', 'void']
  for (const status of statuses) {
    assert.equal(b.matchesFilter(inv({ status }), 'all', today), true, `all should match ${status}`)
  }
})

test('countByFilter includes all equal to total invoice count', () => {
  const list = [
    inv({}),
    inv({ status: 'draft' }),
    inv({ status: 'paid' }),
    inv({ status: 'void' }),
  ]
  const counts = b.countByFilter(list, today)
  assert.equal(counts.all, list.length)
})

test('totals are kept per currency and never mixed', () => {
  const list = [
    inv({ amount: 10.1, currency: 'USD' }),
    inv({ amount: 20.2, currency: 'USD', due_date: '2026-06-01' }),
    inv({ amount: 50, currency: 'GBP' }),
    inv({ status: 'paid', amount: 30, currency: 'USD', paid_at: '2026-06-10T12:00:00' }),
    inv({ status: 'paid', amount: 99, currency: 'USD', paid_at: '2026-05-10T12:00:00' }),
    inv({ status: 'draft', amount: 7, currency: 'EUR' }),
  ]
  assert.deepEqual(b.summarize(list, today), [
    { currency: 'GBP', outstanding: 50, overdue: 0, collected: 0 },
    { currency: 'USD', outstanding: 30.3, overdue: 20.2, collected: 30 },
  ])
})

// closeCheckout, with Stripe and the settle step replaced by fakes.
const load = (stripe, settled = []) =>
  loadTypescript(file('src/lib/close-checkout.ts'), {
    'server-only': {},
    '@/lib/stripe': { getStripe: () => stripe },
    '@/lib/settle-payment': { settlePayment: async (s) => settled.push(s.id) },
  })
const db = (checkout) => ({
  from: () => {
    const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: checkout }) }
    return q
  },
})
const invoice = { id: 'i', stripe_checkout_session_id: 'cs_1' }
const stripeWith = (session, expired = []) => ({
  checkout: {
    sessions: {
      retrieve: async () => session,
      expire: async (id) => expired.push(id),
    },
  },
})

test('an open checkout is expired so the invoice can be voided', async () => {
  const expired = []
  const r = await load(stripeWith({ id: 'cs_1', status: 'open', payment_status: 'unpaid' }, expired)).closeCheckout(
    db({ stripe_account_id: 'acct' }), invoice, 's', 'cancel')
  assert.deepEqual(r, { ok: true })
  assert.deepEqual(expired, ['cs_1'])
})

test('a paid checkout is settled, not cancelled', async () => {
  const settled = []
  const r = await load(stripeWith({ id: 'cs_1', status: 'complete', payment_status: 'paid' }), settled).closeCheckout(
    db({ stripe_account_id: 'acct' }), invoice, 's', 'cancel')
  assert.equal(r.ok, false)
  assert.equal(r.status, 409)
  assert.deepEqual(settled, ['cs_1'])
})

test('a payment that is still processing blocks cancelling', async () => {
  const r = await load(stripeWith({ id: 'cs_1', status: 'complete', payment_status: 'unpaid' })).closeCheckout(
    db({ stripe_account_id: 'acct' }), invoice, 's', 'cancel')
  assert.equal(r.ok, false)
  assert.match(r.error, /processing/)
})

test('without Stripe or a checkout record nothing is cancelled', async () => {
  const none = await load(null).closeCheckout(db({}), invoice, 's', 'cancel')
  assert.equal(none.ok, false)
  const noRecord = await load(stripeWith({})).closeCheckout(db(null), invoice, 's', 'cancel')
  assert.equal(noRecord.ok, false)
  assert.match(noRecord.error, /needs review/)
})

test('sortInvoices sorts by amount, due_date, family, and status', () => {
  const familyMap = new Map([
    ['alice@example.com', 'Smith Family'],
    ['bob@example.com', 'Adams Family'],
  ])
  const items = [
    { id: '1', amount: 500, due_date: '2026-07-01', status: 'sent', parent_email: 'alice@example.com' },
    { id: '2', amount: 200, due_date: '2026-06-15', status: 'paid', parent_email: 'bob@example.com' },
    { id: '3', amount: 800, due_date: '2026-06-20', status: 'draft', parent_email: 'alice@example.com' },
  ]

  // Sort by amount ascending
  const byAmountAsc = b.sortInvoices(items, 'amount', 'asc')
  assert.deepEqual(byAmountAsc.map((i) => i.id), ['2', '1', '3'])

  // Sort by amount descending
  const byAmountDesc = b.sortInvoices(items, 'amount', 'desc')
  assert.deepEqual(byAmountDesc.map((i) => i.id), ['3', '1', '2'])

  // Sort by due_date ascending
  const byDueDate = b.sortInvoices(items, 'due_date', 'asc')
  assert.deepEqual(byDueDate.map((i) => i.id), ['2', '3', '1'])

  // Sort by family name ascending (Adams Family before Smith Family)
  const byFamily = b.sortInvoices(items, 'family', 'asc', familyMap)
  assert.equal(byFamily[0].id, '2')
})

test('searchInvoices finds matches in family, student, title, description and reference', () => {
  const familyMap = new Map([['test@example.com', 'Katelynn Stone Family']])
  const list = [
    {
      id: 'inv1',
      title: 'October Multi-Age Tuition',
      description: 'Active-duty military discount applied',
      parent_email: 'test@example.com',
      payment_reference: 'PEP-9921',
      students: { first_name: 'Leo', last_name: 'Stone' },
    },
    {
      id: 'inv2',
      title: 'Field Trip Fee',
      description: null,
      parent_email: 'other@example.com',
      payment_reference: null,
      students: { first_name: 'Maya', last_name: 'Lin' },
    },
  ]

  assert.equal(b.searchInvoices(list, 'military', familyMap).length, 1)
  assert.equal(b.searchInvoices(list, 'Katelynn', familyMap).length, 1)
  assert.equal(b.searchInvoices(list, 'PEP-9921', familyMap).length, 1)
  assert.equal(b.searchInvoices(list, 'Maya', familyMap).length, 1)
  assert.equal(b.searchInvoices(list, 'nonexistent', familyMap).length, 0)
})

test('calculateTuitionBreakdown computes discounts, vouchers, and prorations with clean breakdown', () => {
  const res = b.calculateTuitionBreakdown({
    baseTuition: 800,
    period: 'monthly',
    discountType: 'military',
    discountPercent: 10,
    voucherProgram: 'private_scholarship',
    voucherReference: 'SCH-2026-01',
    voucherAmount: 500,
    prorationAmount: 45,
    prorationNote: '3 mid-month start days',
  })

  assert.equal(res.baseAmount, 800)
  assert.equal(res.discountDeduction, 80)
  assert.equal(res.voucherDeduction, 500)
  assert.equal(res.proration, 45)
  assert.equal(res.finalAmount, 265)

  assert.match(res.breakdownText, /Base Tuition \(Monthly\): \$800\.00/)
  assert.match(res.breakdownText, /Active-Duty Military Discount \(10%\): -\$80\.00/)
  assert.match(res.breakdownText, /Private Foundation Scholarship \(Ref: SCH-2026-01\): -\$500\.00/)
  assert.match(res.breakdownText, /Proration \/ Schedule Adjustment \(3 mid-month start days\): \+\$45\.00/)
  assert.match(res.breakdownText, /Total Family Due: \$265\.00/)
})

test('calculateTuitionBreakdown handles Massachusetts EEC vouchers and flat sliding-scale aid', () => {
  const res = b.calculateTuitionBreakdown({
    baseTuition: 1000,
    period: 'monthly',
    discountType: 'sliding_scale',
    discountAmount: 200,
    discountLabel: 'Wildflower Tier 2 Sliding-Scale',
    voucherProgram: 'ma_eec',
    voucherReference: 'EEC-MASS-441',
    voucherAmount: 650,
  })

  assert.equal(res.baseAmount, 1000)
  assert.equal(res.discountDeduction, 200)
  assert.equal(res.voucherDeduction, 650)
  assert.equal(res.finalAmount, 150)
  assert.match(res.breakdownText, /Wildflower Tier 2 Sliding-Scale: -\$200\.00/)
  assert.match(res.breakdownText, /Massachusetts EEC State Childcare Voucher \(Ref: EEC-MASS-441\): -\$650\.00/)
  assert.match(res.breakdownText, /Total Family Due: \$150\.00/)
})

test('exportInvoicesCsv produces valid escaped CSV rows with family names and details', () => {
  const familyMap = new Map([['pat@example.com', 'O"Connor, Pat']])
  const list = [
    {
      id: 'inv-123',
      parent_email: 'pat@example.com',
      title: 'October "Tuition" Core',
      description: 'Breakdown line 1\nBreakdown line 2',
      amount: 750,
      currency: 'USD',
      due_date: '2026-10-01',
      status: 'paid',
      paid_at: '2026-10-02T10:00:00Z',
      payment_method: 'card',
      payment_reference: 'ch_stripe_123',
      created_at: '2026-09-25T10:00:00Z',
      students: { first_name: 'Sam', last_name: 'O"Connor' },
    },
  ]

  const csv = b.exportInvoicesCsv(list, familyMap)
  assert.match(csv, /"Invoice ID","Family Name","Parent Email"/)
  assert.match(csv, /"inv-123","O""Connor, Pat","pat@example.com","Sam O""Connor"/)
  assert.match(csv, /"750\.00","USD","paid"/)
})

test('extractVoucherClaimFromDescription extracts program, case ref, and amount accurately', () => {
  const desc = `Base Tuition: $1,200.00
• Massachusetts EEC State Childcare Voucher (Ref: EEC-2026-88): -$650.00
• Total Family Due: $550.00`

  const claim = b.extractVoucherClaimFromDescription(desc)
  assert.ok(claim)
  assert.equal(claim.program, 'ma_eec')
  assert.equal(claim.reference, 'EEC-2026-88')
  assert.equal(claim.voucherAmount, 650)

  const scholarshipDesc = `• Private Foundation Scholarship: -$750.00`
  const scholarshipClaim = b.extractVoucherClaimFromDescription(scholarshipDesc)
  assert.ok(scholarshipClaim)
  assert.equal(scholarshipClaim.program, 'private_scholarship')
  assert.equal(scholarshipClaim.voucherAmount, 750)

  // Invoices saved with a retired program label still count as a generic subsidy claim.
  const legacyClaim = b.extractVoucherClaimFromDescription(`• Childcare Subsidy Credit (Ref: X-1): -$100.00`)
  assert.ok(legacyClaim)
  assert.equal(legacyClaim.program, 'state_voucher')
  assert.equal(legacyClaim.voucherAmount, 100)

  assert.equal(b.extractVoucherClaimFromDescription('Standard invoice with no voucher'), null)
})

test('calculateSplitPaySummary aggregates parent dues and parallel state claims', () => {
  const familyMap = new Map([['ed@sage.org', 'Stanford, Ed']])
  const invoices = [
    {
      id: 'inv-1',
      parent_email: 'ed@sage.org',
      amount: 350,
      description: '• Massachusetts EEC State Childcare Voucher (Ref: EEC-44): -$650.00',
      currency: 'usd',
      status: 'sent',
      students: { first_name: 'Leo', last_name: 'Stanford' },
    },
    {
      id: 'inv-2',
      parent_email: 'jordan@example.com',
      amount: 400,
      description: '• Private Foundation Scholarship (Ref: SCH-991): -$800.00',
      currency: 'usd',
      status: 'paid',
      students: { first_name: 'Maya', last_name: 'Stone' },
    },
    {
      id: 'inv-3',
      parent_email: 'regular@example.com',
      amount: 500,
      description: 'Standard tuition without state voucher',
      currency: 'usd',
      status: 'paid',
    },
    {
      id: 'inv-4',
      parent_email: 'void@example.com',
      amount: 300,
      description: '• Massachusetts EEC State Childcare Voucher: -$600.00',
      status: 'void',
    },
  ]

  const summary = b.calculateSplitPaySummary(invoices, familyMap)
  assert.equal(summary.totalParentBilled, 1250) // 350 + 400 + 500 (void is skipped)
  assert.equal(summary.totalVoucherClaims, 1450) // 650 + 800
  assert.equal(summary.claims.length, 2)
  assert.equal(summary.claimsByProgram['ma_eec'].totalAmount, 650)
  assert.equal(summary.claimsByProgram['private_scholarship'].totalAmount, 800)

  const csv = b.exportVoucherClaimsCsv(summary.claims)
  assert.match(csv, /"Claim ID","Invoice ID","Voucher Program","Case \/ Reference #"/)
  assert.match(csv, /"CLM-0001","inv-1","Massachusetts EEC State Childcare Voucher","EEC-44","Leo Stanford"/)
  assert.match(csv, /"650\.00","350\.00","USD"/)
})

test('getInvoiceReceiptUrl resolves external Stripe URLs and internal fallback paths for paid invoices', () => {
  assert.equal(
    b.getInvoiceReceiptUrl({ id: 'inv-1', status: 'paid', receipt_url: 'https://pay.stripe.com/receipts/acct_123/ch_123' }),
    'https://pay.stripe.com/receipts/acct_123/ch_123',
  )
  assert.equal(
    b.getInvoiceReceiptUrl({ id: 'inv-2', status: 'paid', receipt_url: null }),
    '/parents/billing/receipt/inv-2',
  )
  assert.equal(
    b.getInvoiceReceiptUrl({ id: 'inv-3', status: 'sent', receipt_url: 'https://pay.stripe.com/receipts/acct_123/ch_123' }),
    null,
  )
  assert.equal(
    b.getInvoiceReceiptUrl({ id: 'inv-4', status: 'draft', receipt_url: null }),
    null,
  )
  assert.equal(
    b.getInvoiceReceiptUrl({ id: 'inv-5', status: 'paid', receipt_url: 'javascript:alert(1)' }),
    '/parents/billing/receipt/inv-5',
  )
})

