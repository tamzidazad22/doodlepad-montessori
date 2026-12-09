import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { buildDraftInvoice, nextBillingPeriod, schoolToday } from '@/lib/recurring-billing'
import { calculateFamilyNetTuition, parseFamilyBillingProfile } from '@/lib/family-billing-profile'
import { monthlyInvoiceCoverage } from '@/lib/invoice-coverage'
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
  const schoolQuery = (columns: string) =>
    admin.from('schools').select(columns).eq('id', schoolId).maybeSingle()
  type SchoolRow = { monthly_fee: number | null; currency: string | null; recurring_enabled?: boolean | null }
  let result = await schoolQuery('monthly_fee,currency,recurring_enabled')
  // Before the admission update there is no switch, and a school that has recurring fees bills them.
  if (['42703', 'PGRST204'].includes(result.error?.code ?? '')) result = await schoolQuery('monthly_fee,currency')
  const school = result.data as unknown as SchoolRow | null
  // A school with recurring tuition on but no fee still gets drafts, at 0, for the operator to fill in.
  if (result.error || !school) return 0
  // The school does not charge recurring tuition: nothing to draft.
  if (school.recurring_enabled === false) return 0

  let families = admin
    .from('families')
    .select('id,email,payment_split_notes')
    .eq('school_id', schoolId)
    .eq('status', 'active')
  if (familyIds) families = families.in('id', familyIds)
  // Only admitted children are billed tuition; one still waiting on the admission fee is not.
  const activeChildren = () =>
    admin
      .from('students')
      .select('family_id,first_name,last_name')
      .eq('school_id', schoolId)
      .eq('status', 'active')
      .not('family_id', 'is', null)
      .order('first_name')
  const [{ data: familyRows }, admittedChildren, { data: existing }] = await Promise.all([
    families,
    activeChildren().eq('admission_status', 'admitted'),
    admin.from('invoices').select('family_id').eq('school_id', schoolId).eq('billing_period', period),
  ])
  // Before the admission migration runs there is no such column, and every child counts.
  const noColumn = ['42703', 'PGRST204'].includes(admittedChildren.error?.code ?? '')
  const children = noColumn ? (await activeChildren()).data : admittedChildren.data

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
    const profile = parseFamilyBillingProfile(family.payment_split_notes, family.id)
    if (
      profile.slidingScaleMonthlyRate !== undefined ||
      profile.tier !== 'tier_1_full' ||
      profile.voucherProgram !== 'none' ||
      (profile.discountAmount ?? 0) > 0
    ) {
      const tuition = calculateFamilyNetTuition({
        profile,
        totalBaseTuition: draft.amount,
        currency: draft.currency,
      })
      draft.amount = tuition.netParentDue
      draft.description = profile.slidingScaleMonthlyRate !== undefined
        ? `Sliding scale monthly tuition: ${tuition.breakdownText}`
        : `${draft.description}

${tuition.breakdownText}`
    }
    rows.push({
      ...draft,
      ...monthlyInvoiceCoverage(period),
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
