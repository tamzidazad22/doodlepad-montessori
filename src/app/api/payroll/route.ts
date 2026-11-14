import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getRequestUser } from '@/lib/auth/request-user'
import {
  type PayCycleType,
  type StaffCompensationProfile,
  type PayrollCycle,
  generatePayPeriod,
  listPayPeriods,
  aggregatePayrollItems,
  auditPayrollItems,
} from '@/lib/payroll'
import type { SessionRecord } from '@/lib/timesheets'

export async function GET(req: NextRequest) {
  const user = await getRequestUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const role = getUserRole(user)
  if (role !== 'operator') {
    return NextResponse.json({ error: 'Forbidden: Operator access required' }, { status: 403 })
  }

  const admin = createAdminClient()
  const { data: school } = await admin
    .from('schools')
    .select('id, name, time_zone')
    .eq('operator_id', user.id)
    .maybeSingle()

  if (!school) {
    return NextResponse.json({ error: 'School not found' }, { status: 404 })
  }

  const { searchParams } = new URL(req.url)
  const cycleType = (searchParams.get('cycle_type') || 'biweekly') as PayCycleType
  const defaultPeriod = generatePayPeriod(cycleType)
  const startDate = searchParams.get('start_date') || defaultPeriod.startDate
  const endDate = searchParams.get('end_date') || defaultPeriod.endDate

  const startIso = `${startDate}T00:00:00.000Z`
  const endIso = `${endDate}T23:59:59.999Z`

  // Fetch staff members, learning sessions, and timeclock entries in parallel
  const [staffRes, sessionsRes, timeEntriesRes, openShiftsRes, savedCompRes, savedCycleRes] =
    await Promise.all([
      admin
        .from('staff_members')
        .select('*')
        .eq('school_id', school.id)
        .order('name'),
      admin
        .from('learning_sessions')
        .select('id,class_id,activity_snapshot,guide_ids,starts_at,ends_at,status')
        .eq('school_id', school.id)
        .gte('starts_at', startIso)
        .lte('starts_at', endIso)
        .order('starts_at', { ascending: false }),
      admin
        .from('staff_time_entries')
        .select('*')
        .eq('school_id', school.id)
        .gte('clock_in_at', startIso)
        .lte('clock_in_at', endIso),
      admin
        .from('staff_time_entries')
        .select('id,staff_member_id,clock_in_at,clock_out_at')
        .eq('school_id', school.id)
        .is('clock_out_at', null),
      Promise.resolve(
        admin
          .from('staff_compensation_profiles')
          .select('*')
          .eq('school_id', school.id)
      ).catch(() => ({ data: null })),
      Promise.resolve(
        admin
          .from('payroll_cycles')
          .select('*')
          .eq('school_id', school.id)
          .eq('cycle_type', cycleType)
          .eq('start_date', startDate)
          .eq('end_date', endDate)
          .maybeSingle()
      ).catch(() => ({ data: null })),
    ])

  const staff = staffRes.data || []
  const sessions = (sessionsRes.data || []) as SessionRecord[]
  const timeEntries = timeEntriesRes.data || []
  const openShifts = openShiftsRes.data || []

  // Build compensation profile dictionary
  const compMap: Record<string, Partial<StaffCompensationProfile>> = {}
  if (Array.isArray(savedCompRes.data)) {
    for (const row of savedCompRes.data) {
      compMap[row.staff_id] = {
        staff_id: row.staff_id,
        hourly_rate: Number(row.hourly_rate) || 40,
        prep_rate: row.prep_rate ? Number(row.prep_rate) : undefined,
        meeting_rate: row.meeting_rate ? Number(row.meeting_rate) : undefined,
        overtime_rate: row.overtime_rate ? Number(row.overtime_rate) : undefined,
        adp_associate_oid: row.adp_associate_oid || null,
        employee_id: row.employee_id || null,
        pay_type: row.pay_type || 'hourly',
        stipend_amount: row.stipend_amount ? Number(row.stipend_amount) : 0,
      }
    }
  }

  // Aggregate items and run pre-flight audit
  const items = aggregatePayrollItems({
    staff,
    compensationProfiles: compMap,
    sessions,
    timeEntries,
    startDate,
    endDate,
  })

  const audit = auditPayrollItems(items, openShifts)

  let totalRegularHours = 0
  let totalOvertimeHours = 0
  let totalPrepHours = 0
  let totalMeetingHours = 0

  for (const it of items) {
    totalRegularHours += it.regular_hours
    totalOvertimeHours += it.overtime_hours
    totalPrepHours += it.prep_hours
    totalMeetingHours += it.meeting_hours
  }

  const savedCycle = savedCycleRes.data
  const cycle: PayrollCycle = {
    id: savedCycle?.id || `cycle-${school.id}-${startDate}_${endDate}`,
    school_id: school.id,
    cycle_type: cycleType,
    start_date: startDate,
    end_date: endDate,
    status: savedCycle?.status || (audit.status === 'clean' ? 'draft' : 'review'),
    total_gross_pay: audit.totalGrossPay,
    total_hours: audit.totalHours,
    total_regular_hours: Math.round(totalRegularHours * 100) / 100,
    total_overtime_hours: Math.round(totalOvertimeHours * 100) / 100,
    total_prep_hours: Math.round(totalPrepHours * 100) / 100,
    total_meeting_hours: Math.round(totalMeetingHours * 100) / 100,
    total_staff_count: staff.length,
    adp_batch_id: savedCycle?.adp_batch_id || null,
    synced_at: savedCycle?.synced_at || null,
    items,
    audit_alerts: audit.alerts,
  }

  const payPeriods = listPayPeriods(cycleType, 6)

  return NextResponse.json({
    school_id: school.id,
    school_name: school.name,
    cycle,
    compensation_profiles: compMap,
    stats: {
      total_gross_pay: audit.totalGrossPay,
      total_hours: audit.totalHours,
      total_regular_hours: Math.round(totalRegularHours * 100) / 100,
      total_overtime_hours: Math.round(totalOvertimeHours * 100) / 100,
      total_prep_hours: Math.round(totalPrepHours * 100) / 100,
      total_meeting_hours: Math.round(totalMeetingHours * 100) / 100,
      total_staff_count: staff.length,
      audit_status: audit.status,
      missing_aoid_count: audit.missingAoidCount,
      open_shifts_count: audit.openShiftsCount,
      overtime_count: audit.overtimeCount,
      negative_hours_count: audit.negativeHoursCount,
    },
    pay_periods: payPeriods,
  })
}

