import { NextRequest, NextResponse } from 'next/server'
import { operatorPayments } from '@/lib/payment-access'
import { closeCheckout } from '@/lib/close-checkout'
import { admitForPaidInvoice } from '@/lib/admission-server'
import { siteOrigin } from '@/lib/site-origin'
import { invoiceBalanceDue, paymentAmount } from '@/lib/payments'
import {
  CHECK_PHOTO_BUCKET,
  offlineReceiptUrl,
  operatorOfflinePayment,
  operatorOfflinePaymentSelect,
  validatedCheckPhoto,
} from '@/lib/offline-payments'
import { emailConfigured, sendEmail } from '@/lib/email'
import { paymentReceiptEmail } from '@/lib/email-templates'
import { getSchoolProfile } from '@/lib/school-profile'

const methods = ['cash', 'bank_transfer', 'check', 'other']
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await operatorPayments()
  if ('error' in access)
    return NextResponse.json({ error: access.error }, { status: access.status })
  const { id } = await params
  const { admin, school, user } = access

  let body: Record<string, unknown>
  try {
    const multipart = req.headers?.get('content-type')?.startsWith('multipart/form-data')
    body = multipart ? Object.fromEntries(await req.formData()) : await req.json()
    if (!body || typeof body !== 'object') throw new Error('Missing payment')
  } catch {
    return NextResponse.json({ error: 'Enter payment details and try again.' }, { status: 400 })
  }

  const method = body.method === 'cheque' ? 'check' : text(body.method)
  const dateString = text(body.date)
  if (!methods.includes(method) || !/^\d{4}-\d{2}-\d{2}$/.test(dateString))
    return NextResponse.json({ error: 'Choose a payment method and date.' }, { status: 400 })

  const date = new Date(`${dateString}T12:00:00Z`)
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== dateString ||
    dateString > new Date().toISOString().slice(0, 10) ||
    dateString < '1900-01-01'
  )
    return NextResponse.json(
      { error: 'Enter a valid payment date that is not in the future.' },
      { status: 400 },
    )

  const reference = text(body.reference)
  const note = text(body.note)
  const checkNumber = text(body.check_number)
  if (method === 'check' && !checkNumber)
    return NextResponse.json({ error: 'Enter the check number.' }, { status: 400 })
  if (reference.length > 200 || checkNumber.length > 200 || note.length > 1000)
    return NextResponse.json(
      { error: 'Keep the reference and check number to 200 characters and the note to 1,000 characters.' },
      { status: 400 },
    )
  const receiptId = body.request_id == null ? crypto.randomUUID() : text(body.request_id)
  if (!uuid.test(receiptId))
    return NextResponse.json({ error: 'Reopen the payment form and try again.' }, { status: 400 })
  const sendReceipt = body.send_receipt !== false && body.send_receipt !== 'false'
  const attachment = body.check_photo
  const photo = method === 'check' && attachment instanceof File
    ? await validatedCheckPhoto(attachment)
    : null
  if (attachment != null && !photo)
    return NextResponse.json(
      { error: 'Choose a JPEG, PNG or PDF check photo or scan up to 4 MB.' },
      { status: 400 },
    )

  const invoiceSelect = '*, students(first_name,last_name,grade_level)'
  const { data: invoice, error } = await admin
    .from('invoices')
    .select(invoiceSelect)
    .eq('id', id)
    .eq('school_id', school.id)
    .maybeSingle()
  if (error || !invoice) return NextResponse.json({ error: 'Invoice not found.' }, { status: 404 })

  const currency = String(invoice.currency || 'USD').toUpperCase()
  let amount: number | null = null
  if (body.amount != null) {
    try {
      if (typeof body.amount !== 'number' && typeof body.amount !== 'string')
        throw new Error('Invalid amount')
      amount = paymentAmount(body.amount, currency) / 100
    } catch {
      return NextResponse.json(
        { error: 'Enter a positive amount with at most two decimal places.' },
        { status: 400 },
      )
    }
  }

  const { data: previousPayment, error: previousError } = await admin
    .from('invoice_offline_payments')
    .select('id,check_photo_path')
    .eq('id', receiptId)
    .eq('invoice_id', id)
    .maybeSingle()
  if (previousError)
    return NextResponse.json({ error: 'Could not check previous payments. Try again.' }, { status: 503 })

  if (!previousPayment) {
    if (invoice.status !== 'sent')
      return NextResponse.json({ error: 'Only open invoices can accept a payment.' }, { status: 409 })
    if (!invoiceBalanceDue(invoice) || (amount !== null && amount > invoiceBalanceDue(invoice)))
      return NextResponse.json({ error: 'Enter a payment up to the remaining balance.' }, { status: 400 })
    if (invoice.stripe_checkout_session_id) {
      const closed = await closeCheckout(admin, invoice, school.id, 'record')
      if (!closed.ok) return NextResponse.json({ error: closed.error }, { status: closed.status })
    }
  }

  let uploadedPath: string | null = null
  const storage = photo && !previousPayment ? admin.storage.from(CHECK_PHOTO_BUCKET) : null
  if (storage && photo) {
    uploadedPath = `${school.id}/${id}/${crypto.randomUUID()}.${photo.extension}`
    const { error: uploadError } = await storage.upload(uploadedPath, photo.file, { contentType: photo.file.type })
    if (uploadError)
      return NextResponse.json({ error: 'Could not upload the check photo. Try again.' }, { status: 503 })
  }

  const { data: result, error: saveError } = await admin.rpc('record_invoice_offline_payment', {
    p_payment_id: receiptId,
    p_invoice_id: id,
    p_school_id: school.id,
    p_expected_session: invoice.stripe_checkout_session_id,
    p_amount: amount,
    p_method: method,
    p_paid_at: date.toISOString(),
    p_reference: reference || null,
    p_note: note || null,
    p_check_number: method === 'check' ? checkNumber : null,
    p_check_photo_path: photo ? uploadedPath || previousPayment?.check_photo_path || null : null,
    p_user_id: user.id,
    p_send_receipt: sendReceipt,
  })
  if (saveError || result?.outcome !== 'recorded') {
    // Confirm the attachment was not committed before removing it after an ambiguous failure.
    if (uploadedPath && storage) {
      const { data: committed, error: lookupError } = await admin
        .from('invoice_offline_payments')
        .select('check_photo_path')
        .eq('id', receiptId)
        .maybeSingle()
      if (!lookupError && committed?.check_photo_path !== uploadedPath)
        await storage.remove([uploadedPath]).catch(() => undefined)
    }
    if (saveError || !['recorded', 'already_recorded'].includes(result?.outcome)) {
      if (result?.outcome === 'invalid_amount')
        return NextResponse.json({ error: 'Enter a payment up to the remaining balance.' }, { status: 400 })
      return NextResponse.json(
        { error: 'Could not confirm the payment. Refresh the invoice or retry this form.' },
        { status: saveError ? 503 : 409 },
      )
    }
  }

  const origin = siteOrigin(req.nextUrl.origin)
  const warnings: string[] = []
  const { data: updated } = await admin
    .from('invoices')
    .select(invoiceSelect)
    .eq('id', id)
    .eq('school_id', school.id)
    .maybeSingle()

  const { data: claim, error: claimError } = await admin.rpc('claim_invoice_offline_receipt', {
    p_payment_id: receiptId,
    p_invoice_id: id,
  })
  if (claimError && sendReceipt) warnings.push('The receipt is available in billing, but email delivery could not be confirmed.')
  if (claim) {
    let delivery = 'failed'
    try {
      if (!emailConfigured() && process.env.NODE_ENV !== 'production') {
        delivery = 'mock'
        console.info('Payment receipt delivery logged in mock mode', receiptId)
      } else {
        const profile = await getSchoolProfile(admin, school.id)
        const message = await sendEmail({
          to: invoice.parent_email,
          idempotencyKey: `offline-payment-receipt/${receiptId}`,
          replyTo: profile.contactEmail,
          ...paymentReceiptEmail({
            schoolName: profile.name,
            title: invoice.title,
            amount: Number(result.amount),
            currency,
            url: `${origin}${offlineReceiptUrl(receiptId)}`,
          }),
        })
        if (message.sent) delivery = 'sent'
      }
      const { error: deliveryError } = await admin
        .from('invoice_offline_payments')
        .update({ receipt_delivery: delivery, receipt_emailed_at: delivery === 'sent' ? new Date().toISOString() : null })
        .eq('id', receiptId)
        .eq('receipt_attempted_at', claim)
      if (deliveryError) throw deliveryError
    } catch (error) {
      console.error('Could not track payment receipt delivery', receiptId, error)
      delivery = 'failed'
    }
    if (delivery === 'failed') warnings.push('The receipt is available in billing, but the email could not be sent.')
  }

  if (updated?.status === 'paid') {
    try {
      await admitForPaidInvoice(admin, updated, origin)
    } catch {
      warnings.push('The child could not be admitted. Use Admit on the family page.')
    }
  }
  const { data: payment } = await admin.from('invoice_offline_payments')
    .select(operatorOfflinePaymentSelect)
    .eq('id', receiptId)
    .eq('invoice_id', id)
    .maybeSingle()

  return NextResponse.json({
    invoice: updated,
    receiptId,
    payment: payment ? operatorOfflinePayment(payment) : null,
    warning: warnings.join(' ') || undefined,
  })
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await operatorPayments()
  if ('error' in access)
    return NextResponse.json({ error: access.error }, { status: access.status })
  const { id } = await params
  const { admin, school } = access
  const paymentId = req.nextUrl.searchParams.get('photo')
  if (!paymentId || !uuid.test(paymentId))
    return NextResponse.json({ error: 'Check photo not found.' }, { status: 404 })

  const { data: invoice } = await admin.from('invoices').select('id')
    .eq('id', id).eq('school_id', school.id).maybeSingle()
  if (!invoice) return NextResponse.json({ error: 'Check photo not found.' }, { status: 404 })

  const { data: payment } = await admin.from('invoice_offline_payments').select('check_photo_path')
    .eq('invoice_id', id).eq('id', paymentId).maybeSingle()
  if (!payment?.check_photo_path)
    return NextResponse.json({ error: 'Check photo not found.' }, { status: 404 })

  const { data } = await admin.storage.from(CHECK_PHOTO_BUCKET)
    .createSignedUrl(payment.check_photo_path, 60)
  if (!data?.signedUrl)
    return NextResponse.json({ error: 'Could not open the check photo. Try again.' }, { status: 503 })

  return NextResponse.redirect(data.signedUrl, { headers: { 'Cache-Control': 'private, no-store' } })
}
