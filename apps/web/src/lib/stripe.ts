import Stripe from 'stripe'
import { paymentAmount } from '@/lib/payments'
let stripeInstance: Stripe | null = null
export function getStripe(): Stripe | null {
  if (!process.env.STRIPE_SECRET_KEY) return null
  return (stripeInstance ||= new Stripe(process.env.STRIPE_SECRET_KEY, {
    appInfo: { name: 'Doodlepad Microschool', version: '1.0.0' },
  }))
}
export function isStripeConfigured() {
  if (process.env.VERCEL_ENV === 'production' && !stripeLiveMode()) return false
  return Boolean(
    process.env.STRIPE_SECRET_KEY &&
    process.env.STRIPE_CONNECT_CLIENT_ID &&
    process.env.STRIPE_WEBHOOK_SECRET &&
    process.env.PAYMENTS_APP_URL,
  )
}
export function stripeLiveMode() {
  return Boolean(
    process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_') ||
    process.env.STRIPE_SECRET_KEY?.startsWith('rk_live_'),
  )
}
export function paymentOrigin() {
  const url = new URL(process.env.PAYMENTS_APP_URL || 'https://doodlepad-microschool.vercel.app')
  if (
    url.protocol !== 'https:' &&
    !(process.env.NODE_ENV !== 'production' && url.hostname === 'localhost')
  )
    throw new Error('Payment return URL must use HTTPS.')
  return url.origin
}
export type InvoicePaymentDetails = {
  id: string
  school_id: string
  title: string
  description?: string | null
  amount: number
  currency: string
  parent_email: string
}
export async function createStripeCheckoutSession({
  invoice,
  accountId,
  previousSessionId,
}: {
  invoice: InvoicePaymentDetails
  accountId: string
  previousSessionId: string | null
}) {
  const stripe = getStripe()
  if (!stripe || !isStripeConfigured())
    throw new Error('Online payments are not available yet. Contact your school.')
  const origin = paymentOrigin()
  const minorAmount = paymentAmount(invoice.amount, invoice.currency)
  const metadata = { invoice_id: invoice.id, school_id: invoice.school_id }
  return stripe.checkout.sessions.create(
    {
      mode: 'payment',
      allowed_payment_method_types: ['card'],
      customer_email: invoice.parent_email,
      client_reference_id: invoice.id,
      metadata,
      payment_intent_data: { metadata, receipt_email: invoice.parent_email },
      line_items: [
        {
          price_data: {
            currency: invoice.currency.toLowerCase(),
            unit_amount: minorAmount,
            product_data: {
              name: invoice.title,
              ...(invoice.description ? { description: invoice.description } : {}),
            },
          },
          quantity: 1,
        },
      ],
      success_url: `${origin}/parents/billing?payment=returned&invoice_id=${invoice.id}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/parents/billing?payment=cancelled`,
    },
    {
      stripeAccount: accountId,
      idempotencyKey: `invoice-${invoice.id}-${previousSessionId || 'first'}-${invoice.currency.toLowerCase()}-${minorAmount}`,
    },
  )
}
