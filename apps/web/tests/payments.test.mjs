import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { loadTypescript } from './helpers/load-typescript.mjs'
const root = process.cwd()
const load = (file, deps = {}) => loadTypescript(path.join(root, file), deps)
const payments = load('src/lib/payments.ts')
const response = { json: (body, options = {}) => ({ body, status: options.status || 200 }) }
function database(tables) {
  return { from(table) {
    let filters = [], patch, mode = '', payload, single = false
    const q = {
      select: () => q, order: () => q, limit: () => q,
      eq: (k, v) => { filters.push(r => r[k] === v); return q },
      is: (k, v) => { filters.push(r => (r[k] ?? null) === v); return q },
      in: (k, v) => { filters.push(r => v.includes(r[k])); return q },
      gt: (k, v) => { filters.push(r => r[k] > v); return q },
      update: v => { patch = v; return q },
      insert: v => { mode = 'insert'; payload = v; return q },
      upsert: v => { mode = 'upsert'; payload = v; return q },
      delete: () => { mode = 'delete'; return q },
      single: () => { single = true; return q }, maybeSingle: () => { single = true; return q },
      then(resolve) {
        tables[table] ||= []
        if (mode === 'insert') tables[table].push(payload)
        if (mode === 'upsert' && !tables[table].some(r => r.session_id === payload.session_id)) tables[table].push(payload)
        const rows = tables[table].filter(r => filters.every(f => f(r)))
        if (patch) rows.forEach(r => Object.assign(r, patch))
        if (mode === 'delete') tables[table] = tables[table].filter(r => !rows.includes(r))
        return Promise.resolve(resolve({ data: single ? rows[0] || null : rows, error: null }))
      },
    }; return q
  } }
}
const invoice = () => ({ id: 'invoice', school_id: 'school', parent_email: 'parent@example.com', title: 'Tuition', amount: 125.25, currency: 'CAD', status: 'sent', stripe_checkout_session_id: null })
const session = () => ({ id: 'cs_paid', payment_status: 'paid', status: 'complete', amount_total: 12525, currency: 'cad', metadata: { invoice_id: 'invoice', school_id: 'school' }, client_reference_id: 'invoice', livemode: true, payment_intent: null })
const parent = { id: 'parent', email: 'parent@example.com', email_confirmed_at: '2026-01-01', role: 'parent' }
function setup(user = parent, change = {}) {
  const tables = { invoices: [{ ...invoice(), ...change }], students: [{ id: 'child', school_id: 'school', family_id: 'fam', first_name: 'Mira', preferred_name: null, admission_status: 'pending_payment' }], families: [{ id: 'fam', name: 'Parent', email: 'parent@example.com', user_id: null }], schools: [{ id: 'school', operator_id: 'owner' }], school_payment_accounts: [{ school_id: 'school', stripe_account_id: 'acct_school', livemode: true }], invoice_checkouts: [] }
  const db = database(tables)
  const stripe = { accounts: { retrieve: async () => ({ charges_enabled: true, payouts_enabled: true }) }, checkout: { sessions: { retrieve: async () => ({ status: 'open', payment_status: 'unpaid', url: 'https://checkout.stripe.com/reuse' }), expire: async () => {} } } }
  const dependencies = {
    'next/server': { NextResponse: response },
    '@/lib/supabase/server': { createClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) } }) },
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/auth/roles': { getUserRole: u => u?.role },
    '@/lib/stripe': { getStripe: () => stripe, isStripeConfigured: () => true, stripeLiveMode: () => true, createStripeCheckoutSession: async ({ accountId }) => { assert.equal(accountId, 'acct_school'); return { ...session(), payment_status: 'unpaid', status: 'open', url: 'https://checkout.stripe.com/pay' } } },
    '@/lib/payments': payments,
  }
  const sent = [], drafted = []
  const admissionDeps = {
    'server-only': {},
    '@/lib/admission': load('src/lib/admission.ts', { './grades': load('src/lib/grades.ts') }),
    '@/lib/email-templates': { admissionConfirmedEmail: (x) => ({ subject: `${x.childName} admitted`, html: '', text: '' }) },
    '@/lib/email': { sendEmail: async (m) => { sent.push(m); return { sent: true } } },
    '@/lib/close-checkout': { closeCheckout: async () => ({ ok: true }) },
    '@/lib/recurring-billing-server': { draftFirstInvoice: async (...args) => { drafted.push(args) } },
    '@/lib/school-profile': { getSchoolProfile: async () => ({ name: 'School', contactEmail: null, logoUrl: null }) },
    '@/lib/site-origin': { siteOrigin: (origin) => origin },
  }
  const admission = load('src/lib/admission-server.ts', admissionDeps)
  dependencies['@/lib/admission-server'] = admission
  dependencies['@/lib/site-origin'] = admissionDeps['@/lib/site-origin']
  const settle = load('src/lib/settle-payment.ts', dependencies)
  dependencies['@/lib/settle-payment'] = settle
  dependencies['@/lib/close-checkout'] = load('src/lib/close-checkout.ts', { ...dependencies, 'server-only': {} })
  return { tables, db, stripe, dependencies, settle, admission, admissionDeps, sent, drafted }
}
test('invoice amounts require supported currency, finite positive exact minor units', () => {
  assert.equal(payments.paymentAmount('125.25', 'CAD'), 12525)
  for (const amount of [Infinity, NaN, 0, -1, 'abc', 1.001, 1000000]) assert.throws(() => payments.paymentAmount(amount, 'USD'))
  assert.throws(() => payments.paymentAmount(100, 'JPY'))
  assert.equal(payments.literalEmail('a_%@x.com'), 'a\\_\\%@x.com')
})
test('settlement requires exact invoice, school, currency, amount and paid status', () => {
  assert.equal(payments.paymentMatches(session(), invoice()), true)
  for (const patch of [{ payment_status: 'unpaid' }, { amount_total: 1 }, { currency: 'usd' }, { client_reference_id: 'other' }, { metadata: { invoice_id: 'invoice', school_id: 'other' } }]) assert.equal(payments.paymentMatches({ ...session(), ...patch }, invoice()), false)
})
for (const [name, user, change, status] of [
  ['anonymous denied', null, {}, 401],
  ['unverified payer denied', { ...parent, email_confirmed_at: null }, {}, 403],
  ['another parent denied', { ...parent, email: 'other@example.com' }, {}, 403],
  ['student cannot pay by matching email', { ...parent, role: 'student' }, {}, 403],
  ['another school operator denied', { ...parent, id: 'other', role: 'operator' }, {}, 403],
  ['draft invoices denied', parent, { status: 'draft' }, 409],
  ['paid invoices denied', parent, { status: 'paid' }, 409],
  ['void invoices denied', parent, { status: 'void' }, 409],
]) test(name, async () => {
  const { dependencies } = setup(user, change)
  const route = load('src/app/api/invoices/[id]/checkout/route.ts', dependencies)
  assert.equal((await route.POST({}, { params: Promise.resolve({ id: 'invoice' }) })).status, status)
})
test('authorized checkout records connected account and locks invoice before returning URL', async () => {
  const { dependencies, tables } = setup()
  const route = load('src/app/api/invoices/[id]/checkout/route.ts', dependencies)
  const result = await route.POST({}, { params: Promise.resolve({ id: 'invoice' }) })
  assert.equal(result.status, 200)
  assert.equal(result.body.url, 'https://checkout.stripe.com/pay')
  assert.equal(tables.invoice_checkouts[0].stripe_account_id, 'acct_school')
  assert.equal(tables.invoices[0].stripe_checkout_session_id, 'cs_paid')
  assert.equal(tables.invoices[0].status, 'sent')
})
test('checkout reuses open session instead of charging twice', async () => {
  const { dependencies } = setup(parent, { stripe_checkout_session_id: 'cs_open' })
  dependencies['@/lib/stripe'].createStripeCheckoutSession = () => { throw new Error('Must reuse') }
  const route = load('src/app/api/invoices/[id]/checkout/route.ts', dependencies)
  assert.equal((await route.POST({}, { params: Promise.resolve({ id: 'invoice' }) })).body.url, 'https://checkout.stripe.com/reuse')
})
test('school connection and payout readiness required', async () => {
  const { dependencies, tables, stripe } = setup()
  stripe.accounts.retrieve = async () => ({ charges_enabled: true, payouts_enabled: false })
  const route = load('src/app/api/invoices/[id]/checkout/route.ts', dependencies)
  assert.equal((await route.POST({}, { params: Promise.resolve({ id: 'invoice' }) })).status, 409)
  tables.school_payment_accounts.length = 0
  assert.equal((await route.POST({}, { params: Promise.resolve({ id: 'invoice' }) })).status, 409)
})
test('verified settlement is idempotent and rejects different connected account', async () => {
  const { tables, settle } = setup()
  tables.invoice_checkouts.push({ session_id: 'cs_paid', invoice_id: 'invoice', school_id: 'school', stripe_account_id: 'acct_school', livemode: true })
  await assert.rejects(settle.settlePayment(session(), 'acct_other'))
  assert.equal(tables.invoices[0].status, 'sent')
  assert.equal(await settle.settlePayment(session(), 'acct_school'), true)
  const paidAt = tables.invoices[0].paid_at
  assert.equal(await settle.settlePayment(session(), 'acct_school'), true)
  assert.equal(tables.invoices[0].paid_at, paidAt)
})
test('unpaid checkout never marks paid; unrecorded paid checkout retries', async () => {
  const { settle, tables } = setup()
  assert.equal(await settle.settlePayment({ ...session(), payment_status: 'unpaid' }, 'acct_school'), false)
  await assert.rejects(settle.settlePayment(session(), 'acct_school'))
  assert.equal(tables.invoices[0].status, 'sent')
})
test('demo endpoint cannot mutate invoices', async () => {
  const route = load('src/app/api/invoices/[id]/simulate-payment/route.ts', { 'next/server': { NextResponse: response } })
  assert.equal((await route.POST()).status, 410)
})
test('webhook fails closed for missing or forged signatures', async () => {
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test'
  const { dependencies, stripe } = setup()
  stripe.webhooks = { constructEvent: () => { throw new Error('invalid') } }
  const route = load('src/app/api/webhooks/stripe/route.ts', dependencies)
  assert.equal((await route.POST({ headers: new Headers() })).status, 400)
  assert.equal((await route.POST({ headers: new Headers({ 'stripe-signature': 'forged' }), text: async () => '{}' })).status, 400)
  delete process.env.STRIPE_WEBHOOK_SECRET
  assert.equal((await route.POST({ headers: new Headers() })).status, 503)
})
test('signed event database failure requests retry; unsigned success query is never used', async () => {
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test'
  const { dependencies, stripe } = setup()
  stripe.webhooks = { constructEvent: () => ({ type: 'checkout.session.completed', livemode: true, account: 'acct_school', data: { object: session() } }) }
  const route = load('src/app/api/webhooks/stripe/route.ts', dependencies)
  const req = { headers: new Headers({ 'stripe-signature': 'valid' }), text: async () => '{}' }
  assert.equal((await route.POST(req)).status, 503)
  delete process.env.STRIPE_WEBHOOK_SECRET
})
const crypto = await import('node:crypto')
test('OAuth callback requires bound state, consumes it once, and stores no secret tokens', async () => {
  const { dependencies, tables, db, stripe } = setup()
  const state = 'a'.repeat(64)
  tables.stripe_connect_states = [{ state_hash: crypto.createHash('sha256').update(state).digest('hex'), school_id: 'school', user_id: 'owner', expires_at: '2099-01-01' }]
  tables.school_payment_accounts = []
  let exchanges = 0
  stripe.oauth = { token: async () => { exchanges++; return { stripe_user_id: 'acct_connected', livemode: true, scope: 'read_write', access_token: 'must-not-store' } } }
  dependencies['node:crypto'] = crypto
  dependencies['@/lib/payment-access'] = { operatorPayments: async () => ({ admin: db, school: { id: 'school' }, user: { id: 'owner' } }) }
  dependencies['@/lib/stripe'].paymentOrigin = () => 'https://school.example'
  dependencies['next/server'].NextResponse = { ...response, redirect: url => ({ url, cookies: { set() {} } }) }
  const route = load('src/app/api/stripe/connect/callback/route.ts', dependencies)
  const req = { nextUrl: new URL(`https://school.example/callback?state=${state}&code=code`), cookies: { get: () => ({ value: state }) } }
  assert.match((await route.GET(req)).url, /stripe=connected$/)
  assert.equal(exchanges, 1)
  assert.equal(tables.school_payment_accounts[0].stripe_account_id, 'acct_connected')
  assert.equal(tables.school_payment_accounts[0].access_token, undefined)
  assert.match((await route.GET(req)).url, /stripe=failed$/)
  assert.equal(exchanges, 1)
})
test('OAuth invalid and expired states cannot exchange authorization code', async () => {
  const { dependencies, db, stripe, tables } = setup()
  stripe.oauth = { token: () => { throw new Error('Should not exchange') } }
  dependencies['node:crypto'] = crypto
  dependencies['@/lib/payment-access'] = { operatorPayments: async () => ({ admin: db, school: { id: 'school' }, user: { id: 'owner' } }) }
  dependencies['@/lib/stripe'].paymentOrigin = () => 'https://school.example'
  dependencies['next/server'].NextResponse = { ...response, redirect: url => ({ url, cookies: { set() {} } }) }
  const route = load('src/app/api/stripe/connect/callback/route.ts', dependencies)
  const state = 'a'.repeat(64)
  tables.stripe_connect_states = [{ state_hash: crypto.createHash('sha256').update(state).digest('hex'), school_id: 'school', user_id: 'owner', expires_at: '2000-01-01' }]
  for (const value of [state, 'b'.repeat(64), 'é'.repeat(64)]) {
    const req = { nextUrl: new URL(`https://school.example/callback?state=${value}&code=code`), cookies: { get: () => ({ value: state }) } }
    assert.match((await route.GET(req)).url, /stripe=failed$/)
  }
})
test('invoice operations use the operator school and voiding clears a closed checkout', async () => {
  const { dependencies, tables } = setup({ ...parent, id: 'owner', role: 'operator' })
  tables.schools[0].operator_id = 'different-owner'
  tables.school_operators = [{ user_id: 'owner', school_id: 'school', status: 'active' }]
  Object.assign(tables.families[0], { school_id: 'school', status: 'active' })
  tables.families.push({ id: 'other-family', school_id: 'other', email: 'other@example.com', status: 'active' })
  tables.invoices.push({ ...invoice(), id: 'other-invoice', school_id: 'other' })
  dependencies['@/lib/auth/roles'].isOperatorRole = (role) => role === 'operator'
  let checkoutClosed = false
  const route = load('src/app/api/invoices/route.ts', {
    ...dependencies,
    '@/lib/school-context': { getPrimarySchoolContextForUser: async () => ({ schoolId: null }) },
    '@/lib/close-checkout': {
      closeCheckout: async (_admin, current, schoolId, action) => {
        assert.equal(current.stripe_checkout_session_id, 'cs_open')
        assert.equal(schoolId, 'school')
        assert.equal(action, 'cancel')
        return checkoutClosed ? { ok: true } : { ok: false, status: 409, error: 'Checkout could not close.' }
      },
    },
    '@/lib/email': { emailConfigured: () => false },
    '@/lib/invoice-mail-server': { emailInvoices: async () => ({ sent: 0, failed: 0 }) },
    '@/lib/invoice-coverage': load('src/lib/invoice-coverage.ts'),
    '@/lib/site-origin': { siteOrigin: (origin) => origin },
  })
  assert.deepEqual((await route.GET()).body.invoices.map(({ id }) => id), ['invoice'])
  const denied = await route.POST({
    json: async () => ({ family_id: 'other-family', title: 'Tuition', amount: 100, status: 'draft' }),
  })
  assert.equal(denied.status, 400)
  assert.equal(tables.invoices.length, 2)
  const created = await route.POST({
    json: async () => ({ family_id: 'fam', student_id: 'child', title: 'Tuition', amount: 100, status: 'draft' }),
  })
  assert.equal(created.status, 200)
  assert.equal(created.body.invoice.school_id, 'school')
  const req = { json: async () => ({ id: 'invoice', status: 'void' }) }
  for (const patch of [{ school_id: 'other' }, { school_id: 'school', status: 'paid' }, { status: 'sent', stripe_checkout_session_id: 'cs_open' }]) {
    Object.assign(tables.invoices[0], patch)
    const result = await route.PATCH(req)
    // Another school's invoice is simply not found; the others are protected.
    assert.equal(result.status, patch.school_id === 'other' ? 404 : 409)
  }
  assert.equal(tables.invoices[0].stripe_checkout_session_id, 'cs_open')
  checkoutClosed = true
  const result = await route.PATCH(req)
  assert.equal(result.status, 200)
  assert.equal(tables.invoices[0].status, 'void')
  assert.equal(tables.invoices[0].stripe_checkout_session_id, null)
})
function offlineSetup(change = {}) {
  const result = setup({ ...parent, id: 'owner', role: 'operator' }, change)
  result.dependencies['@/lib/payment-access'] = { operatorPayments: async () => ({ admin: result.db, school: { id: 'school' }, user: { id: 'owner' } }) }
  result.dependencies['@/lib/offline-payments'] = load('src/lib/offline-payments.ts')
  result.dependencies['@/lib/email'] = { emailConfigured: () => false }
  result.dependencies['@/lib/email-templates'] = load('src/lib/email-templates.ts', {
    '@/lib/invoice-coverage': load('src/lib/invoice-coverage.ts'),
  })
  result.dependencies['@/lib/school-profile'] = result.admissionDeps['@/lib/school-profile']
  result.db.rpc = async (name, fields) => {
    if (name === 'claim_invoice_offline_receipt') return { data: null }
    assert.equal(name, 'record_invoice_offline_payment')
    const current = result.tables.invoices.find((row) =>
      row.id === fields.p_invoice_id && row.school_id === fields.p_school_id)
    if (!current || current.status !== 'sent' || current.stripe_checkout_session_id !== fields.p_expected_session)
      return { data: { outcome: 'conflict' } }
    const remaining = payments.invoiceBalanceDue(current)
    const amount = fields.p_amount ?? remaining
    Object.assign(current, {
      offline_paid_amount: (current.offline_paid_amount ?? 0) + amount,
      status: amount === remaining ? 'paid' : 'sent',
      paid_at: fields.p_paid_at,
      payment_method: `offline_${fields.p_method}`,
      payment_reference: fields.p_reference,
      payment_note: fields.p_note,
      payment_recorded_by: fields.p_user_id,
      stripe_checkout_session_id: null,
    })
    return { data: { outcome: 'recorded', amount } }
  }
  return { ...result, route: load('src/app/api/invoices/[id]/offline-payment/route.ts', result.dependencies) }
}
const offlineRequest = (patch = {}) => ({ nextUrl: { origin: 'https://app.test' }, json: async () => ({ method: 'bank_transfer', date: '2026-01-01', reference: 'BANK-123', note: 'Private accounting note', ...patch }) })
const invoiceParams = { params: Promise.resolve({ id: 'invoice' }) }
test('offline payment works without Stripe configuration and records method, date, reference and operator', async () => {
  const { route, tables, dependencies } = offlineSetup()
  dependencies['@/lib/stripe'].getStripe = () => null
  const result = await route.POST(offlineRequest(), invoiceParams)
  assert.equal(result.status, 200)
  const paid = tables.invoices[0]
  assert.equal(paid.status, 'paid')
  assert.equal(paid.payment_method, 'offline_bank_transfer')
  assert.equal(paid.payment_reference, 'BANK-123')
  assert.equal(paid.payment_note, 'Private accounting note')
  assert.equal(paid.payment_recorded_by, 'owner')
  assert.equal(paid.paid_at.slice(0, 10), '2026-01-01')
  assert.equal((await route.POST(offlineRequest(), invoiceParams)).status, 409)
})
test('offline payment rejects wrong school, void invoices, future or impossible dates', async () => {
  const { route, tables } = offlineSetup()
  for (const patch of [{ date: '2099-01-01' }, { date: '2026-02-30' }, { method: 'stripe' }, { note: 'a'.repeat(1001) }]) assert.equal((await route.POST(offlineRequest(patch), invoiceParams)).status, 400)
  tables.invoices[0].school_id = 'other'
  assert.equal((await route.POST(offlineRequest(), invoiceParams)).status, 404)
  tables.invoices[0].school_id = 'school'
  tables.invoices[0].status = 'void'
  assert.equal((await route.POST(offlineRequest(), invoiceParams)).status, 409)
})
test('offline recording closes open Stripe checkout before recording and rejects processing payment', async () => {
  const { route, tables, stripe } = offlineSetup({ stripe_checkout_session_id: 'cs_open' })
  tables.invoice_checkouts.push({ session_id: 'cs_open', invoice_id: 'invoice', school_id: 'school', stripe_account_id: 'acct_school' })
  let expired = false
  stripe.checkout.sessions.retrieve = async () => ({ id: 'cs_open', status: 'open', payment_status: 'unpaid' })
  stripe.checkout.sessions.expire = async () => { expired = true }
  assert.equal((await route.POST(offlineRequest(), invoiceParams)).status, 200)
  assert.equal(expired, true)
  Object.assign(tables.invoices[0], { status: 'sent', offline_paid_amount: 0, stripe_checkout_session_id: 'cs_open' })
  stripe.checkout.sessions.retrieve = async () => ({ id: 'cs_open', status: 'complete', payment_status: 'unpaid' })
  assert.equal((await route.POST(offlineRequest(), invoiceParams)).status, 409)
  assert.equal(tables.invoices[0].status, 'sent')
})
test('offline recording fails closed if Stripe checkout cannot expire safely', async () => {
  const { route, tables, stripe } = offlineSetup({ stripe_checkout_session_id: 'cs_open' })
  tables.invoice_checkouts.push({ session_id: 'cs_open', invoice_id: 'invoice', school_id: 'school', stripe_account_id: 'acct_school' })
  stripe.checkout.sessions.expire = async () => { throw new Error('Already paid') }
  assert.equal((await route.POST(offlineRequest(), invoiceParams)).status, 409)
  assert.equal(tables.invoices[0].status, 'sent')
})
test('internal offline payment note and operator identity never reach parent projection', () => {
  const visible = payments.parentInvoice({ ...invoice(), payment_note: 'secret', payment_recorded_by: 'owner', payment_reference: 'BANK-123' })
  assert.equal(visible.payment_note, undefined)
  assert.equal(visible.payment_recorded_by, undefined)
  assert.equal(visible.payment_reference, 'BANK-123')
})

