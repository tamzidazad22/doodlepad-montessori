import { NextRequest, NextResponse } from 'next/server'
import { getStripe, stripeLiveMode } from '@/lib/stripe'
import { settlePayment } from '@/lib/settle-payment'
import type Stripe from 'stripe'
export async function POST(req: NextRequest) {
  const stripe = getStripe()
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!stripe || !secret)
    return NextResponse.json({ error: 'Stripe webhook is not configured.' }, { status: 503 })
  const signature = req.headers.get('stripe-signature')
  if (!signature) return NextResponse.json({ error: 'Signature required.' }, { status: 400 })
  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(await req.text(), signature, secret)
  } catch {
    return NextResponse.json({ error: 'Invalid signature.' }, { status: 400 })
  }
  if (event.livemode !== stripeLiveMode())
    return NextResponse.json({ error: 'Wrong payment mode.' }, { status: 400 })
  if (
    event.type === 'checkout.session.completed' ||
    event.type === 'checkout.session.async_payment_succeeded'
  ) {
    const session = event.data.object as Stripe.Checkout.Session
    // Ignore unrelated connected-account checkouts; signed events still require our metadata.
    if (session.metadata?.invoice_id && session.payment_status === 'paid') {
      if (!event.account)
        return NextResponse.json({ error: 'Connected account required.' }, { status: 400 })
      try {
        await settlePayment(session, event.account)
      } catch {
        return NextResponse.json(
          { error: 'Payment confirmation could not be saved. Retry delivery.' },
          { status: 503 },
        )
      }
    }
  }
  return NextResponse.json({ received: true })
}
