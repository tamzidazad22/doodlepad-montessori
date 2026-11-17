import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { normalizeModuleVisibility, preserveSchoolModel } from '@/lib/modules'
import { parseSchoolSettings } from '@/lib/school-settings'

// Postgres "undefined column" and PostgREST "column not in schema cache": the settings migration
// has not been applied yet.
const MISSING_COLUMN = new Set(['42703', 'PGRST204'])

export async function PUT(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (getUserRole(user) !== 'operator')
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const parsed = parseSchoolSettings(body)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const requestedVisibility = (body as Record<string, unknown>).module_visibility
  let module_visibility = normalizeModuleVisibility(requestedVisibility)
  const admin = createAdminClient()
  if (!module_visibility.school_model) {
    const { data, error } = await admin.from('schools').select('module_visibility')
      .eq('operator_id', user.id).maybeSingle()
    if (error && !MISSING_COLUMN.has(error.code ?? '')) {
      return NextResponse.json({ error: 'Your settings could not be saved.' }, { status: 500 })
    }
    module_visibility = preserveSchoolModel(requestedVisibility, data?.module_visibility)
  }

  const update = (payload: Record<string, unknown>) =>
    admin.from('schools').update(payload).eq('operator_id', user.id).select().single()

  // Newest columns first, then older ones, so saving keeps working until every settings
  // migration has been applied. `pendingUpdate` tells the page something was left out.
  const v = parsed.value
  const { recurring_enabled: _recurring, ...withoutRecurring } = v
  const { invoice_generation_day: _day, ...withoutDay } = withoutRecurring
  const { monthly_fee: _fee, invoice_reminders: _reminders, ...withoutFee } = withoutDay
  void _recurring
  void _day
  void _fee
  void _reminders
  const tiers: Record<string, unknown>[] = [
    { ...v, module_visibility },
    { ...withoutRecurring, module_visibility },
    { ...withoutDay, module_visibility },
    { ...withoutFee, module_visibility },
    {
      name: v.name,
      time_zone: v.time_zone,
      currency: v.currency,
      payment_instructions: v.payment_instructions,
      module_visibility,
    },
    { name: v.name, module_visibility },
  ]
  let data: unknown = null
  let error: { code?: string } | null = null
  let pendingUpdate = false
  for (const [index, payload] of tiers.entries()) {
    ;({ data, error } = await update(payload))
    if (!error || !MISSING_COLUMN.has(error.code ?? '')) {
      pendingUpdate = index > 0
      break
    }
  }
  if (error) return NextResponse.json({ error: 'Your settings could not be saved.' }, { status: 500 })
  return NextResponse.json({ school: data, pendingUpdate })
}
