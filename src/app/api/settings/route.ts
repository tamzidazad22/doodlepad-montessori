import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { normalizeModuleVisibility } from '@/lib/modules'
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
  const module_visibility = normalizeModuleVisibility(
    (body as Record<string, unknown>).module_visibility,
  )

  const admin = createAdminClient()
  const update = (payload: Record<string, unknown>) =>
    admin.from('schools').update(payload).eq('operator_id', user.id).select().single()

  let { data, error } = await update({ ...parsed.value, module_visibility })
  let pendingUpdate = false
  if (error && MISSING_COLUMN.has(error.code)) {
    // Still save the name and features, and say the rest needs a database update.
    ;({ data, error } = await update({ name: parsed.value.name, module_visibility }))
    pendingUpdate = true
  }
  if (error) return NextResponse.json({ error: 'Your settings could not be saved.' }, { status: 500 })
  return NextResponse.json({ school: data, pendingUpdate })
}
