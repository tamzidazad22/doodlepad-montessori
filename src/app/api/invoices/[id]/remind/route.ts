import { NextRequest, NextResponse } from 'next/server'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { createAdminClient } from '@/lib/supabase/admin'
import { emailConfigured } from '@/lib/email'
import { emailInvoices } from '@/lib/invoice-mail-server'
import { schoolToday } from '@/lib/recurring-billing'
import { DEFAULT_TIME_ZONE, isValidTimeZone } from '@/lib/school-settings'
import { siteOrigin } from '@/lib/site-origin'

const COOLDOWN_HOURS = 24

/** Emails the family a reminder about one open invoice. At most one reminder a day per invoice. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireOperatorSchool()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })
  if (!emailConfigured())
    return NextResponse.json({ error: 'Email is not set up yet, so reminders cannot be sent.' }, { status: 503 })

  const { id } = await params
  const admin = createAdminClient()
  const [{ data: invoice }, { data: school }] = await Promise.all([
    admin
      .from('invoices')
      .select('id,status,due_date,last_reminder_at')
      .eq('id', id)
      .eq('school_id', access.schoolId)
      .maybeSingle(),
    admin.from('schools').select('time_zone').eq('id', access.schoolId).maybeSingle(),
  ])
  if (!invoice) return NextResponse.json({ error: 'Invoice not found.' }, { status: 404 })
  if (invoice.status !== 'sent')
    return NextResponse.json({ error: 'Only open invoices can be reminded.' }, { status: 409 })
  if (
    invoice.last_reminder_at &&
    Date.now() - new Date(invoice.last_reminder_at as string).getTime() < COOLDOWN_HOURS * 3_600_000
  )
    return NextResponse.json(
      { error: 'This family was reminded in the last 24 hours. Try again tomorrow.' },
      { status: 429 },
    )

  const zone = isValidTimeZone(school?.time_zone) ? school.time_zone : DEFAULT_TIME_ZONE
  const late = Boolean(invoice.due_date) && (invoice.due_date as string) < schoolToday(zone)
  const result = await emailInvoices(
    admin,
    access.schoolId,
    [id],
    late ? 'overdue' : 'reminder',
    siteOrigin(req.nextUrl.origin),
  )
  if (!result.sent)
    return NextResponse.json({ error: 'The reminder could not be sent. Please try again.' }, { status: 502 })
  return NextResponse.json({ reminded_at: new Date().toISOString() })
}