export async function POST(req: NextRequest) {
  const user = await getRequestUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const role = getUserRole(user)
  if (role !== 'operator') {
    return NextResponse.json({ error: 'Forbidden: Operator access required' }, { status: 403 })
  }

  const admin = createAdminClient()
  const { data: school } = await admin
    .from('schools')
    .select('id, name')
    .eq('operator_id', user.id)
    .maybeSingle()

  if (!school) {
    return NextResponse.json({ error: 'School not found' }, { status: 404 })
  }

  let body: Record<string, unknown> = {}
  try {
    body = await req.json()
  } catch {
    body = {}
  }

  const cycleType = (body.cycle_type || 'biweekly') as PayCycleType
  const defaultPeriod = generatePayPeriod(cycleType)
  const startDate = (body.start_date as string) || defaultPeriod.startDate
  const endDate = (body.end_date as string) || defaultPeriod.endDate

  const startIso = `${startDate}T00:00:00.000Z`
  const endIso = `${endDate}T23:59:59.999Z`

  const [staffRes, sessionsRes, timeEntriesRes, openShiftsRes, savedCompRes] = await Promise.all([
    admin.from('staff_members').select('*').eq('school_id', school.id).order('name'),
    admin
      .from('learning_sessions')
      .select('id,class_id,activity_snapshot,guide_ids,starts_at,ends_at,status')
      .eq('school_id', school.id)
      .gte('starts_at', startIso)
      .lte('starts_at', endIso),
    admin
      .from('staff_time_entries')
      .select('*')
      .eq('school_id', school.id)
      .gte('clock_in_at', startIso)
      .lte('clock_in_at', endIso),
    admin
      .from('staff_time_entries')
      .select('id,staff_member_id,clock_in_at,clock_out_at')
      .eq('school_id', school.id)
      .is('clock_out_at', null),
    Promise.resolve(
      admin
        .from('staff_compensation_profiles')
        .select('*')
        .eq('school_id', school.id)
    ).catch(() => ({ data: null })),
  ])

  const staff = staffRes.data || []
  const sessions = (sessionsRes.data || []) as SessionRecord[]
  const timeEntries = timeEntriesRes.data || []
  const openShifts = openShiftsRes.data || []

  const compMap: Record<string, Partial<StaffCompensationProfile>> = {}
  if (Array.isArray(savedCompRes.data)) {
    for (const row of savedCompRes.data) {
      compMap[row.staff_id] = {
        staff_id: row.staff_id,
        hourly_rate: Number(row.hourly_rate) || 40,
        prep_rate: row.prep_rate ? Number(row.prep_rate) : undefined,
        meeting_rate: row.meeting_rate ? Number(row.meeting_rate) : undefined,
        overtime_rate: row.overtime_rate ? Number(row.overtime_rate) : undefined,
        adp_associate_oid: row.adp_associate_oid || null,
        employee_id: row.employee_id || null,
        pay_type: row.pay_type || 'hourly',
        stipend_amount: row.stipend_amount ? Number(row.stipend_amount) : 0,
      }
    }
  }

  const items = aggregatePayrollItems({
    staff,
    compensationProfiles: compMap,
    sessions,
    timeEntries,
    startDate,
    endDate,
  })

  const audit = auditPayrollItems(items, openShifts)

  let totalRegularHours = 0
  let totalOvertimeHours = 0
  let totalPrepHours = 0
  let totalMeetingHours = 0

  for (const it of items) {
    totalRegularHours += it.regular_hours
    totalOvertimeHours += it.overtime_hours
    totalPrepHours += it.prep_hours
    totalMeetingHours += it.meeting_hours
  }

  const cycle: PayrollCycle = {
    id: `cycle-${school.id}-${startDate}_${endDate}`,
    school_id: school.id,
    cycle_type: cycleType,
    start_date: startDate,
    end_date: endDate,
    status: audit.status === 'clean' ? 'draft' : 'review',
    total_gross_pay: audit.totalGrossPay,
    total_hours: audit.totalHours,
    total_regular_hours: Math.round(totalRegularHours * 100) / 100,
    total_overtime_hours: Math.round(totalOvertimeHours * 100) / 100,
    total_prep_hours: Math.round(totalPrepHours * 100) / 100,
    total_meeting_hours: Math.round(totalMeetingHours * 100) / 100,
    total_staff_count: staff.length,
    items,
    audit_alerts: audit.alerts,
  }

  // Persist cycle state if table exists
  try {
    await admin.from('payroll_cycles').upsert(
      {
        school_id: school.id,
        cycle_type: cycleType,
        start_date: startDate,
        end_date: endDate,
        status: cycle.status,
        total_gross_pay: cycle.total_gross_pay,
        total_hours: cycle.total_hours,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'school_id,cycle_type,start_date,end_date' }
    )
  } catch {
    // Graceful fallback if table is not yet migrated
  }

  return NextResponse.json({
    success: true,
    cycle,
    stats: {
      total_gross_pay: audit.totalGrossPay,
      total_hours: audit.totalHours,
      total_regular_hours: Math.round(totalRegularHours * 100) / 100,
      total_overtime_hours: Math.round(totalOvertimeHours * 100) / 100,
      total_prep_hours: Math.round(totalPrepHours * 100) / 100,
      total_meeting_hours: Math.round(totalMeetingHours * 100) / 100,
      total_staff_count: staff.length,
      audit_status: audit.status,
    },
  })
}
