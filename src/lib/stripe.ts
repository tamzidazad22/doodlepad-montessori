import Stripe from 'stripe'

let stripeInstance: Stripe | null = null

export function getStripe(): Stripe | null {
  const secretKey = process.env.STRIPE_SECRET_KEY
  if (!secretKey) return null

  if (!stripeInstance) {
    stripeInstance = new Stripe(secretKey, {
      apiVersion: '2025-01-27.acacia' as any,
      appInfo: {
        name: 'Doodlepad Microschool',
        version: '1.0.0',
      },
    })
  }

  return stripeInstance
}

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY)
}

export type InvoicePaymentDetails = {
  id: string
  title: string
  description?: string | null
  amount: number
  currency?: string | null
  parent_email: string
  student_name?: string | null
  school_name?: string | null
}

export async function createStripeCheckoutSession({
  invoice,
  origin,
}: {
  invoice: InvoicePaymentDetails
  origin: string
}) {
  const stripe = getStripe()
  if (!stripe) {
    // Graceful fallback for demo or when STRIPE_SECRET_KEY is not configured
    return {
      url: `${origin}/parents?payment=simulated&invoice_id=${invoice.id}`,
      simulated: true,
      sessionId: `demo_session_${invoice.id}`,
    }
  }

  const amountInCents = Math.round(Number(invoice.amount) * 100)
  const currency = (invoice.currency || 'USD').toLowerCase()

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    customer_email: invoice.parent_email,
    client_reference_id: invoice.id,
    metadata: {
      invoice_id: invoice.id,
      parent_email: invoice.parent_email,
      student_name: invoice.student_name || '',
      school_name: invoice.school_name || 'Microschool',
    },
    line_items: [
      {
        price_data: {
          currency,
          product_data: {
            name: invoice.title,
            description: invoice.description || `Tuition payment for ${invoice.student_name || 'student'}`,
          },
          unit_amount: amountInCents,
        },
        quantity: 1,
      },
    ],
    success_url: `${origin}/parents?payment=success&invoice_id=${invoice.id}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/parents?payment=cancelled&invoice_id=${invoice.id}`,
  })

  return {
    url: session.url,
    simulated: false,
    sessionId: session.id,
  }
}
