import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getRequestUser } from '@/lib/auth/request-user'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import PayrollClient from './PayrollClient'
import { resolvePayrollScreenCapabilities } from '@/lib/screen-capabilities'
import {
  type PayCycleType,
  type PayrollCycleStatus,
  type StaffCompensationProfile,
  type PayrollCycle,
  type PayrollPaymentRecord,
  generatePayPeriod,
  listPayPeriods,
  aggregatePayrollItems,
  auditPayrollItems,
} from '@/lib/payroll'
import type { SessionRecord } from '@/lib/timesheets'

export const dynamic = 'force-dynamic'

export default async function PayrollPage(props: {
  searchParams?: Promise<{ cycle_type?: string; start_date?: string; end_date?: string }> | {
    cycle_type?: string
    start_date?: string
    end_date?: string
  }
} = {}) {
  const user = await getRequestUser()
  if (!user) {
    redirect('/login')
  }

  const role = getUserRole(user)
  if (!isOperatorRole(role)) {
    redirect(getRoleHomePath(role))
  }

  const resolvedParams = props.searchParams ? await props.searchParams : {}
  const cycleType = (resolvedParams.cycle_type || 'biweekly') as PayCycleType
  const defaultPeriod = generatePayPeriod(cycleType)
  const startDate = resolvedParams.start_date || defaultPeriod.startDate
  const endDate = resolvedParams.end_date || defaultPeriod.endDate

  const startIso = `${startDate}T00:00:00.000Z`
  const endIso = `${endDate}T23:59:59.999Z`

  const admin = createAdminClient()
  const { schoolId } = await getPrimarySchoolContextForUser(user, role)

  let school: { id: string; name: string | null; currency: string | null; time_zone: string | null; module_visibility: unknown } | null = null
  if (schoolId) {
    const { data } = await admin
      .from('schools')
      .select('id, name, currency, time_zone, module_visibility')
      .eq('id', schoolId)
      .maybeSingle()
    school = data
  }
  if (!school) {
    const { data } = await admin
      .from('schools')
      .select('id, name, currency, time_zone, module_visibility')
      .eq('operator_id', user.id)
      .maybeSingle()
    school = data
  }

  if (!school) {
    redirect('/dashboard')
  }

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
        compensation_type: row.compensation_type,
        salary_amount: row.salary_amount ? Number(row.salary_amount) : undefined,
        salary_frequency: row.salary_frequency,
        project_fee: row.project_fee ? Number(row.project_fee) : undefined,
        project_description: row.project_description,
        per_session_rate: row.per_session_rate ? Number(row.per_session_rate) : undefined,
        employment_classification: row.employment_classification,
        reporting_to_staff_id: row.reporting_to_staff_id,
        supervisor_name: row.supervisor_name,
        benefits: row.benefits,
        payout_account: row.payout_account,
      }
    }
  }

  const savedCycle = savedCycleRes.data
  const savedPayments: Record<string, Partial<PayrollPaymentRecord>> =
    savedCycle?.payload_snapshot && typeof savedCycle.payload_snapshot === 'object' && 'payments' in savedCycle.payload_snapshot
      ? (savedCycle.payload_snapshot as { payments?: Record<string, Partial<PayrollPaymentRecord>> }).payments || {}
      : {}

  // Aggregate items and run pre-flight audit
  const items = aggregatePayrollItems({
    staff,
    compensationProfiles: compMap,
    sessions,
    timeEntries,
    startDate,
    endDate,
    payments: savedPayments,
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

  const allItemsPaid = items.length > 0 && items.every((it) => it.is_paid)
  const defaultStatus: PayrollCycleStatus = allItemsPaid
    ? 'paid'
    : audit.status === 'clean'
      ? 'draft'
      : 'review'

  const initialCycle: PayrollCycle = {
    id: savedCycle?.id || `cycle-${school.id}-${startDate}_${endDate}`,
    school_id: school.id,
    cycle_type: cycleType,
    start_date: startDate,
    end_date: endDate,
    status: savedCycle?.status || defaultStatus,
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

  return (
    <PayrollClient
      initialCycle={initialCycle}
      initialStaff={staff}
      initialCompensationProfiles={compMap}
      payPeriods={payPeriods}
      defaultCurrency={school.currency || 'USD'}
      externalExportEnabled={resolvePayrollScreenCapabilities(school.module_visibility).externalExport}
    />
  )
}
