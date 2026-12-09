import { NextResponse } from 'next/server'
// Demo payment simulation is retired. Never mutate a real invoice through this route.
export async function POST() {
  return NextResponse.json(
    { error: 'Payment simulation is no longer available. Use secure Stripe Checkout.' },
    { status: 410 },
  )
}
