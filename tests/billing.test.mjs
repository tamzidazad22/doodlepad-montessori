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
  assert.deepEqual(b.countByFilter(list, today), { open: 2, overdue: 1, draft: 1, paid: 1, void: 1 })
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
