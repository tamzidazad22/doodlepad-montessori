import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'

export async function POST(
  _req: NextRequest,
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

  const { data: invoice, error: invoiceError } = await admin
    .from('invoices')
    .select('*, students(first_name, last_name)')
    .eq('id', invoiceId)
    .maybeSingle()

  if (invoiceError || !invoice) {
    return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
  }

  const isOwnerParent = user.email && invoice.parent_email.toLowerCase() === user.email.toLowerCase()
  const isSchoolOperator = role === 'operator'

  if (!isOwnerParent && !isSchoolOperator) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const now = new Date().toISOString()
  const { data, error } = await admin
    .from('invoices')
    .update({
      status: 'paid',
      paid_at: now,
      payment_method: 'demo_card',
      updated_at: now,
    })
    .eq('id', invoice.id)
    .select('*, students(first_name, last_name, grade_level)')
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  return NextResponse.json({ invoice: data, success: true })
}
