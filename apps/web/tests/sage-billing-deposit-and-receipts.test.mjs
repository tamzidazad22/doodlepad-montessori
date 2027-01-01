import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as jsxRuntime from 'react/jsx-runtime'
import { fakeDatabase, loadTypescript } from './helpers/load-typescript.mjs'

const file = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))
const source = (path) => readFileSync(file(path), 'utf8')
const payments = loadTypescript(file('src/lib/payments.ts'))
const offlinePayments = loadTypescript(file('src/lib/offline-payments.ts'))
const roles = loadTypescript(file('src/lib/auth/roles.ts'))
const next = { NextResponse: { json: Response.json } }
const familyId = 'a0000000-0000-0000-0000-000000000001'
const invoiceId = 'a0000000-0000-0000-0000-000000000002'
const requestId = 'a0000000-0000-0000-0000-000000000003'
const schoolId = 'a0000000-0000-0000-0000-000000000004'
const origin = 'https://school.example'
const params = (id) => ({ params: Promise.resolve({ id }) })

test('records holding deposits as ledger credits and applies them to the selected family invoice', async () => {
  const sql = source('../../supabase/migrations/20261201_sage_family_credit.sql')
  assert.match(sql, /credit_balance numeric\(12,2\) GENERATED ALWAYS AS \(holding_balance \+ advance_balance\)/)
  assert.match(sql, /WHEN 'holding_deposit' THEN\s+v_holding_change := p_amount/)
  assert.match(sql, /v_holding_change := -p_amount - v_advance_change/)
  assert.match(sql, /amount = amount - p_amount,\s+credit_applied_amount = credit_applied_amount \+ p_amount/)
  assert.match(sql, /holding_balance = holding_balance \+ v_holding_change,\s+advance_balance = advance_balance \+ v_advance_change/)
  assert.match(sql, /v_invoice\.stripe_checkout_session_id IS DISTINCT FROM p_expected_session/)
  assert.match(sql, /NEW\.amount := NEW\.amount - v_amount/)
  assert.match(sql, /'restore_credit', OLD\.id, v_holding, v_advance/)

  const calls = []
  const closed = []
  const entries = []
  const invoice = {
    id: invoiceId, school_id: schoolId, family_id: familyId, amount: 950, status: 'sent',
    currency: 'USD', stripe_checkout_session_id: 'cs_first',
  }
  let actor = 'operator'
  const route = loadTypescript(file('src/app/api/families/[id]/credit/route.ts'), {
    'next/server': next,
    '@/lib/auth/operator': {
      requireFamilyManager: async (id) => {
        assert.equal(id, familyId)
        return { actor, family: { school_id: schoolId }, user: { id: 'user', email_confirmed_at: 'yes' } }
      },
    },
    '@/lib/supabase/admin': {
      createAdminClient: () => ({
        ...fakeDatabase({ invoices: [invoice], family_credit_ledger: entries }),
        rpc: async (name, input) => {
          assert.equal(name, 'record_family_credit')
          calls.push(input)
          entries.push({ family_id: input.p_family_id, request_id: input.p_request_id })
          return {
            error: null,
            data: input.p_type === 'holding_deposit'
              ? { entry: { type: 'holding_deposit' }, accounts: [{ credit_balance: 300 }], invoice: null }
              : {
                  entry: { type: 'apply_credit' },
                  accounts: [{ credit_balance: 175 }],
                  invoice: { id: invoiceId, amount: 825, credit_applied_amount: 125, status: 'sent' },
                },
          }
        },
      }),
    },
    '@/lib/family-credit-server': {
      loadCreditAccounts: async () => ({ accounts: [{ currency: 'USD', credit_balance: 300 }] }),
    },
    '@/lib/close-checkout': {
      closeCheckout: async (_db, candidate) => {
        closed.push(candidate.stripe_checkout_session_id)
        return { ok: true }
      },
    },
    '@/lib/payments': payments,
    '@/lib/admission-server': {},
    '@/lib/site-origin': { siteOrigin: (value) => value },
  })
  const post = (body) => route.POST({
    json: async () => ({ currency: 'USD', request_id: requestId, ...body }),
    nextUrl: { origin },
  }, params(familyId))

  const deposit = await post({ action: 'holding_deposit', amount: '300.00' })
  assert.equal(deposit.status, 200)
  assert.deepEqual(await deposit.json(), {
    entry: { type: 'holding_deposit' },
    accounts: [{ credit_balance: 300 }],
    invoice: null,
  })
  assert.deepEqual(calls[0], {
    p_family_id: familyId, p_school_id: schoolId, p_actor_id: 'user',
    p_type: 'holding_deposit', p_amount: 300, p_currency: 'USD', p_invoice_id: null,
    p_expected_session: null, p_reference: null, p_request_id: requestId,
  })

  actor = 'parent'
  assert.equal((await post({ action: 'refund_deposit', amount: '100.00' })).status, 403)
  assert.equal(calls.length, 1)
  const credit = {
    action: 'apply_credit', amount: '125.00', invoice_id: invoiceId,
    request_id: 'a0000000-0000-0000-0000-000000000005',
  }
  invoice.family_id = 'a0000000-0000-0000-0000-000000000006'
  assert.equal((await post(credit)).status, 404)
  assert.deepEqual(closed, [])
  invoice.family_id = familyId
  const apply = await post(credit)
  assert.equal(apply.status, 200)
  assert.deepEqual(await apply.json(), {
    entry: { type: 'apply_credit' },
    accounts: [{ credit_balance: 175 }],
    invoice: { id: invoiceId, amount: 825, credit_applied_amount: 125, status: 'sent' },
  })
  assert.equal(calls[1].p_invoice_id, invoiceId)
  assert.equal(calls[1].p_amount, 125)
  assert.equal(calls[1].p_expected_session, 'cs_first')
  invoice.stripe_checkout_session_id = 'cs_after_credit'
  assert.equal((await post(credit)).status, 200)
  assert.deepEqual(closed, ['cs_first'])
})