const admissionInvoice = { kind: 'admission', student_id: 'child', title: 'Admission fee: Mira K' }
const paidCheckout = (tables) => tables.invoice_checkouts.push({ session_id: 'cs_paid', invoice_id: 'invoice', school_id: 'school', stripe_account_id: 'acct_school', livemode: true })
test('paying an admission fee through Stripe admits the child once and tells the family', async () => {
  const { tables, settle, sent, drafted } = setup(parent, admissionInvoice)
  paidCheckout(tables)
  assert.equal(await settle.settlePayment(session(), 'acct_school'), true)
  const child = tables.students[0]
  assert.equal(child.admission_status, 'admitted')
  assert.ok(child.admitted_at)
  assert.equal(sent.length, 1)
  assert.equal(sent[0].to, 'parent@example.com')
  assert.equal(drafted.length, 1, 'tuition starts for the family')
  // A retried event finds nothing left to do: no second email, no second draft.
  assert.equal(await settle.settlePayment(session(), 'acct_school'), true)
  assert.equal(sent.length, 1)
  assert.equal(drafted.length, 1)
})
test('a retried Stripe event admits a child whose first admission attempt failed', async () => {
  const { tables, settle } = setup(parent, admissionInvoice)
  paidCheckout(tables)
  await settle.settlePayment(session(), 'acct_school')
  tables.students[0].admission_status = 'pending_payment'
  assert.equal(await settle.settlePayment(session(), 'acct_school'), true)
  assert.equal(tables.students[0].admission_status, 'admitted')
})
test('paying a tuition invoice, or any other invoice, admits no one', async () => {
  for (const change of [{ kind: 'tuition', student_id: 'child' }, { kind: 'other', student_id: 'child' }, { kind: 'admission', student_id: null }]) {
    const { tables, settle } = setup(parent, change)
    paidCheckout(tables)
    assert.equal(await settle.settlePayment(session(), 'acct_school'), true)
    assert.equal(tables.students[0].admission_status, 'pending_payment')
  }
})
test('recording an admission payment by hand admits the child', async () => {
  const { route, tables, sent } = offlineSetup(admissionInvoice)
  const result = await route.POST(offlineRequest(), invoiceParams)
  assert.equal(result.status, 200)
  assert.equal(result.body.warning, undefined)
  assert.equal(tables.students[0].admission_status, 'admitted')
  assert.equal(sent.length, 1)
})
test('recording a payment still succeeds, with a warning, if the child could not be admitted', async () => {
  const { route, tables, dependencies } = offlineSetup(admissionInvoice)
  dependencies['@/lib/admission-server'].admitForPaidInvoice = async () => { throw new Error('down') }
  const result = await route.POST(offlineRequest(), invoiceParams)
  assert.equal(result.status, 200)
  assert.equal(tables.invoices[0].status, 'paid')
  assert.match(result.body.warning, /could not be admitted/)
  assert.equal(tables.students[0].admission_status, 'pending_payment')
})
test('the operator can admit without payment: the open fee is voided and the reason kept', async () => {
  const { tables, admission, db, sent } = setup(parent, admissionInvoice)
  const result = await admission.admitWithoutPayment(db, { schoolId: 'school', studentId: 'child', note: 'Scholarship' })
  assert.deepEqual(result, { ok: true, changed: true })
  assert.equal(tables.invoices[0].status, 'void')
  assert.equal(tables.students[0].admission_status, 'admitted')
  assert.equal(tables.students[0].admission_note, 'Scholarship')
  assert.equal(sent.length, 1)
  const again = await admission.admitWithoutPayment(db, { schoolId: 'school', studentId: 'child', note: null })
  assert.equal(again.ok, false)
  assert.equal(again.status, 409)
})
test('admitting without payment cannot reach a child in another school', async () => {
  const { tables, admission, db } = setup(parent, admissionInvoice)
  const result = await admission.admitWithoutPayment(db, { schoolId: 'other', studentId: 'child', note: null })
  assert.equal(result.status, 404)
  assert.equal(tables.students[0].admission_status, 'pending_payment')
  assert.equal(tables.invoices[0].status, 'sent')
})
test('admitting without payment changes nothing if an online payment is under way', async () => {
  const { tables, admissionDeps, db } = setup(parent, { ...admissionInvoice, stripe_checkout_session_id: 'cs_open' })
  admissionDeps['@/lib/close-checkout'].closeCheckout = async () => ({ ok: false, status: 409, error: 'A Stripe payment is processing.' })
  const admission = load('src/lib/admission-server.ts', admissionDeps)
  const result = await admission.admitWithoutPayment(db, { schoolId: 'school', studentId: 'child', note: null })
  assert.equal(result.ok, false)
  assert.equal(tables.students[0].admission_status, 'pending_payment')
  assert.equal(tables.invoices[0].status, 'sent')
})
