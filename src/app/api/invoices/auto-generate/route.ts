import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'
import { getAutoInvoicePreview, generateAutoInvoices } from '@/lib/auto-invoicing-server'
import { siteOrigin } from '@/lib/site-origin'

export async function GET(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (!isOperatorRole(role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const schoolId = await getPrimarySchoolIdForUser(user, role)
  if (!schoolId) {
    return NextResponse.json({ error: 'No school found for operator' }, { status: 404 })
  }

  const url = new URL(req.url)
  const cycleMonth = url.searchParams.get('cycleMonth') || undefined

  try {
    const admin = createAdminClient()
    const preview = await getAutoInvoicePreview(admin, schoolId, cycleMonth)
    return NextResponse.json(preview)
  } catch (error) {
    console.error('[API/invoices/auto-generate GET] Error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to preview auto-invoices' },
      { status: 500 },
    )
  }
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (!isOperatorRole(role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const schoolId = await getPrimarySchoolIdForUser(user, role)
  if (!schoolId) {
    return NextResponse.json({ error: 'No school found for operator' }, { status: 404 })
  }

  const body = await req.json().catch(() => ({}))
  const cycleMonth = typeof body.cycleMonth === 'string' ? body.cycleMonth.trim() : undefined
  const dueDate = typeof body.dueDate === 'string' ? body.dueDate.trim() : undefined
  const status = body.status === 'open' || body.status === 'sent' ? 'sent' : 'draft'
  const origin = siteOrigin(req.nextUrl.origin)

  try {
    const admin = createAdminClient()
    const result = await generateAutoInvoices(admin, schoolId, {
      cycleMonth,
      dueDate,
      status,
      origin,
    })

    return NextResponse.json({
      success: true,
      count: result.createdCount,
      skipped: result.skippedCount,
      cycle: result.cycle,
      currency: result.currency,
      invoices: result.invoices,
      emailing: result.emailing,
    })
  } catch (error) {
    console.error('[API/invoices/auto-generate POST] Error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to generate auto-invoices' },
      { status: 500 },
    )
  }
}
