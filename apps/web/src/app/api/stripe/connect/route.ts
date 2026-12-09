import { randomBytes, createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { operatorPayments } from '@/lib/payment-access'
import { getStripe, isStripeConfigured, paymentOrigin, stripeLiveMode } from '@/lib/stripe'
export async function GET() {
  const access = await operatorPayments()
  if ('error' in access)
    return NextResponse.json({ error: access.error }, { status: access.status })
  const { admin, school } = access
  const { data: connection, error } = await admin
    .from('school_payment_accounts')
    .select('*')
    .eq('school_id', school.id)
    .maybeSingle()
  if (error)
    return NextResponse.json({ error: 'Payment settings could not be loaded.' }, { status: 503 })
  if (!isStripeConfigured()) return NextResponse.json({ configured: false, connected: false })
  if (!connection)
    return NextResponse.json({ configured: true, connected: false, livemode: stripeLiveMode() })
  try {
    const account = await getStripe()!.accounts.retrieve(connection.stripe_account_id)
    return NextResponse.json({
      configured: true,
      connected: true,
      chargesEnabled: account.charges_enabled && connection.livemode === stripeLiveMode(),
      payoutsEnabled: account.payouts_enabled,
      detailsSubmitted: account.details_submitted,
      livemode: connection.livemode,
      accountId: account.id,
    })
  } catch {
    return NextResponse.json(
      { error: 'Stripe connection needs attention. Open Stripe or reconnect the school.' },
      { status: 503 },
    )
  }
}
export async function POST() {
  const access = await operatorPayments()
  if ('error' in access)
    return NextResponse.json({ error: access.error }, { status: access.status })
  if (!isStripeConfigured())
    return NextResponse.json(
      { error: 'Online payments are awaiting Doodlepad’s Stripe setup.' },
      { status: 503 },
    )
  const { admin, school, user } = access
  const { data: connection, error: readError } = await admin
    .from('school_payment_accounts')
    .select('school_id')
    .eq('school_id', school.id)
    .maybeSingle()
  if (readError)
    return NextResponse.json({ error: 'Payment settings could not be loaded.' }, { status: 503 })
  if (connection)
    return NextResponse.json(
      { error: 'This school is already connected. Manage verification and payouts in Stripe.' },
      { status: 409 },
    )
  const state = randomBytes(32).toString('hex')
  const { error } = await admin
    .from('stripe_connect_states')
    .insert({
      state_hash: createHash('sha256').update(state).digest('hex'),
      school_id: school.id,
      user_id: user.id,
      expires_at: new Date(Date.now() + 600000).toISOString(),
    })
  if (error)
    return NextResponse.json({ error: 'Could not start Stripe connection.' }, { status: 503 })
  const query = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.STRIPE_CONNECT_CLIENT_ID!,
    scope: 'read_write',
    state,
    redirect_uri: `${paymentOrigin()}/api/stripe/connect/callback`,
    'stripe_user[email]': user.email!,
    'stripe_user[business_name]': school.name,
  })
  const response = NextResponse.json({ url: `https://connect.stripe.com/oauth/authorize?${query}` })
  response.cookies.set('stripe_connect_state', state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/stripe/connect',
    maxAge: 600,
  })
  return response
}
