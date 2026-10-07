import { NextRequest, NextResponse } from 'next/server'
import { getStripe } from '@/lib/stripe'
import { createAdminClient } from '@/lib/supabase/admin'
import type Stripe from 'stripe'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const stripe = getStripe()
  if (!stripe) {
    return NextResponse.json({ error: 'Stripe is not configured' }, { status: 503 })
  }

  const signature = req.headers.get('stripe-signature')
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET

  let event: Stripe.Event

  try {
    const rawBody = await req.text()

    if (webhookSecret && signature) {
      event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret)
    } else {
      // In development / testing without webhook secret verification
      event = JSON.parse(rawBody) as Stripe.Event
    }
  } catch (err: any) {
    console.error('Webhook signature verification failed:', err.message)
    return NextResponse.json({ error: `Webhook Error: ${err.message}` }, { status: 400 })
  }

  const admin = createAdminClient()

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session
      const invoiceId = session.metadata?.invoice_id || session.client_reference_id

      if (invoiceId) {
        const paymentIntentId = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id
        const paymentMethod = session.payment_method_types?.[0] || 'card'

        await admin
          .from('invoices')
          .update({
            status: 'paid',
            paid_at: new Date().toISOString(),
            stripe_checkout_session_id: session.id,
            stripe_payment_intent_id: paymentIntentId || null,
            payment_method: paymentMethod,
            updated_at: new Date().toISOString(),
          })
          .eq('id', invoiceId)
      }
      break
    }

    case 'payment_intent.succeeded': {
      const paymentIntent = event.data.object as Stripe.PaymentIntent
      const invoiceId = paymentIntent.metadata?.invoice_id

      if (invoiceId) {
        // Update receipt URL if available
        const latestCharge = paymentIntent.latest_charge as any
        const receiptUrl = typeof latestCharge === 'object' ? latestCharge?.receipt_url : null

        await admin
          .from('invoices')
          .update({
            status: 'paid',
            paid_at: new Date().toISOString(),
            stripe_payment_intent_id: paymentIntent.id,
            receipt_url: receiptUrl || null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', invoiceId)
      }
      break
    }

    default:
      // Other events ignored safely
      break
  }

  return NextResponse.json({ received: true })
}
