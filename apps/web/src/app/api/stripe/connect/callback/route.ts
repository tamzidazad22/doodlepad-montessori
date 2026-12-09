import { createHash, timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { operatorPayments } from '@/lib/payment-access'
import { getStripe, isStripeConfigured, paymentOrigin, stripeLiveMode } from '@/lib/stripe'
export async function GET(req: NextRequest) {
  const finish = (result: string) => {
    const response = NextResponse.redirect(`${paymentOrigin()}/settings?stripe=${result}`)
    response.cookies.set('stripe_connect_state', '', { path: '/api/stripe/connect', maxAge: 0 })
    return response
  }
  const access = await operatorPayments()
  if ('error' in access)
    return NextResponse.json({ error: access.error }, { status: access.status })
  const state = req.nextUrl.searchParams.get('state') || ''
  const cookie = req.cookies.get('stripe_connect_state')?.value || ''
  if (
    !/^[a-f0-9]{64}$/.test(state) ||
    !/^[a-f0-9]{64}$/.test(cookie) ||
    state.length !== cookie.length ||
    !timingSafeEqual(Buffer.from(state), Buffer.from(cookie))
  )
    return finish('failed')
  const { admin, school, user } = access
  // Atomic consumption prevents replay and duplicate OAuth code exchange.
  const { data: nonce, error } = await admin
    .from('stripe_connect_states')
    .delete()
    .eq('state_hash', createHash('sha256').update(state).digest('hex'))
    .eq('user_id', user.id)
    .eq('school_id', school.id)
    .gt('expires_at', new Date().toISOString())
    .select('school_id')
    .maybeSingle()
  if (error || !nonce || !isStripeConfigured()) return finish('failed')
  if (req.nextUrl.searchParams.has('error')) return finish('cancelled')
  const code = req.nextUrl.searchParams.get('code')
  if (!code) return finish('failed')
  try {
    const token = await getStripe()!.oauth.token({ grant_type: 'authorization_code', code })
    if (
      !token.stripe_user_id ||
      token.scope !== 'read_write' ||
      token.livemode !== stripeLiveMode()
    )
      return finish('failed')
    const { error: saveError } = await admin.from('school_payment_accounts').insert({
      school_id: school.id,
      stripe_account_id: token.stripe_user_id,
      livemode: token.livemode,
    })
    return finish(saveError ? 'failed' : 'connected')
  } catch {
    return finish('failed')
  }
}
