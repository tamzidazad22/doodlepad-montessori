import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { validateTimeEntryCorrection } from '@/lib/attendance-timeclock'

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (role !== 'operator') {
    return NextResponse.json({ error: 'Only school operators can edit staff time entries.' }, { status: 403 })
  }

  const { id } = await params
  if (!id) return NextResponse.json({ error: 'Entry ID is required' }, { status: 400 })

  const admin = createAdminClient()
  const { data: school } = await admin
    .from('schools')
    .select('id')
    .eq('operator_id', user.id)
    .maybeSingle()

  if (!school) return NextResponse.json({ error: 'No school found' }, { status: 404 })

  // Verify the time entry belongs to this school
  const { data: existingEntry, error: findError } = await admin
    .from('staff_time_entries')
    .select('id, school_id, clock_in_at, clock_out_at, note')
    .eq('id', id)
    .eq('school_id', school.id)
    .maybeSingle()

  if (findError || !existingEntry) {
    return NextResponse.json({ error: 'Time entry not found in your school.' }, { status: 404 })
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const { clock_in_at, clock_out_at, note } = body

  let validated
  try {
    validated = validateTimeEntryCorrection({
      clockInAt: typeof clock_in_at === 'string' ? clock_in_at : existingEntry.clock_in_at,
      clockOutAt: clock_out_at === null ? null : typeof clock_out_at === 'string' ? clock_out_at : existingEntry.clock_out_at,
      note: typeof note === 'string' ? note : existingEntry.note,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid time correction payload'
    return NextResponse.json({ error: message }, { status: 400 })
  }

  const nowIso = new Date().toISOString()
  const { data: updatedEntry, error: updateError } = await admin
    .from('staff_time_entries')
    .update({
      clock_in_at: validated.clock_in_at,
      clock_out_at: validated.clock_out_at,
      note: validated.note,
      edited_by: user.id,
      edited_at: nowIso,
    })
    .eq('id', id)
    .eq('school_id', school.id)
    .select('*, staff_members(id, name, email, role)')
    .single()

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 400 })
  }

  return NextResponse.json({
    success: true,
    entry: updatedEntry,
  })
}
