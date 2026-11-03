import { timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isGenerationDay, nextBillingPeriod, schoolToday } from '@/lib/recurring-billing'
import { createDraftInvoices } from '@/lib/recurring-billing-server'
import { DEFAULT_TIME_ZONE, isValidTimeZone } from '@/lib/school-settings'

function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const given = Buffer.from(req.headers.get('authorization') ?? '')
  const wanted = Buffer.from(`Bearer ${secret}`)
  return given.length === wanted.length && timingSafeEqual(given, wanted)
}

/**
 * Runs daily (see vercel.json). From the 25th of each month, in each school's own time zone, it
 * drafts next month's tuition invoices. Drafts are never sent from here; the operator reviews them.
 */
export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const admin = createAdminClient()
  const { data: schools, error } = await admin
    .from('schools')
    .select('id,time_zone')
    .not('monthly_fee', 'is', null)
  if (error) return NextResponse.json({ error: 'Schools could not be loaded.' }, { status: 503 })

  let created = 0
  let failed = 0
  for (const school of schools ?? []) {
    try {
      const zone = isValidTimeZone(school.time_zone) ? school.time_zone : DEFAULT_TIME_ZONE
      const today = schoolToday(zone)
      if (!isGenerationDay(today)) continue
      created += await createDraftInvoices(admin, school.id as string, nextBillingPeriod(today))
    } catch {
      failed += 1
    }
  }
  return NextResponse.json({ created, failed })
}
