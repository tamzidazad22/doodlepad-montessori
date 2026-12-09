import { after, NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { literalEmail, paymentAmount, parentInvoice } from '@/lib/payments'
import { closeCheckout } from '@/lib/close-checkout'
import { emailConfigured } from '@/lib/email'
import { emailInvoices } from '@/lib/invoice-mail-server'
import { parseInvoiceCoverage } from '@/lib/invoice-coverage'
import { siteOrigin } from '@/lib/site-origin'
import { parseInvoiceLineItems, serializeInvoiceWithLineItems } from '@/lib/billing'

function cleanInvoicePayload(body: Record<string, unknown>, schoolId: string, parentEmail: string) {
  const amount =
    body.amount === '' || body.amount === null || body.amount === undefined
      ? 0
      : Number(body.amount)
  const rawDescription =
    typeof body.description === 'string' && body.description.trim()
      ? body.description.trim()
      : null
  const description =
    Array.isArray(body.line_items) && body.line_items.length > 0
      ? serializeInvoiceWithLineItems(rawDescription, body.line_items as any)
      : rawDescription

  return {
    school_id: schoolId,
    student_id: typeof body.student_id === 'string' && body.student_id ? body.student_id : null,
    parent_email: parentEmail,
    title: typeof body.title === 'string' ? body.title.trim() : '',
    description,
    amount: Number.isNaN(amount) ? 0 : amount,
    currency:
      typeof body.currency === 'string' && body.currency.trim()
        ? body.currency.trim().toUpperCase()
        : 'USD',
    due_date: typeof body.due_date === 'string' && body.due_date ? body.due_date : null,
    status: body.status === 'draft' ? 'draft' : 'sent',
    sent_at: body.status === 'draft' ? null : new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
}

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  const admin = createAdminClient()

  if (role === 'operator') {
    const { data: school } = await admin
      .from('schools')
      .select('id')
      .eq('operator_id', user.id)
      .maybeSingle()
    if (!school) return NextResponse.json({ invoices: [] })
    const { data, error } = await admin
      .from('invoices')
      .select('*, students(first_name,last_name,grade_level)')
      .eq('school_id', school.id)
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false })
    const invoices = error
      ? []
      : (data || []).map((inv: any) => ({
          ...inv,
          line_items: parseInvoiceLineItems(inv),
        }))
    return NextResponse.json({ invoices })
  }

  if (role === 'parent' && user.email && user.email_confirmed_at) {
    const { data, error } = await admin
      .from('invoices')
      .select('*, students(first_name,last_name,grade_level)')
      .ilike('parent_email', literalEmail(user.email))
      .neq('status', 'draft')
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false })
    const invoices = error
      ? []
      : (data || []).map((inv: any) => ({
          ...parentInvoice(inv),
          line_items: parseInvoiceLineItems(inv),
        }))
    return NextResponse.json({ invoices })
  }

  return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (getUserRole(user) !== 'operator')
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const admin = createAdminClient()
  const { data: school } = await admin
    .from('schools')
    .select('id')
    .eq('operator_id', user.id)
    .maybeSingle()
  if (!school) return NextResponse.json({ error: 'No school found' }, { status: 404 })

  const body = await req.json().catch(() => ({}))
  // An invoice is for a family; its address is the family's email, never typed in by hand.
  const { data: family } = await admin
    .from('families')
    .select('id,email,status')
    .eq('id', typeof body.family_id === 'string' ? body.family_id : '')
    .eq('school_id', school.id)
    .maybeSingle()
  if (!family || family.status !== 'active')
    return NextResponse.json({ error: 'Choose a family to bill.' }, { status: 400 })
  const coverage = parseInvoiceCoverage(body.period_start, body.period_end)
  if (!coverage)
    return NextResponse.json({ error: 'Enter a valid coverage start and end date.' }, { status: 400 })
  const payload = {
    ...cleanInvoicePayload(body, school.id, String(family.email).toLowerCase()),
    family_id: family.id,
    ...coverage,
  }
  if (!(typeof body.currency === 'string' && body.currency.trim())) {
    // No currency chosen: use the school's own. (Quietly stays USD until the setting exists.)
    const { data: settings } = await admin
      .from('schools')
      .select('currency')
      .eq('id', school.id)
      .maybeSingle()
    if (settings?.currency) payload.currency = String(settings.currency).toUpperCase()
  }
  if (!payload.title || payload.amount <= 0) {
    return NextResponse.json(
      { error: 'Title and a positive amount are required' },
      { status: 400 },
    )
  }

  try {
    paymentAmount(payload.amount, payload.currency)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Invalid amount.' },
      { status: 400 },
    )
  }
  const rawDescLength = typeof body.description === 'string' ? body.description.trim().length : 0
  if (payload.title.length > 200 || rawDescLength > 2000)
    return NextResponse.json(
      { error: 'Use a title under 200 characters and a description under 2,000 characters.' },
      { status: 400 },
    )

  if (payload.student_id) {
    const { data: student } = await admin
      .from('students')
      .select('id')
      .eq('id', payload.student_id)
      .eq('school_id', school.id)
      .eq('family_id', family.id)
      .maybeSingle()
    if (!student)
      return NextResponse.json({ error: 'That child is not in this family.' }, { status: 404 })
  }

  const { data, error } = await admin
    .from('invoices')
    .insert(payload)
    .select('*, students(first_name,last_name,grade_level)')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  // A sent invoice is emailed to the family after the response.
  const emailing = payload.status === 'sent' && emailConfigured()
  if (emailing) {
    const origin = siteOrigin(req.nextUrl.origin)
    after(() => emailInvoices(admin, school.id, [data.id], 'new', origin))
  }
  return NextResponse.json({
    invoice: { ...data, line_items: parseInvoiceLineItems(data) },
    emailing,
  })
}

