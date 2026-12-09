import type Stripe from 'stripe'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStripe } from '@/lib/stripe'
import { paymentMatches } from '@/lib/payments'
import { admitForPaidInvoice } from '@/lib/admission-server'
import { emailConfigured, sendEmail } from '@/lib/email'
import { paymentReceiptEmail } from '@/lib/email-templates'
import { getSchoolProfile } from '@/lib/school-profile'
export async function settlePayment(session: Stripe.Checkout.Session, accountId: string) {
  if (process.env.VERCEL_ENV === 'production' && !session.livemode) throw new Error('Test payments cannot settle production invoices')
  if (session.payment_status !== 'paid') return false
  const admin = createAdminClient()
  const { data: checkout, error } = await admin
    .from('invoice_checkouts')
    .select('*')
    .eq('session_id', session.id)
    .maybeSingle()
  if (error || !checkout) throw new Error('Checkout not recorded yet') // Retry the signed event if checkout creation is still committing.
  if (checkout.stripe_account_id !== accountId || checkout.livemode !== session.livemode)
    throw new Error('Checkout account mismatch')
  const { data: invoice, error: invoiceError } = await admin
    .from('invoices')
    .select('*')
    .eq('id', checkout.invoice_id)
    .eq('school_id', checkout.school_id)
    .single()
  if (invoiceError || !invoice || !paymentMatches(session, invoice))
    throw new Error('Invoice payment mismatch')
  if (invoice.status === 'paid') {
    if (invoice.stripe_checkout_session_id !== session.id)
      throw new Error('Invoice was settled by another payment')
    // A retried event: the invoice is already paid, but the child may not have been admitted yet.
    await admitForPaidInvoice(admin, invoice)
    return true
  }
  if (invoice.status !== 'sent') throw new Error('Invoice is no longer payable')
  if (invoice.stripe_checkout_session_id && invoice.stripe_checkout_session_id !== session.id)
    throw new Error('Invoice checkout changed before settlement')
  const intentId =
    typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id
  let receiptUrl: string | null = null
  if (intentId) {
    const intent = await getStripe()!.paymentIntents.retrieve(
      intentId,
      { expand: ['latest_charge'] },
      { stripeAccount: accountId },
    )
    if (intent.latest_charge && typeof intent.latest_charge !== 'string')
      receiptUrl = intent.latest_charge.receipt_url
  }
  const now = new Date().toISOString()
  const update = admin
    .from('invoices')
    .update({
      status: 'paid',
      paid_at: now,
      updated_at: now,
      stripe_checkout_session_id: session.id,
      stripe_payment_intent_id: intentId || null,
      payment_method: 'stripe',
      receipt_url: receiptUrl,
    })
    .eq('id', invoice.id)
    .eq('school_id', invoice.school_id)
    .eq('status', 'sent')
    .eq('amount', invoice.amount)
    .eq('currency', invoice.currency)
  if (invoice.offline_paid_amount != null) update.eq('offline_paid_amount', invoice.offline_paid_amount)
  const guarded = invoice.stripe_checkout_session_id
    ? update.eq('stripe_checkout_session_id', invoice.stripe_checkout_session_id)
    : update.is('stripe_checkout_session_id', null)
  const { data, error: updateError } = await guarded.select('id').maybeSingle()
  if (updateError) throw new Error('Payment could not be saved')
  if (!data) {
    const { data: settled, error: readError } = await admin
      .from('invoices')
      .select('status,stripe_checkout_session_id')
      .eq('id', invoice.id)
      .single()
    if (
      readError ||
      settled?.status !== 'paid' ||
      settled.stripe_checkout_session_id !== session.id
    )
      throw new Error('Invoice changed during settlement')
  }
  await admitForPaidInvoice(admin, invoice)
  if (emailConfigured() && invoice.parent_email) {
    try {
      const profile = await getSchoolProfile(admin, invoice.school_id)
      const currency = String(invoice.currency || 'USD').toUpperCase()
      const amount = Number(invoice.amount || 0)
      await sendEmail({
        to: invoice.parent_email,
        idempotencyKey: `invoice-receipt/${invoice.id}/${session.id}`,
        replyTo: profile.contactEmail,
        ...paymentReceiptEmail({
          schoolName: profile.name,
          title: invoice.title,
          amount,
          currency,
          url: receiptUrl || `${process.env.NEXT_PUBLIC_SITE_URL || ''}/parents/billing`,
        }),
      })
    } catch (err) {
      console.error('Failed to send payment settlement receipt email:', err)
    }
  }
  return true
}