test('logs a partial check payment with its number, private scan, and receipt email by default', async () => {
  const invoices = [{
    id: invoiceId, school_id: schoolId, amount: 950, offline_paid_amount: 0, currency: 'USD',
    parent_email: 'parent@example.com', status: 'sent', stripe_checkout_session_id: null, title: 'Tuition',
  }]
  const receipts = []
  const uploads = []
  const emails = []
  const db = fakeDatabase({ invoices, invoice_offline_payments: receipts })
  const admin = {
    ...db,
    storage: {
      from(bucket) {
        assert.equal(bucket, 'invoice-check-photos')
        return {
          async upload(path, photo, options) {
            uploads.push({ path, photo, options })
            return { error: null }
          },
        }
      },
    },
    async rpc(name, input) {
      if (name === 'claim_invoice_offline_receipt') {
        assert.deepEqual(input, { p_payment_id: requestId, p_invoice_id: invoiceId })
        const attemptedAt = '2026-01-01T12:30:00Z'
        receipts[0].receipt_attempted_at = attemptedAt
        return { data: attemptedAt, error: null }
      }
      assert.equal(name, 'record_invoice_offline_payment')
      assert.equal(input.p_payment_id, requestId)
      assert.equal(input.p_check_number, '00428')
      assert.equal(input.p_check_photo_path, uploads[0].path)
      assert.equal(input.p_amount, 200)
      assert.equal(input.p_send_receipt, true)
      receipts.push({ id: requestId, invoice_id: invoiceId, receipt_delivery: 'pending' })
      invoices[0].offline_paid_amount += input.p_amount
      return { data: { outcome: 'recorded', amount: input.p_amount }, error: null }
    },
  }
  const route = loadTypescript(file('src/app/api/invoices/[id]/offline-payment/route.ts'), {
    'next/server': next,
    '@/lib/payment-access': { operatorPayments: async () => ({ admin, school: { id: schoolId }, user: { id: 'operator' } }) },
    '@/lib/close-checkout': {},
    '@/lib/admission-server': {},
    '@/lib/site-origin': { siteOrigin: (value) => value },
    '@/lib/payments': payments,
    '@/lib/offline-payments': offlinePayments,
    '@/lib/email': {
      emailConfigured: () => true,
      sendEmail: async (message) => { emails.push(message); return { sent: true } },
    },
    '@/lib/email-templates': { paymentReceiptEmail: (message) => message },
    '@/lib/school-profile': { getSchoolProfile: async () => ({ name: 'Sage Montessori' }) },
  })
  const form = new FormData()
  form.set('method', 'check')
  form.set('date', '2026-01-01')
  form.set('amount', '200')
  form.set('request_id', requestId)
  form.set('check_photo', new File(['%PDF-1.7'], 'check.pdf', { type: 'application/pdf' }))
  const submit = () => route.POST({
    headers: new Headers({ 'content-type': 'multipart/form-data' }),
    formData: async () => form,
    nextUrl: { origin },
  }, params(invoiceId))

  assert.equal((await submit()).status, 400)
  assert.equal(uploads.length, 0)
  form.set('check_number', '00428')
  const response = await submit()
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.receiptId, requestId)
  assert.equal(result.invoice.status, 'sent')
  assert.equal(payments.invoiceBalanceDue(result.invoice), 750)
  assert.equal(uploads.length, 1)
  assert.match(uploads[0].path, new RegExp(`^${schoolId}/${invoiceId}/[a-f0-9-]+\\.pdf$`))
  assert.deepEqual(uploads[0].options, { contentType: 'application/pdf' })
  assert.equal(receipts[0].receipt_delivery, 'sent')
  assert.equal(emails[0].to, 'parent@example.com')
  assert.equal(emails[0].url, `${origin}/parents/billing/receipt/${requestId}`)
})