export async function PATCH(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (getUserRole(user) !== 'operator')
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await req.json().catch(() => ({}))
  const { id, status } = body
  const sendAll = body.send_all_drafts === true
  const edits = body.edit && typeof body.edit === 'object' ? (body.edit as Record<string, unknown>) : null
  if (!sendAll && (!id || (!edits && !['draft', 'sent', 'void'].includes(status)))) {
    return NextResponse.json({ error: 'Invalid invoice update' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: school } = await admin
    .from('schools')
    .select('id,currency')
    .eq('operator_id', user.id)
    .maybeSingle()
  if (!school) return NextResponse.json({ error: 'No school found' }, { status: 404 })

  // The review step: send every draft at once. Drafts with an online checkout stay as they are.
  if (sendAll) {
    const now = new Date().toISOString()
    const { data: sent, error } = await admin
      .from('invoices')
      .update({ status: 'sent', sent_at: now, updated_at: now })
      .eq('school_id', school.id)
      .eq('status', 'draft')
      .is('stripe_checkout_session_id', null)
      .gt('amount', 0)
      .select('*, students(first_name,last_name,grade_level)')
    if (error) return NextResponse.json({ error: 'The drafts could not be sent.' }, { status: 500 })
    const emailing = Boolean(sent?.length) && emailConfigured()
    if (emailing) {
      const origin = siteOrigin(req.nextUrl.origin)
      const ids = (sent || []).map((i) => i.id as string)
      after(() => emailInvoices(admin, school.id, ids, 'new', origin))
    }
    return NextResponse.json({ invoices: sent || [], emailing })
  }

  // Change a draft's wording, amount or due date before it is sent.
  if (edits) {
    const title = typeof edits.title === 'string' ? edits.title.trim() : ''
    const amount = Number(edits.amount)
    const rawDescription =
      typeof edits.description === 'string' && edits.description.trim() ? edits.description.trim() : null
    const description =
      Array.isArray(edits.line_items) && edits.line_items.length > 0
        ? serializeInvoiceWithLineItems(rawDescription, edits.line_items as any)
        : rawDescription
    const due = typeof edits.due_date === 'string' && edits.due_date ? edits.due_date : null
    if (!title || title.length > 200 || (rawDescription?.length || 0) > 2000)
      return NextResponse.json(
        { error: 'Use a title under 200 characters and a description under 2,000 characters.' },
        { status: 400 },
      )
    if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due))
      return NextResponse.json({ error: 'Choose a valid due date.' }, { status: 400 })
    const coverage = parseInvoiceCoverage(edits.period_start, edits.period_end)
    if (!coverage)
      return NextResponse.json({ error: 'Enter a valid coverage start and end date.' }, { status: 400 })
    const hasCoverageEdit = 'period_start' in edits || 'period_end' in edits
    const { data: draft } = await admin
      .from('invoices')
      .select('id,currency')
      .eq('id', id)
      .eq('school_id', school.id)
      .eq('status', 'draft')
      .is('stripe_checkout_session_id', null)
      .maybeSingle()
    if (!draft)
      return NextResponse.json({ error: 'Only drafts can be edited.' }, { status: 409 })
    try {
      paymentAmount(amount, String(draft.currency || school.currency || 'USD'))
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : 'Invalid amount.' },
        { status: 400 },
      )
    }
    const { data: edited, error } = await admin
      .from('invoices')
      .update({
        title,
        description,
        amount,
        due_date: due,
        ...(hasCoverageEdit ? coverage : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('school_id', school.id)
      .eq('status', 'draft')
      .select('*, students(first_name,last_name,grade_level)')
      .maybeSingle()
    if (error || !edited)
      return NextResponse.json({ error: 'The invoice changed. Refresh and try again.' }, { status: 409 })
    return NextResponse.json({
      invoice: { ...edited, line_items: parseInvoiceLineItems(edited) },
    })
  }

  const protectedMessage =
    'Paid invoices and invoices with a Stripe checkout are protected. Contact the school if a correction is needed.'
  const { data: current } = await admin
    .from('invoices')
    .select('id,status,amount,stripe_checkout_session_id,offline_paid_amount,credit_applied_amount')
    .eq('id', id)
    .eq('school_id', school.id)
    .maybeSingle()
  if (!current) return NextResponse.json({ error: 'Invoice not found.' }, { status: 404 })
  // A draft made with no school fee set starts at 0: the operator fills in the amount first.
  if (status === 'sent' && current.status === 'draft' && !(Number(current.amount) > 0))
    return NextResponse.json({ error: 'Set the amount before sending this invoice.' }, { status: 400 })
  if (!['draft', 'sent'].includes(current.status))
    return NextResponse.json({ error: protectedMessage }, { status: 409 })
  if (status !== 'sent' && Number(current.offline_paid_amount) > 0)
    return NextResponse.json({ error: 'This invoice has a recorded payment and must remain open until settled.' }, { status: 409 })

  // A family may have started paying online. Voiding ends that checkout first (or reports that
  // they already paid); any other change stays blocked while a checkout exists.
  if (current.stripe_checkout_session_id) {
    if (status !== 'void') return NextResponse.json({ error: protectedMessage }, { status: 409 })
    const closed = await closeCheckout(admin, current, school.id, 'cancel')
    if (!closed.ok) return NextResponse.json({ error: closed.error }, { status: closed.status })
  }

  const update = {
    status,
    paid_at: null,
    sent_at: status === 'sent' ? new Date().toISOString() : undefined,
    updated_at: new Date().toISOString(),
  }

  let query = admin
    .from('invoices')
    .update(update)
    .eq('id', id)
    .eq('school_id', school.id)
    .eq('status', current.status)
  if (current.offline_paid_amount != null) query = query.eq('offline_paid_amount', current.offline_paid_amount)
  if (current.credit_applied_amount != null) query = query.eq('credit_applied_amount', current.credit_applied_amount)
  const guarded = current.stripe_checkout_session_id
    ? query.eq('stripe_checkout_session_id', current.stripe_checkout_session_id)
    : query.is('stripe_checkout_session_id', null)
  const { data, error } = await guarded
    .select('*, students(first_name,last_name,grade_level)')
    .maybeSingle()

  if (error || !data)
    return NextResponse.json(
      { error: 'The invoice changed. Refresh and try again.' },
      { status: 409 },
    )
  // Sending a draft emails the family after the response. Re-sending is not offered, so this
  // cannot email the same invoice twice.
  const emailing = status === 'sent' && current.status === 'draft' && emailConfigured()
  if (emailing) {
    const origin = siteOrigin(req.nextUrl.origin)
    after(() => emailInvoices(admin, school.id, [data.id], 'new', origin))
  }
  return NextResponse.json({
    invoice: { ...data, line_items: parseInvoiceLineItems(data) },
    emailing,
  })
}
