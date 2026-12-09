import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getRequestUser } from '@/lib/auth/request-user'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import {
  type PayCycleType,
  type StaffCompensationProfile,
  type PayrollCycle,
  generatePayPeriod,
  aggregatePayrollItems,
  auditPayrollItems,
} from '@/lib/payroll'
import {
  buildAdpPayDataPayload,
  validateAdpPayDataPayload,
  transmitAdpPayDataInput,
} from '@/lib/adp/client'
import type { SessionRecord } from '@/lib/timesheets'

export async function POST(req: NextRequest) {
  const user = await getRequestUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const role = getUserRole(user)
  if (!isOperatorRole(role)) {
    return NextResponse.json({ error: 'Forbidden: Operator access required' }, { status: 403 })
  }

  const admin = createAdminClient()
  const { schoolId: ctxSchoolId } = await getPrimarySchoolContextForUser(user, role)

  let school: { id: string; name: string | null } | null = null
  if (ctxSchoolId) {
    const { data } = await admin.from('schools').select('id, name').eq('id', ctxSchoolId).maybeSingle()
    school = data
  }
  if (!school) {
    const { data } = await admin.from('schools').select('id, name').eq('operator_id', user.id).maybeSingle()
    school = data
  }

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
  const payGroupCode = (body.pay_group_code as string) || process.env.ADP_PAY_GROUP_CODE || 'DOODLEPAD'

  const startIso = `${startDate}T00:00:00.000Z`
  const endIso = `${endDate}T23:59:59.999Z`

  // Fetch current data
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

  // Pre-flight audit
  const audit = auditPayrollItems(items, openShifts)

  // Fail if blocked by unclosed shifts or negative hours
  if (audit.openShiftsCount > 0) {
    return NextResponse.json(
      {
        error: 'Pre-flight anomaly detected: open shifts must be clocked out before syncing to ADP.',
        alerts: audit.alerts,
      },
      { status: 400 }
    )
  }

  if (audit.negativeHoursCount > 0) {
    return NextResponse.json(
      {
        error: 'Pre-flight anomaly detected: negative hours must be resolved before syncing to ADP.',
        alerts: audit.alerts,
      },
      { status: 400 }
    )
  }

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
    status: 'review',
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

  // Construct ADP Pay Data Input payload
  const adpPayload = buildAdpPayDataPayload(cycle, { payGroupCode })

  // Run strict ADP pre-flight validation
  const validation = validateAdpPayDataPayload(adpPayload)
  if (!validation.valid) {
    return NextResponse.json(
      {
        error: 'ADP Pre-flight Validation Failed',
        errors: validation.errors,
        warnings: validation.warnings,
      },
      { status: 400 }
    )
  }

  // Transmit payload to ADP API (mockable / configurable)
  const syncResult = await transmitAdpPayDataInput(adpPayload)

  if (!syncResult.success) {
    return NextResponse.json(
      {
        error: 'Failed to transmit payroll to ADP',
        details: syncResult.errors,
        batch_id: syncResult.batch_id,
      },
      { status: 502 }
    )
  }

  // Mark cycle as synced
  cycle.status = 'synced'
  cycle.adp_batch_id = syncResult.batch_id
  cycle.synced_at = syncResult.synced_at

  for (const item of cycle.items) {
    item.status = 'synced'
  }

  // Persist synced cycle
  try {
    await admin.from('payroll_cycles').upsert(
      {
        school_id: school.id,
        cycle_type: cycleType,
        start_date: startDate,
        end_date: endDate,
        status: 'synced',
        total_gross_pay: cycle.total_gross_pay,
        total_hours: cycle.total_hours,
        adp_batch_id: syncResult.batch_id,
        synced_at: syncResult.synced_at,
        payload_snapshot: adpPayload,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'school_id,cycle_type,start_date,end_date' }
    )
  } catch {
    // Graceful fallback if table is not yet migrated
  }

  return NextResponse.json({
    success: true,
    message: 'Payroll successfully transmitted to ADP',
    batch_id: syncResult.batch_id,
    synced_at: syncResult.synced_at,
    sync_result: syncResult,
    cycle,
  })
}
