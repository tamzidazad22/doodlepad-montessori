import { NextRequest, NextResponse } from 'next/server'
import { operatorPayments } from '@/lib/payment-access'
import { closeCheckout } from '@/lib/close-checkout'
import { admitForPaidInvoice } from '@/lib/admission-server'
import { siteOrigin } from '@/lib/site-origin'
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await operatorPayments()
  if ('error' in access)
    return NextResponse.json({ error: access.error }, { status: access.status })
  const { id } = await params
  const { admin, school, user } = access
  const body = await req.json()
  const methods = ['cash', 'bank_transfer', 'cheque', 'other']
  if (
    !methods.includes(body.method) ||
    typeof body.date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(body.date)
  )
    return NextResponse.json({ error: 'Choose a payment method and date.' }, { status: 400 })
  const date = new Date(`${body.date}T12:00:00Z`)
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== body.date ||
    body.date > new Date().toISOString().slice(0, 10) ||
    body.date < '1900-01-01'
  )
    return NextResponse.json(
      { error: 'Enter a valid payment date that is not in the future.' },
      { status: 400 },
    )
  const reference = typeof body.reference === 'string' ? body.reference.trim() : ''
  const note = typeof body.note === 'string' ? body.note.trim() : ''
  if (reference.length > 200 || note.length > 1000)
    return NextResponse.json(
      { error: 'Keep the reference under 200 characters and note under 1,000 characters.' },
      { status: 400 },
    )
  const { data: invoice, error } = await admin
    .from('invoices')
    .select('*')
    .eq('id', id)
    .eq('school_id', school.id)
    .maybeSingle()
  if (error || !invoice) return NextResponse.json({ error: 'Invoice not found.' }, { status: 404 })
  if (invoice.status !== 'sent')
    return NextResponse.json(
      { error: 'Only an open, sent invoice can be recorded as paid.' },
      { status: 409 },
    )
  if (invoice.stripe_checkout_session_id) {
    const closed = await closeCheckout(admin, invoice, school.id, 'record')
    if (!closed.ok) return NextResponse.json({ error: closed.error }, { status: closed.status })
  }
  const query = admin
    .from('invoices')
    .update({
      status: 'paid',
      paid_at: date.toISOString(),
      payment_method: `offline_${body.method}`,
      payment_reference: reference || null,
      payment_note: note || null,
      payment_recorded_by: user.id,
      payment_recorded_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('school_id', school.id)
    .eq('status', 'sent')
  const guarded = invoice.stripe_checkout_session_id
    ? query.eq('stripe_checkout_session_id', invoice.stripe_checkout_session_id)
    : query.is('stripe_checkout_session_id', null)
  const { data, error: saveError } = await guarded
    .select('*, students(first_name,last_name,grade_level)')
    .maybeSingle()
  if (saveError || !data)
    return NextResponse.json(
      {
        error: 'Invoice changed before this payment could be saved. Refresh and check its status.',
      },
      { status: 409 },
    )
  // The payment is saved. If it was an admission fee, the child joins now; if that fails the
  // operator can retry from the family page, and the payment is not lost.
  try {
    await admitForPaidInvoice(admin, data, siteOrigin(req.nextUrl.origin))
  } catch {
    return NextResponse.json({
      invoice: data,
      warning: 'The payment was recorded, but the child could not be admitted. Use Admit on the family page.',
    })
  }
  return NextResponse.json({ invoice: data })
}