test('uses the saved sliding scale monthly rate as family tuition instead of the per-child default', () => {
  const billing = loadTypescript(file('src/lib/billing.ts'))
  const profile = loadTypescript(file('src/lib/family-billing-profile.ts'), { '@/lib/billing': billing })
  const stored = profile.serializeFamilyBillingProfile({
    ...profile.getDefaultBillingProfile(familyId),
    tier: 'tier_2',
    discountPercent: 25,
    slidingScaleMonthlyRate: 950,
  })
  const result = profile.calculateFamilyNetTuition({
    profile: profile.parseFamilyBillingProfile(stored, familyId),
    totalBaseTuition: 2400,
    activeChildCount: 2,
  })
  assert.equal(result.baseTuition, 950)
  assert.equal(result.netParentDue, 950)
  assert.equal(result.discountAmount, 0)
  assert.match(source('src/lib/recurring-billing-server.ts'), /draft\.amount = .*netParentDue/)
})

test('formats explicit coverage on parent invoice and receipt summaries using calendar dates', () => {
  const coverage = loadTypescript(file('src/lib/invoice-coverage.ts'))
  const november = coverage.monthlyInvoiceCoverage('2026-11-01')
  assert.deepEqual(november, { period_start: '2026-11-01', period_end: '2026-11-30' })
  assert.equal(coverage.invoiceCoverageLabel(november), 'Coverage Period: Nov 1, 2026 – Nov 30, 2026')
  assert.equal(coverage.parseInvoiceCoverage('2026-02-29', '2026-03-01'), null)
  assert.equal(coverage.invoiceCoverageLabel({ period_start: '2026-11-01' }), null)
  const parentBilling = 'src/app/(dashboard)/parents/billing'
  const { ReceiptSummary } = loadTypescript(file(`${parentBilling}/ReceiptSummary.tsx`), {
    'react/jsx-runtime': jsxRuntime,
    '@/components/brand/SchoolBrand': { SchoolBrand: () => null, PoweredByDoodlepad: () => null },
    '@/lib/invoice-coverage': coverage,
    '@/lib/billing': loadTypescript(file('src/lib/billing.ts')),
    '@/lib/offline-payments': offlinePayments,
  })
  const receipt = renderToStaticMarkup(createElement(ReceiptSummary, {
    invoice: { id: invoiceId, title: 'Tuition', currency: 'USD', amount: 950, ...november },
  }))
  assert.match(receipt, /Coverage Period: Nov 1, 2026 – Nov 30, 2026/)
  assert.match(source(`${parentBilling}/ParentBilling.tsx`), /invoiceCoverageLabel\(/)
})

test('operator billing receipt modal uses Radix UI Dialog and preserves paid amount', () => {
  const opBillingSource = source('src/app/(dashboard)/billing/OperatorBilling.tsx')
  const toReceiptFn = opBillingSource.match(/function toReceiptInvoice[\s\S]*?\n  \}/)?.[0]
  assert.ok(toReceiptFn, 'toReceiptInvoice function must be defined')
  assert.doesNotMatch(
    toReceiptFn,
    /invoiceBalanceDue/,
    'toReceiptInvoice must not use invoiceBalanceDue which zeroes paid amount',
  )
  assert.match(
    opBillingSource,
    /<Dialog open=\{!!selectedReceipt\} onOpenChange=\{\(open\) => !open && setSelectedReceipt\(null\)\}>/,
    'Receipt modal must be wrapped in standard Radix UI Dialog',
  )
  assert.match(
    opBillingSource,
    /<DialogContent className="max-w-lg max-h-\[90vh\] overflow-y-auto p-0">/,
    'DialogContent must match specified classes and portal properly',
  )
  assert.match(
    opBillingSource,
    /window\.open\(url, '_blank', 'noopener,noreferrer'\)/,
    'Open in new window must handle external and internal receipt URLs',
  )
})

