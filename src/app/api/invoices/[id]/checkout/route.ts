import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { createStripeCheckoutSession, isStripeConfigured } from '@/lib/stripe'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: invoiceId } = await params
  if (!invoiceId) {
    return NextResponse.json({ error: 'Invoice ID is required' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const role = getUserRole(user)
  const admin = createAdminClient()

  // Fetch invoice with student and school
  const { data: invoice, error: invoiceError } = await admin
    .from('invoices')
    .select('*, students(first_name, last_name), schools(name)')
    .eq('id', invoiceId)
    .maybeSingle()

  if (invoiceError || !invoice) {
    return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
  }

  // Permission check
  const isOwnerParent = user.email && invoice.parent_email.toLowerCase() === user.email.toLowerCase()
  const isSchoolOperator = role === 'operator' // in a production multi-tenant app, also verify school.operator_id === user.id

  if (!isOwnerParent && !isSchoolOperator) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  if (invoice.status === 'paid') {
    return NextResponse.json({ error: 'Invoice is already paid' }, { status: 400 })
  }

  if (invoice.status === 'void') {
    return NextResponse.json({ error: 'Cannot pay a voided invoice' }, { status: 400 })
  }

  const origin = req.nextUrl.origin || 'http://localhost:3000'
  const studentName = invoice.students ? `${invoice.students.first_name} ${invoice.students.last_name}` : null
  const schoolName = invoice.schools?.name || 'Microschool'

  const session = await createStripeCheckoutSession({
    invoice: {
      id: invoice.id,
      title: invoice.title,
      description: invoice.description,
      amount: invoice.amount,
      currency: invoice.currency,
      parent_email: invoice.parent_email,
      student_name: studentName,
      school_name: schoolName,
    },
    origin,
  })

  // Store checkout session ID
  if (session.sessionId) {
    await admin
      .from('invoices')
      .update({
        stripe_checkout_session_id: session.sessionId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', invoice.id)
  }

  return NextResponse.json({
    url: session.url,
    simulated: session.simulated,
    isStripeConfigured: isStripeConfigured(),
  })
}
