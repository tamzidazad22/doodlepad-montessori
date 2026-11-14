import { timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { emailConfigured } from '@/lib/email'
import { reminderDue } from '@/lib/invoice-reminders'
import { emailInvoices } from '@/lib/invoice-mail-server'
import { isGenerationDay, nextBillingPeriod, schoolToday } from '@/lib/recurring-billing'
import { createDraftInvoices } from '@/lib/recurring-billing-server'
import { parseFamilyBillingProfile, calculateFamilyNetTuition } from '@/lib/family-billing-profile'
import { DEFAULT_TIME_ZONE, isValidTimeZone } from '@/lib/school-settings'
import { siteOrigin } from '@/lib/site-origin'

export const maxDuration = 60
/** Emails sent per run. The rest go out on the next daily run, which keeps this inside the time limit. */
const EMAIL_BUDGET = 60

function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const given = Buffer.from(req.headers.get('authorization') ?? '')
  const wanted = Buffer.from(`Bearer ${secret}`)
  return given.length === wanted.length && timingSafeEqual(given, wanted)
}

/**
 * Runs daily (see vercel.json). For each school, in its own time zone:
 * - from the school's chosen day (the 25th unless changed), drafts next month's tuition invoices (never sent from here);
 * - emails a reminder for open invoices that are due soon or overdue, once each.
 */
export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const admin = createAdminClient()
  // The generation-day column comes from a newer migration; without it every school uses the 25th.
  let { data: schools, error } = (await admin
    .from('schools')
    .select('id,time_zone,invoice_reminders,invoice_generation_day')) as {
    data: Array<Record<string, unknown>> | null
    error: unknown
  }
  if (error)
    ({ data: schools, error } = (await admin.from('schools').select('id,time_zone,invoice_reminders')) as {
      data: Array<Record<string, unknown>> | null
      error: unknown
    })
  if (error) return NextResponse.json({ error: 'Schools could not be loaded.' }, { status: 503 })

  const origin = siteOrigin(req.nextUrl.origin)
  let drafted = 0
  let reminded = 0
  let failed = 0
  let budget = emailConfigured() ? EMAIL_BUDGET : 0
  for (const school of schools ?? []) {
    try {
      const zone = isValidTimeZone(school.time_zone) ? school.time_zone : DEFAULT_TIME_ZONE
      const today = schoolToday(zone)
      if (isGenerationDay(today, Number(school.invoice_generation_day) || undefined)) {
        const period = nextBillingPeriod(today)
        const count = await createDraftInvoices(admin, school.id as string, period)
        drafted += count

        if (count > 0) {
          const { data: drafts } = await admin
            .from('invoices')
            .select('id,family_id,amount,currency,description')
            .eq('school_id', school.id)
            .eq('billing_period', period)
            .eq('status', 'draft')

          if (drafts && drafts.length > 0) {
            const familyIds = drafts.map((d) => d.family_id).filter(Boolean) as string[]
            if (familyIds.length > 0) {
              let famRes: any = await admin
                .from('families')
                .select('id,payment_split_notes,notes')
                .in('id', familyIds)
              if (famRes.error) {
                famRes = await admin
                  .from('families')
                  .select('id,payment_split_notes')
                  .in('id', familyIds)
              }
              const families = famRes.data || []
              for (const invoice of drafts) {
                const fam = families.find((f: any) => f.id === invoice.family_id)
                const rawNotes = (fam as any)?.notes || (fam as any)?.payment_split_notes
                if (rawNotes && typeof rawNotes === 'string' && rawNotes.includes('[BILLING_PROFILE]')) {
                  const profile = parseFamilyBillingProfile(rawNotes, invoice.family_id)
                  const hasProfileAid =
                    profile.tier !== 'tier_1_full' ||
                    profile.voucherProgram !== 'none' ||
                    (profile.discountPercent || 0) > 0 ||
                    (profile.discountAmount || 0) > 0

                  if (hasProfileAid) {
                    const netResult = calculateFamilyNetTuition({
                      profile,
                      totalBaseTuition: Number(invoice.amount) || 0,
                      currency: invoice.currency || 'USD',
                    })
                    const newDescription = invoice.description
                      ? `${invoice.description}\n\n${netResult.breakdownText}`
                      : netResult.breakdownText

                    await admin
                      .from('invoices')
                      .update({
                        amount: netResult.netParentDue,
                        description: newDescription,
                      })
                      .eq('id', invoice.id)
                  }
                }
              }
            }
          }
        }
      }

      if (school.invoice_reminders === false || budget <= 0) continue
      const { data: open } = await admin
        .from('invoices')
        .select('id,due_date,sent_at,due_reminder_at,overdue_reminder_at')
        .eq('school_id', school.id)
        .eq('status', 'sent')
        .not('due_date', 'is', null)
        .order('due_date')
        .limit(500)
      const groups = { due_soon: [] as string[], overdue: [] as string[] }
      for (const invoice of open ?? []) {
        const kind = reminderDue(invoice, today)
        if (kind) groups[kind].push(invoice.id as string)
      }
      for (const kind of ['overdue', 'due_soon'] as const) {
        const ids = groups[kind].slice(0, budget)
        if (!ids.length) continue
        const result = await emailInvoices(admin, school.id as string, ids, kind, origin)
        reminded += result.sent
        failed += result.failed
        budget -= ids.length
      }
    } catch {
      failed += 1
    }
  }
  return NextResponse.json({ drafted, reminded, failed })
}
