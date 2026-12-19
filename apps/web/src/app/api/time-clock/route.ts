import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { schoolToday, validateCheckDirection } from '@/lib/attendance-timeclock'

export async function GET(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'teacher_guide') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const admin = createAdminClient()
  let schoolId: string | null = null
  let timeZone = 'America/New_York'
  let teacherStaffMemberId: string | null = null

  if (role === 'operator') {
    const { data: school } = await admin
      .from('schools')
      .select('id, time_zone')
      .eq('operator_id', user.id)
      .maybeSingle()
    if (!school) return NextResponse.json({ entries: [], staff: [] })
    schoolId = school.id
    if (school.time_zone) timeZone = school.time_zone
  } else {
    // teacher_guide
    const workspace = await getTeacherWorkspace(user)
    if (!workspace.schoolId) return NextResponse.json({ entries: [], staff: [] })
    schoolId = workspace.schoolId

    const { data: school } = await admin
      .from('schools')
      .select('time_zone')
      .eq('id', schoolId)
      .maybeSingle()
    if (school?.time_zone) timeZone = school.time_zone

    const { data: staffMember } = await admin
      .from('staff_members')
      .select('id')
      .eq('school_id', schoolId)
      .eq('user_id', user.id)
      .maybeSingle()

    teacherStaffMemberId = staffMember?.id || null
  }

  const { searchParams } = new URL(req.url)
  const today = schoolToday(timeZone)
  const fromDate = searchParams.get('from') || today
  const toDate = searchParams.get('to') || today

  const fromIso = `${fromDate}T00:00:00.000Z`
  const toIso = `${toDate}T23:59:59.999Z`

  if (role === 'operator') {
    const [staffResult, entriesResult, openResult] = await Promise.all([
      admin
        .from('staff_members')
        .select('id, name, email, role, status')
        .eq('school_id', schoolId)
        .order('name'),
      admin
        .from('staff_time_entries')
        .select('*, staff_members(id, name, email, role)')
        .eq('school_id', schoolId)
        .gte('clock_in_at', fromIso)
        .lte('clock_in_at', toIso)
        .order('clock_in_at', { ascending: false }),
      admin
        .from('staff_time_entries')
        .select('*, staff_members(id, name, email, role)')
        .eq('school_id', schoolId)
        .is('clock_out_at', null)
        .order('clock_in_at', { ascending: false }),
    ])

    const entriesMap = new Map<string, unknown>()
    for (const e of openResult.data || []) {
      entriesMap.set(e.id, e)
    }
    for (const e of entriesResult.data || []) {
      entriesMap.set(e.id, e)
    }

    const allEntries = Array.from(entriesMap.values())

    return NextResponse.json({
      school_id: schoolId,
      time_zone: timeZone,
      staff: staffResult.data || [],
      entries: allEntries,
      open_entries: openResult.data || [],
    })
  }

  // teacher_guide: see only own entries and open shift
  if (!teacherStaffMemberId) {
    return NextResponse.json({
      staff_member: null,
      entries: [],
      open_entry: null,
    })
  }

  const [staffRecord, myEntries, myOpen] = await Promise.all([
    admin
      .from('staff_members')
      .select('id, name, email, role, status')
      .eq('id', teacherStaffMemberId)
      .single(),
    admin
      .from('staff_time_entries')
      .select('*, staff_members(id, name, email, role)')
      .eq('school_id', schoolId)
      .eq('staff_member_id', teacherStaffMemberId)
      .gte('clock_in_at', fromIso)
      .lte('clock_in_at', toIso)
      .order('clock_in_at', { ascending: false }),
    admin
      .from('staff_time_entries')
      .select('*, staff_members(id, name, email, role)')
      .eq('school_id', schoolId)
      .eq('staff_member_id', teacherStaffMemberId)
      .is('clock_out_at', null)
      .maybeSingle(),
  ])

  return NextResponse.json({
    staff_member: staffRecord.data,
    entries: myEntries.data || [],
    open_entry: myOpen.data || null,
  })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'teacher_guide') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const admin = createAdminClient()
  let schoolId: string | null = null

  if (role === 'operator') {
    const { data: school } = await admin
      .from('schools')
      .select('id')
      .eq('operator_id', user.id)
      .maybeSingle()
    if (!school) return NextResponse.json({ error: 'No school found' }, { status: 404 })
    schoolId = school.id
  } else {
    const workspace = await getTeacherWorkspace(user)
    if (!workspace.schoolId) {
      return NextResponse.json({ error: 'No school assigned to teacher' }, { status: 404 })
    }
    schoolId = workspace.schoolId
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 })
  }

  const { staff_member_id: reqStaffId, direction, note, category } = body

  let validDirection: 'in' | 'out'
  try {
    validDirection = validateCheckDirection(direction)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid direction'
    return NextResponse.json({ error: message }, { status: 400 })
  }

  let targetStaffId: string | null = null

  if (role === 'teacher_guide') {
    const { data: selfStaff } = await admin
      .from('staff_members')
      .select('id')
      .eq('school_id', schoolId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!selfStaff) {
      return NextResponse.json(
        { error: 'No active staff record found for your user account.' },
        { status: 404 },
      )
    }
    targetStaffId = selfStaff.id
  } else {
    // operator
    if (typeof reqStaffId === 'string' && reqStaffId) {
      const { data: staffMember } = await admin
        .from('staff_members')
        .select('id')
        .eq('school_id', schoolId)
        .eq('id', reqStaffId)
        .maybeSingle()
      if (!staffMember) {
        return NextResponse.json({ error: 'Staff member not found in this school.' }, { status: 404 })
      }
      targetStaffId = staffMember.id
    } else {
      // Operator self-clock-in: look for operator staff_member record
      const { data: opStaff } = await admin
        .from('staff_members')
        .select('id')
        .eq('school_id', schoolId)
        .eq('user_id', user.id)
        .maybeSingle()

      if (opStaff) {
        targetStaffId = opStaff.id
      } else {
        return NextResponse.json({ error: 'staff_member_id is required' }, { status: 400 })
      }
    }
  }

  const nowIso = new Date().toISOString()
  const trimmedNote = typeof note === 'string' && note.trim().length > 0 ? note.trim().slice(0, 1000) : null
  const validCategory = typeof category === 'string' && category.trim().length > 0 ? category.trim() : null

  if (validDirection === 'in') {
    // Check if staff member already has an open entry
    const { data: openShift } = await admin
      .from('staff_time_entries')
      .select('id, clock_in_at')
      .eq('staff_member_id', targetStaffId)
      .is('clock_out_at', null)
      .maybeSingle()

    if (openShift) {
      return NextResponse.json(
        { error: 'Staff member is already clocked in with an open shift.' },
        { status: 400 },
      )
    }

    const categoryPrefix = validCategory ? `[Category:${validCategory}]` : ''
    const clockInNote = categoryPrefix
      ? (trimmedNote ? `${categoryPrefix} ${trimmedNote}` : categoryPrefix)
      : trimmedNote

    const { data: newEntry, error: insertError } = await admin
      .from('staff_time_entries')
      .insert({
        school_id: schoolId,
        staff_member_id: targetStaffId,
        clock_in_at: nowIso,
        note: clockInNote,
      })
      .select('*, staff_members(id, name, email, role)')
      .single()

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, entry: newEntry })
  }

  // validDirection === 'out'
  const { data: openShift } = await admin
    .from('staff_time_entries')
    .select('id, clock_in_at, note')
    .eq('staff_member_id', targetStaffId)
    .is('clock_out_at', null)
    .order('clock_in_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!openShift) {
    return NextResponse.json(
      { error: 'No open clock-in shift found for this staff member.' },
      { status: 400 },
    )
  }

  const updatedNote = trimmedNote ? (openShift.note ? `${openShift.note} | ${trimmedNote}` : trimmedNote) : openShift.note

  const { data: closedEntry, error: updateError } = await admin
    .from('staff_time_entries')
    .update({
      clock_out_at: nowIso,
      note: updatedNote,
    })
    .eq('id', openShift.id)
    .select('*, staff_members(id, name, email, role)')
    .single()

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 400 })
  }

  return NextResponse.json({ success: true, entry: closedEntry })
}
