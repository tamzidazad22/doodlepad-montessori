import { NextRequest, NextResponse } from 'next/server'
import { requireFamilyManager } from '@/lib/auth/operator'
import { createAdminClient } from '@/lib/supabase/admin'
import { loadCreditAccounts } from '@/lib/family-credit-server'
import { invoiceBalanceDue, paymentAmount } from '@/lib/payments'
import { closeCheckout } from '@/lib/close-checkout'
import { admitForPaidInvoice } from '@/lib/admission-server'
import { siteOrigin } from '@/lib/site-origin'

type Params = { params: Promise<{ id: string }> }

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params
  if (!uuid.test(id)) return fail('Family not found.', 404)
  const access = await requireFamilyManager(id)
  if ('error' in access) return fail(access.error, access.status)
  const { accounts, error } = await loadCreditAccounts(createAdminClient(), [id])
  if (error) return fail('The credit balance could not be loaded.', 503)
  return NextResponse.json({ accounts })
}

export async function POST(req: NextRequest, { params }: Params) {
  const { id } = await params
  if (!uuid.test(id)) return fail('Family not found.', 404)
  const access = await requireFamilyManager(id)
  if ('error' in access) return fail(access.error, access.status)
  const body = await req.json().catch(() => null)
  const action = body?.action
  if (!['holding_deposit', 'advance_payment', 'apply_credit', 'refund_deposit'].includes(action))
    return fail('Choose a credit action.', 400)
  if (access.actor === 'parent' && (action !== 'apply_credit' || !access.user.email_confirmed_at))
    return fail('The school manages deposits, advance payments and refunds.', 403)

  const currency = typeof body.currency === 'string' ? body.currency.trim().toUpperCase() : ''
  const reference = typeof body.reference === 'string' ? body.reference.trim() : ''
  if (reference.length > 200) return fail('Keep the reference under 200 characters.', 400)
  if (typeof body.request_id !== 'string' || !uuid.test(body.request_id))
    return fail('A valid request ID is required.', 400)
  if (action === 'apply_credit' && (typeof body.invoice_id !== 'string' || !uuid.test(body.invoice_id)))
    return fail('Choose an invoice for this credit.', 400)
  if (typeof body.amount !== 'number' && typeof body.amount !== 'string')
    return fail('Enter a positive amount with at most two decimal places.', 400)
  let amount: number
  try {
    amount = paymentAmount(body.amount, currency || 'USD') / 100
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'Invalid amount.', 400)
  }

  const admin = createAdminClient()
  let expectedSession: string | null = null
  if (action === 'apply_credit') {
    const { data: invoice, error } = await admin
      .from('invoices')
      .select('id, family_id, parent_email, currency, status, amount, offline_paid_amount, stripe_checkout_session_id')
      .eq('id', body.invoice_id)
      .eq('school_id', access.family.school_id)
      .maybeSingle()
    if (error) return fail('The invoice could not be loaded.', 503)
    if (!invoice || (invoice.family_id
      ? invoice.family_id !== id
      : invoice.parent_email.toLowerCase() !== access.family.email.toLowerCase()))
      return fail('Invoice not found for this family.', 404)
    if (invoice.status === 'sent' && invoice.stripe_checkout_session_id) {
      // A retry of a successful credit must not close a checkout started since that credit posted.
      const { data: existing, error: lookupError } = await admin
        .from('family_credit_ledger')
        .select('id')
        .eq('family_id', id)
        .eq('request_id', body.request_id)
        .maybeSingle()
      if (lookupError) return fail('The credit transaction could not be checked.', 503)
      if (!existing) {
        const invoiceCurrency = String(invoice.currency || 'USD').toUpperCase()
        if (currency && currency !== invoiceCurrency)
          return fail('The credit currency must match the invoice.', 400)
        if (amount > invoiceBalanceDue(invoice))
          return fail('The credit exceeds the amount due on this invoice.', 409)
        const { accounts, error: balanceError } = await loadCreditAccounts(admin, [id])
        if (balanceError) return fail('The credit balance could not be loaded.', 503)
        if (amount > Number(accounts.find((account) => account.currency === invoiceCurrency)?.credit_balance ?? 0))
          return fail('The credit exceeds the available balance.', 409)
        const closed = await closeCheckout(
          admin,
          { id: invoice.id, stripe_checkout_session_id: invoice.stripe_checkout_session_id },
          access.family.school_id,
          'credit',
        )
        if (!closed.ok) return fail(closed.error, closed.status)
        expectedSession = invoice.stripe_checkout_session_id
      }
    }
  }
  const { data, error } = await admin.rpc('record_family_credit', {
    p_family_id: id,
    p_school_id: access.family.school_id,
    p_actor_id: access.user.id,
    p_type: action,
    p_amount: amount,
    p_currency: currency || null,
    p_invoice_id: action === 'apply_credit' ? body.invoice_id : null,
    p_expected_session: expectedSession,
    p_reference: reference || null,
    p_request_id: body.request_id,
  })
  if (error) {
    if (error.code === 'P0002') return fail(error.message, 404)
    if (error.code === '22023') return fail(error.message, 400)
    if (error.code === 'P0001') return fail(error.message, 409)
    if (error.code === '23505') return fail('This request already recorded a different transaction.', 409)
    return fail('The credit transaction could not be saved.', 503)
  }
  if (data.invoice?.status === 'paid') {
    try {
      await admitForPaidInvoice(admin, data.invoice, siteOrigin(req.nextUrl.origin))
    } catch {
      return NextResponse.json({
        ...data,
        warning: 'Credit was applied. The school can finish admitting the child from the family page.',
      })
    }
  }
  return NextResponse.json(data)
}
