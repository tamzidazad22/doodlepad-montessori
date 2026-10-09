import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getStripe } from '@/lib/stripe'
import { settlePayment } from '@/lib/settle-payment'
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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

  const stripe = getStripe()
  if (!stripe)
    return NextResponse.json({ error: 'Online payments are unavailable.' }, { status: 503 })
  const { sessionId } = await req.json()
  if (typeof sessionId !== 'string' || !sessionId.startsWith('cs_'))
    return NextResponse.json({ error: 'Invalid checkout.' }, { status: 400 })
  const { data: checkout, error: lookupError } = await admin
    .from('invoice_checkouts')
    .select('*')
    .eq('session_id', sessionId)
    .eq('invoice_id', id)
    .eq('school_id', invoice.school_id)
    .maybeSingle()
  if (lookupError || !checkout)
    return NextResponse.json({ error: 'Checkout not found.' }, { status: 404 })
  try {
    const session = await stripe.checkout.sessions.retrieve(
      sessionId,
      {},
      { stripeAccount: checkout.stripe_account_id },
    )
    const paid = await settlePayment(session, checkout.stripe_account_id)
    return NextResponse.json({ paid })
  } catch {
    return NextResponse.json(
      { error: 'Payment confirmation is pending. Refresh shortly.' },
      { status: 503 },
    )
  }
}
