import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import {
  createStripeCheckoutSession,
  getStripe,
  isStripeConfigured,
  stripeLiveMode,
} from '@/lib/stripe'
import { invoiceBalanceDue } from '@/lib/payments'
import { settlePayment } from '@/lib/settle-payment'
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.email_confirmed_at)
    return NextResponse.json(
      { error: 'Verify your email before paying an invoice.' },
      { status: 403 },
    )
  const admin = createAdminClient()
  const { data: invoice, error } = await admin
    .from('invoices')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error || !invoice) return NextResponse.json({ error: 'Invoice not found.' }, { status: 404 })
  const role = getUserRole(user)
  const { data: school } = await admin
    .from('schools')
    .select('operator_id')
    .eq('id', invoice.school_id)
    .maybeSingle()
  if (
    !(role === 'parent' && user.email?.toLowerCase() === invoice.parent_email.toLowerCase()) &&
    !(role === 'operator' && school?.operator_id === user.id)
  )
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  if (invoice.status !== 'sent')
    return NextResponse.json({ error: 'This invoice is not open for payment.' }, { status: 409 })
  if (!isStripeConfigured())
    return NextResponse.json(
      { error: 'Online payments are not available yet. Contact your school to arrange payment.' },
      { status: 503 },
    )
  const stripe = getStripe()!
  const { data: connection, error: connectionError } = await admin
    .from('school_payment_accounts')
    .select('*')
    .eq('school_id', invoice.school_id)
    .maybeSingle()
  if (connectionError || !connection || connection.livemode !== stripeLiveMode())
    return NextResponse.json(
      { error: 'Your school has not connected Stripe yet. Contact the school to arrange payment.' },
      { status: 409 },
    )
  try {
    const account = await stripe.accounts.retrieve(connection.stripe_account_id)
    if (!account.charges_enabled || !account.payouts_enabled)
      return NextResponse.json(
        { error: 'Your school must finish its Stripe setup before accepting payments.' },
        { status: 409 },
      )
    if (invoice.stripe_checkout_session_id) {
      const previous = await stripe.checkout.sessions.retrieve(
        invoice.stripe_checkout_session_id,
        {},
        { stripeAccount: connection.stripe_account_id },
      )
      if (previous.payment_status === 'paid') {
        await settlePayment(previous, connection.stripe_account_id)
        return NextResponse.json({ paid: true })
      }
      if (previous.status === 'complete')
        return NextResponse.json(
          { error: 'This payment is processing. Please check back shortly.' },
          { status: 409 },
        )
      if (previous.status === 'open' && previous.url)
        return NextResponse.json({ url: previous.url })
    }
    const session = await createStripeCheckoutSession({
      invoice: { ...invoice, amount: invoiceBalanceDue(invoice) },
      accountId: connection.stripe_account_id,
      previousSessionId: invoice.stripe_checkout_session_id,
    })
    const { error: checkoutError } = await admin.from('invoice_checkouts').upsert(
      {
        session_id: session.id,
        invoice_id: invoice.id,
        school_id: invoice.school_id,
        stripe_account_id: connection.stripe_account_id,
        livemode: session.livemode,
      },
      { onConflict: 'session_id', ignoreDuplicates: true },
    )
    if (checkoutError) throw new Error('Checkout could not be recorded')
    const query = admin
      .from('invoices')
      .update({ stripe_checkout_session_id: session.id, updated_at: new Date().toISOString() })
      .eq('id', invoice.id)
      .eq('school_id', invoice.school_id)
      .eq('status', 'sent')
      .eq('amount', invoice.amount)
      .eq('currency', invoice.currency)
    if (invoice.offline_paid_amount != null) query.eq('offline_paid_amount', invoice.offline_paid_amount)
    const guarded = invoice.stripe_checkout_session_id
      ? query.eq('stripe_checkout_session_id', invoice.stripe_checkout_session_id)
      : query.is('stripe_checkout_session_id', null)
    const { data: updated, error: saveError } = await guarded.select('id').maybeSingle()
    if (saveError) throw new Error('Checkout could not be saved')
    if (!updated) {
      const { data: current } = await admin
        .from('invoices')
        .select('status,stripe_checkout_session_id')
        .eq('id', invoice.id)
        .single()
      if (current?.status !== 'sent' || current.stripe_checkout_session_id !== session.id) {
        await stripe.checkout.sessions.expire(
          session.id,
          {},
          { stripeAccount: connection.stripe_account_id },
        )
        return NextResponse.json(
          { error: 'The invoice changed. Refresh before paying.' },
          { status: 409 },
        )
      }
    }
    if (!session.url) throw new Error('Checkout URL unavailable')
    return NextResponse.json({ url: session.url })
  } catch {
    return NextResponse.json(
      { error: 'Could not open secure checkout. Please try again or contact your school.' },
      { status: 503 },
    )
  }
}
