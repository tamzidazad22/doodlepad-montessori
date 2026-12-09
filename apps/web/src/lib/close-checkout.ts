import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getStripe } from '@/lib/stripe'
import { settlePayment } from '@/lib/settle-payment'

type Closed = { ok: true } | { ok: false; error: string; status: number }

const WORDS = {
  record: { before: 'recording an offline payment', again: 'recording another payment' },
  credit: { before: 'applying family credit', again: 'applying family credit' },
  cancel: { before: 'cancelling this invoice', again: 'cancelling this invoice' },
} as const

/**
 * Safely ends the Stripe checkout started for an invoice, so the school can then record an offline
 * payment or void the invoice. If the family has already paid, the payment is settled instead and
 * the school is told to refresh. If a payment is still processing, nothing is changed.
 */
export async function closeCheckout(
  admin: SupabaseClient,
  invoice: { id: string; stripe_checkout_session_id: string },
  schoolId: string,
  action: keyof typeof WORDS,
): Promise<Closed> {
  const words = WORDS[action]
  const stripe = getStripe()
  if (!stripe)
    return {
      ok: false,
      status: 409,
      error: `Stripe checkout must be checked before ${words.before}. Please contact support.`,
    }
  const { data: checkout } = await admin
    .from('invoice_checkouts')
    .select('stripe_account_id')
    .eq('session_id', invoice.stripe_checkout_session_id)
    .eq('invoice_id', invoice.id)
    .eq('school_id', schoolId)
    .maybeSingle()
  if (!checkout)
    return {
      ok: false,
      status: 409,
      error: `Checkout record needs review before ${words.before}.`,
    }
  try {
    const options = { stripeAccount: checkout.stripe_account_id as string }
    const session = await stripe.checkout.sessions.retrieve(
      invoice.stripe_checkout_session_id,
      {},
      options,
    )
    if (session.payment_status === 'paid') {
      await settlePayment(session, checkout.stripe_account_id as string)
      return {
        ok: false,
        status: 409,
        error: 'Stripe has already received this payment. Refresh the invoice.',
      }
    }
    if (session.status === 'complete')
      return {
        ok: false,
        status: 409,
        error: `A Stripe payment is processing. Wait for confirmation before ${words.again}.`,
      }
    if (session.status === 'open') await stripe.checkout.sessions.expire(session.id, {}, options)
    return { ok: true }
  } catch {
    return {
      ok: false,
      status: 409,
      error: 'Could not close the Stripe checkout safely. Refresh and try again.',
    }
  }
}
