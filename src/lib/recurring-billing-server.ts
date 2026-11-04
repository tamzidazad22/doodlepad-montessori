import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { buildDraftInvoice, nextBillingPeriod, schoolToday } from '@/lib/recurring-billing'
import { DEFAULT_TIME_ZONE, isValidTimeZone } from '@/lib/school-settings'

/**
 * Creates the draft invoice for each active family for the month starting at `period`. Families
 * that already have one for that month (in any status) are left alone, so this is safe to repeat.
 * Returns how many drafts were created.
 */
export async function createDraftInvoices(
  admin: SupabaseClient,
  schoolId: string,
  period: string,
  familyIds?: string[],
) {
  const { data: school, error: schoolError } = await admin
    .from('schools')
    .select('monthly_fee,currency')
    .eq('id', schoolId)
    .maybeSingle()
  // A missing column means the migration has not run yet: nothing to bill. A school with no fee
  // still gets drafts, at 0, for the operator to fill in.
  if (schoolError || !school) return 0

  let families = admin
    .from('families')
    .select('id,email')
    .eq('school_id', schoolId)
    .eq('status', 'active')
  if (familyIds) families = families.in('id', familyIds)
  const [{ data: familyRows }, { data: children }, { data: existing }] = await Promise.all([
    families,
    admin
      .from('students')
      .select('family_id,first_name,last_name')
      .eq('school_id', schoolId)
      .eq('status', 'active')
      .not('family_id', 'is', null)
      .order('first_name'),
    admin.from('invoices').select('family_id').eq('school_id', schoolId).eq('billing_period', period),
  ])

  const billed = new Set((existing ?? []).map((i) => i.family_id as string))
  const rows = []
  for (const family of familyRows ?? []) {
    if (billed.has(family.id as string)) continue
    const draft = buildDraftInvoice(
      (children ?? []).filter((c) => c.family_id === family.id),
      Number(school.monthly_fee ?? 0),
      String(school.currency || 'USD').toUpperCase(),
      period,
    )
    if (!draft) continue
    rows.push({
      ...draft,
      school_id: schoolId,
      family_id: family.id,
      parent_email: String(family.email).toLowerCase(),
      status: 'draft',
      sent_at: null,
    })
  }
  if (!rows.length) return 0
  // The unique index decides: a draft made a moment ago by another run is skipped, not duplicated.
  const { data: created, error } = await admin
    .from('invoices')
    .upsert(rows, { onConflict: 'family_id,billing_period', ignoreDuplicates: true })
    .select('id')
  return error ? 0 : (created?.length ?? 0)
}

/** A new family's first draft: tuition due on the coming 1st, in the school's own time zone. */
export async function draftFirstInvoice(admin: SupabaseClient, schoolId: string, familyId: string) {
  const { data: school } = await admin.from('schools').select('time_zone').eq('id', schoolId).maybeSingle()
  const zone = isValidTimeZone(school?.time_zone) ? school.time_zone : DEFAULT_TIME_ZONE
  return createDraftInvoices(admin, schoolId, nextBillingPeriod(schoolToday(zone)), [familyId])
}