test('authorizes platform admins, school owners, co-operators, and staff for receipt viewing', async () => {
  const notFoundError = new Error('NOT_FOUND')
  const invoices = [
    {
      id: 'inv-rec-1',
      school_id: schoolId,
      status: 'paid',
      amount: 950,
      currency: 'USD',
      parent_email: 'parent@example.com',
      title: 'Tuition',
      payment_method: 'stripe',
      receipt_url: 'https://pay.stripe.com/receipts/test_123',
    },
    { id: 'inv-unpaid', school_id: schoolId, status: 'sent', amount: 400, currency: 'USD', parent_email: 'parent@example.com', title: 'December tuition', payment_method: null },
    { id: 'inv-partial', school_id: schoolId, status: 'sent', amount: 1000, offline_paid_amount: 300, currency: 'USD', parent_email: 'parent@example.com', title: 'January tuition', payment_method: null },
    { id: 'inv-stripe-rest', school_id: schoolId, status: 'paid', amount: 1000, offline_paid_amount: 300, currency: 'USD', parent_email: 'parent@example.com', title: 'February tuition', payment_method: 'stripe' },
  ]
  const invoice_offline_payments = [
    { id: 'pay-partial', invoice_id: 'inv-partial', amount: 300, method: 'check', paid_at: '2026-11-20', check_number: '1042' },
  ]
  const schools = [{ id: schoolId, operator_id: 'owner-operator-id', name: 'Sage Montessori', module_visibility: { billing: true } }]
  const school_operators = [
    { id: 'op-mem-1', school_id: schoolId, user_id: 'co-op-user-id', email: 'noop@example.com', status: 'active' },
    { id: 'op-mem-2', school_id: schoolId, user_id: null, email: 'co-op-by-email@example.com', status: 'active' },
  ]
  const staff_members = [
    { id: 'staff-1', school_id: schoolId, user_id: 'staff-user-id', email: 'staff@example.com', status: 'active' },
    { id: 'staff-2', school_id: schoolId, user_id: null, email: 'guide@example.com', status: 'active' },
  ]

  const db = fakeDatabase({ invoices, invoice_offline_payments, schools, school_operators, staff_members })
  const adminClient = {
    ...db,
    from(table) {
      const q = db.from(table)
      return Object.assign(q, { overrideTypes: () => q })
    },
  }

  let currentUser = { id: 'owner-operator-id', email: 'owner@example.com', role: 'operator' }
  const receiptPage = loadTypescript(file('src/app/(dashboard)/parents/billing/receipt/[id]/page.tsx'), {
    'react/jsx-runtime': jsxRuntime,
    'next/navigation': {
      notFound: () => { throw notFoundError },
      redirect: (url) => { throw new Error(`REDIRECT:${url}`) },
    },
    'next/link': {
      default: ({ children, href, className }) => createElement('a', { href, className }, children),
    },
    '@/lib/admission-access': { isMissingColumn: () => false },
    '@/lib/supabase/server': {
      createClient: async () => ({
        auth: { getUser: async () => ({ data: { user: currentUser } }) },
      }),
    },
    '@/lib/supabase/admin': {
      createAdminClient: () => adminClient,
    },
    '@/lib/auth/roles': {
      getUserRole: (u) => u.role || 'operator',
    },
    '@/lib/school-context': {
      // Mirrors the real helper, which also matches teacher guides by email.
      getSchoolIdsForUser: async (u) => (u?.email === 'fallback-guide@example.com' ? [schoolId] : u?.schoolIds || []),
    },
    '@/lib/school-profile': {
      getSchoolProfile: async () => ({ name: 'Sage Montessori', logoUrl: null }),
    },
    '@/lib/billing': loadTypescript(file('src/lib/billing.ts')),
    '../../ReceiptSummary': {
      ReceiptSummary: ({ invoice }) => createElement('div', { 'data-receipt-amount': invoice.amount }, `Receipt for ${invoice.amount}`),
    },
    './PrintReceiptButton': {
      PrintReceiptButton: () => createElement('button', null, 'Print'),
    },
  })

  const openReceipt = (id) => receiptPage.default({ params: Promise.resolve({ id }) })

  // 1. School owner operator
  currentUser = { id: 'owner-operator-id', email: 'owner@example.com', role: 'operator' }
  const ownerPage = await openReceipt('inv-rec-1')
  const ownerHtml = renderToStaticMarkup(ownerPage)
  assert.match(ownerHtml, /Receipt for 950/, 'Receipt must show the full paid amount (950) instead of 0')
  assert.match(ownerHtml, /Stripe receipt/, 'Receipt page should link to Stripe receipt when present')

  // 2. Co-operator in school_operators by user_id
  currentUser = { id: 'co-op-user-id', email: 'other@example.com', role: 'operator' }
  const coOpUserPage = await openReceipt('inv-rec-1')
  assert.match(renderToStaticMarkup(coOpUserPage), /Receipt for 950/)

  // 3. Co-operator in school_operators by email
  currentUser = { id: 'random-uuid-1', email: 'co-op-by-email@example.com', email_confirmed_at: '2026-01-01', role: 'operator' }
  const coOpEmailPage = await openReceipt('inv-rec-1')
  assert.match(renderToStaticMarkup(coOpEmailPage), /Receipt for 950/)

  // 4. Staff member by user_id
  currentUser = { id: 'staff-user-id', email: 'other@example.com', role: 'teacher_guide' }
  const staffUserPage = await openReceipt('inv-rec-1')
  assert.match(renderToStaticMarkup(staffUserPage), /Receipt for 950/)

  // 5. Staff member by email
  currentUser = { id: 'random-uuid-2', email: 'guide@example.com', email_confirmed_at: '2026-01-01', role: 'teacher_guide' }
  const staffEmailPage = await openReceipt('inv-rec-1')
  assert.match(renderToStaticMarkup(staffEmailPage), /Receipt for 950/)

  // 6. Platform admin
  currentUser = { id: 'admin-uuid', email: 'admin@doodlepad.ai', role: 'admin' }
  const adminPage = await openReceipt('inv-rec-1')
  assert.match(renderToStaticMarkup(adminPage), /Receipt for 950/)

  // 7. Parent with matching email
  currentUser = { id: 'parent-uuid', email: 'parent@example.com', email_confirmed_at: '2026-01-01', role: 'parent' }
  const parentPage = await openReceipt('inv-rec-1')
  assert.match(renderToStaticMarkup(parentPage), /Receipt for 950/)

  // 8. Unauthorized user (different school/unrelated operator) throws notFound
  currentUser = { id: 'unrelated-id', email: 'stranger@example.com', role: 'operator' }
  await assert.rejects(openReceipt('inv-rec-1'), (err) => err === notFoundError)

  // 9. Unauthorized parent (different email) throws notFound
  currentUser = { id: 'other-parent-id', email: 'impostor@example.com', email_confirmed_at: '2026-01-01', role: 'parent' }
  await assert.rejects(openReceipt('inv-rec-1'), (err) => err === notFoundError)

  const denied = (id = 'inv-rec-1') => assert.rejects(openReceipt(id), (err) => err === notFoundError)

  // 10. Email matches grant nothing until the address is confirmed
  currentUser = { id: 'parent-uuid', email: 'parent@example.com', email_confirmed_at: null, role: 'parent' }
  await denied()
  currentUser = { id: 'random-uuid-1', email: 'co-op-by-email@example.com', email_confirmed_at: null, role: 'operator' }
  await denied()
  currentUser = { id: 'random-uuid-2', email: 'guide@example.com', email_confirmed_at: null, role: 'teacher_guide' }
  await denied()
  currentUser = { id: 'random-uuid-3', email: 'fallback-guide@example.com', email_confirmed_at: null, role: 'teacher_guide' }
  await denied()
  currentUser = { id: 'random-uuid-3', email: 'fallback-guide@example.com', email_confirmed_at: '2026-01-01', role: 'teacher_guide' }
  assert.match(renderToStaticMarkup(await openReceipt('inv-rec-1')), /Receipt for 950/)

  // 11. Matches by user id need no confirmed email
  currentUser = { id: 'co-op-user-id', email: 'other@example.com', email_confirmed_at: null, role: 'operator' }
  assert.match(renderToStaticMarkup(await openReceipt('inv-rec-1')), /Receipt for 950/)
  currentUser = { id: 'staff-user-id', email: 'other@example.com', email_confirmed_at: null, role: 'teacher_guide' }
  assert.match(renderToStaticMarkup(await openReceipt('inv-rec-1')), /Receipt for 950/)

  // 12. Retired student accounts and kiosk PIN identities never reach the staff checks, even with a
  // school membership: Phase 0 role resolution maps them to the least-privileged parent role.
  for (const retired of [
    { id: 'student-uuid', email: 'student@example.com', email_confirmed_at: '2026-01-01', app_metadata: { role: 'student' } },
    { id: 'kiosk-uuid', email: 'kiosk-child@students.doodlepad.invalid', email_confirmed_at: '2026-01-01', app_metadata: {} },
  ]) {
    const role = roles.getUserRole(retired)
    assert.equal(role, 'parent', retired.id)
    currentUser = { ...retired, role, schoolIds: [schoolId] }
    await denied()
  }

  // 13. An unpaid invoice is not a receipt, for staff or parents
  currentUser = { id: 'owner-operator-id', email: 'owner@example.com', role: 'operator' }
  await denied('inv-unpaid')
  await denied('inv-partial')
  currentUser = { id: 'parent-uuid', email: 'parent@example.com', email_confirmed_at: '2026-01-01', role: 'parent' }
  await denied('inv-unpaid')

  // 14. Receipts show what was actually paid: an offline part-payment, or Stripe's share of the rest
  assert.match(renderToStaticMarkup(await openReceipt('pay-partial')), /Receipt for 300/)
  assert.match(renderToStaticMarkup(await openReceipt('inv-stripe-rest')), /Receipt for 700/)

  // 15. A school with billing switched off shows no receipts
  schools[0].module_visibility = { billing: false }
  await denied()
  currentUser = { id: 'owner-operator-id', email: 'owner@example.com', role: 'operator' }
  await denied()
  currentUser = { id: 'admin-uuid', email: 'admin@doodlepad.ai', role: 'admin' }
  assert.match(renderToStaticMarkup(await openReceipt('inv-rec-1')), /Receipt for 950/)
  schools[0].module_visibility = { billing: true }
})

