import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { literalEmail, paymentAmount, parentInvoice } from '@/lib/payments'

function cleanInvoicePayload(body: Record<string, unknown>, schoolId: string) {
  const amount =
    body.amount === '' || body.amount === null || body.amount === undefined
      ? 0
      : Number(body.amount)
  return {
    school_id: schoolId,
    student_id: typeof body.student_id === 'string' && body.student_id ? body.student_id : null,
    parent_email:
      typeof body.parent_email === 'string' ? body.parent_email.trim().toLowerCase() : '',
    title: typeof body.title === 'string' ? body.title.trim() : '',
    description:
      typeof body.description === 'string' && body.description.trim()
        ? body.description.trim()
        : null,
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
    return NextResponse.json({ invoices: error ? [] : data || [] })
  }

  if (role === 'parent' && user.email && user.email_confirmed_at) {
    const { data, error } = await admin
      .from('invoices')
      .select('*, students(first_name,last_name,grade_level)')
      .ilike('parent_email', literalEmail(user.email))
      .neq('status', 'draft')
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false })
    return NextResponse.json({ invoices: error ? [] : (data || []).map(parentInvoice) })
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

  const body = await req.json()
  const payload = cleanInvoicePayload(body, school.id)
  if (!payload.title || !payload.parent_email || payload.amount <= 0) {
    return NextResponse.json(
      { error: 'Title, parent email, and positive amount are required' },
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
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.parent_email) ||
    payload.title.length > 200 ||
    (payload.description?.length || 0) > 2000
  )
    return NextResponse.json(
      {
        error:
          'Enter a valid email, a title under 200 characters, and a description under 2,000 characters.',
      },
      { status: 400 },
    )

  if (payload.student_id) {
    const { data: student } = await admin
      .from('students')
      .select('id, parent_email')
      .eq('id', payload.student_id)
      .eq('school_id', school.id)
      .maybeSingle()
    if (!student) return NextResponse.json({ error: 'Student not found' }, { status: 404 })
  }

  const { data, error } = await admin
    .from('invoices')
    .insert(payload)
    .select('*, students(first_name,last_name,grade_level)')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ invoice: data })
}

export async function PATCH(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (getUserRole(user) !== 'operator')
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { id, status } = await req.json()
  if (!id || !['draft', 'sent', 'void'].includes(status)) {
    return NextResponse.json({ error: 'Invalid invoice update' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: school } = await admin
    .from('schools')
    .select('id')
    .eq('operator_id', user.id)
    .maybeSingle()
  if (!school) return NextResponse.json({ error: 'No school found' }, { status: 404 })

  const update = {
    status,
    paid_at: null,
    sent_at: status === 'sent' ? new Date().toISOString() : undefined,
    updated_at: new Date().toISOString(),
  }

  const { data, error } = await admin
    .from('invoices')
    .update(update)
    .eq('id', id)
    .eq('school_id', school.id)
    .is('stripe_checkout_session_id', null)
    .in('status', ['draft', 'sent'])
    .select('*, students(first_name,last_name,grade_level)')
    .single()

  if (error || !data)
    return NextResponse.json(
      {
        error:
          'Paid invoices and invoices with a Stripe checkout are protected. Contact the school if a correction is needed.',
      },
      { status: 409 },
    )
  return NextResponse.json({ invoice: data })
}
