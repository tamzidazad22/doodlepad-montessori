import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { findActiveOperatorSchoolId } from '@/lib/auth/operator'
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
  const role = getUserRole(user)
  if (!isOperatorRole(role))
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { schoolId } = await findActiveOperatorSchoolId(user.id)
  if (!schoolId) {
    return NextResponse.json({ error: 'School not found' }, { status: 404 })
  }

  const body = await req.json().catch(() => null)
  const parsed = parseSchoolSettings(body)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const requestedVisibility = (body as Record<string, unknown>).module_visibility
  let module_visibility = normalizeModuleVisibility(requestedVisibility)
  let expectedVisibility: unknown = null
  const admin = createAdminClient()
  {
    const { data, error } = await admin.from('schools').select('module_visibility')
      .eq('id', schoolId).maybeSingle()
    if (error && !MISSING_COLUMN.has(error.code ?? '')) {
      return NextResponse.json({ error: 'Your settings could not be saved.' }, { status: 500 })
    }
    expectedVisibility = data?.module_visibility ?? null
    module_visibility = preserveSchoolModel(requestedVisibility, expectedVisibility)
  }

  const update = (payload: Record<string, unknown>) => {
    const query = admin.from('schools').update(payload).eq('id', schoolId)
    const guarded = expectedVisibility === null
      ? query.is('module_visibility', null)
      : query.filter('module_visibility', 'eq', JSON.stringify(expectedVisibility))
    return guarded.select().maybeSingle()
  }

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
  if (!data) return NextResponse.json({ error: 'School settings changed. Refresh and save again.' }, { status: 409 })
  return NextResponse.json({ school: data, pendingUpdate })
}
