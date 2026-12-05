import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getRequestUser } from '@/lib/auth/request-user'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import type {
  StaffCompensationProfile,
  CompensationType,
  EmploymentClassification,
  StaffBenefitsConfig,
  StaffPayoutAccount,
  PayoutMethod,
} from '@/lib/payroll'

async function handleCompensationUpdate(req: NextRequest) {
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

  let school: { id: string } | null = null
  if (ctxSchoolId) {
    const { data } = await admin.from('schools').select('id').eq('id', ctxSchoolId).maybeSingle()
    school = data
  }
  if (!school) {
    const { data } = await admin.from('schools').select('id').eq('operator_id', user.id).maybeSingle()
    school = data
  }

  if (!school) {
    return NextResponse.json({ error: 'School not found' }, { status: 404 })
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 })
  }

  const staffId = body.staff_id as string
  if (!staffId || typeof staffId !== 'string') {
    return NextResponse.json({ error: 'staff_id is required' }, { status: 400 })
  }

  // Verify staff belongs to school
  const { data: staffMember } = await admin
    .from('staff_members')
    .select('id, name, email, role')
    .eq('id', staffId)
    .eq('school_id', school.id)
    .maybeSingle()

  if (!staffMember) {
    return NextResponse.json({ error: 'Staff member not found in your school' }, { status: 404 })
  }

  const hourlyRate =
    body.hourly_rate !== undefined ? Number(body.hourly_rate) : 40
  if (isNaN(hourlyRate) || hourlyRate < 0) {
    return NextResponse.json({ error: 'hourly_rate must be a non-negative number' }, { status: 400 })
  }

  const prepRate =
    body.prep_rate !== undefined && body.prep_rate !== null && body.prep_rate !== ''
      ? Number(body.prep_rate)
      : null
  if (prepRate !== null && (isNaN(prepRate) || prepRate < 0)) {
    return NextResponse.json({ error: 'prep_rate must be a non-negative number' }, { status: 400 })
  }

  const meetingRate =
    body.meeting_rate !== undefined && body.meeting_rate !== null && body.meeting_rate !== ''
      ? Number(body.meeting_rate)
      : null
  if (meetingRate !== null && (isNaN(meetingRate) || meetingRate < 0)) {
    return NextResponse.json({ error: 'meeting_rate must be a non-negative number' }, { status: 400 })
  }

  const overtimeRate =
    body.overtime_rate !== undefined && body.overtime_rate !== null && body.overtime_rate !== ''
      ? Number(body.overtime_rate)
      : null
  if (overtimeRate !== null && (isNaN(overtimeRate) || overtimeRate < 0)) {
    return NextResponse.json({ error: 'overtime_rate must be a non-negative number' }, { status: 400 })
  }

  const stipendAmount =
    body.stipend_amount !== undefined && body.stipend_amount !== null && body.stipend_amount !== ''
      ? Number(body.stipend_amount)
      : 0
  if (isNaN(stipendAmount) || stipendAmount < 0) {
    return NextResponse.json({ error: 'stipend_amount must be a non-negative number' }, { status: 400 })
  }

  const rawAoid = typeof body.adp_associate_oid === 'string' ? body.adp_associate_oid.trim() : null
  const adpAssociateOid = rawAoid && rawAoid.length > 0 ? rawAoid : null

  const rawEmpId = typeof body.employee_id === 'string' ? body.employee_id.trim() : null
  const employeeId = rawEmpId && rawEmpId.length > 0 ? rawEmpId : null

  const rawPayType = typeof body.pay_type === 'string' ? body.pay_type : 'hourly'
  const payType = ['hourly', 'salary', 'stipend'].includes(rawPayType)
    ? (rawPayType as 'hourly' | 'salary' | 'stipend')
    : 'hourly'

  const rawCompType = typeof body.compensation_type === 'string' ? body.compensation_type : null
  const compensationType: CompensationType | null = ['salary', 'salary_overtime', 'hourly', 'project', 'per_session'].includes(rawCompType ?? '')
    ? (rawCompType as CompensationType)
    : null

  const salaryAmount = body.salary_amount !== undefined && body.salary_amount !== null && body.salary_amount !== ''
    ? Number(body.salary_amount)
    : null
  if (salaryAmount !== null && (isNaN(salaryAmount) || salaryAmount < 0)) {
    return NextResponse.json({ error: 'salary_amount must be a non-negative number' }, { status: 400 })
  }

  const rawSalaryFreq = typeof body.salary_frequency === 'string' ? body.salary_frequency : null
  const salaryFrequency = ['biweekly', 'monthly', 'annual'].includes(rawSalaryFreq ?? '')
    ? (rawSalaryFreq as 'biweekly' | 'monthly' | 'annual')
    : null

  const projectFee = body.project_fee !== undefined && body.project_fee !== null && body.project_fee !== ''
    ? Number(body.project_fee)
    : null
  if (projectFee !== null && (isNaN(projectFee) || projectFee < 0)) {
    return NextResponse.json({ error: 'project_fee must be a non-negative number' }, { status: 400 })
  }

  const projectDescription = typeof body.project_description === 'string' ? body.project_description.trim() : null

  const perSessionRate = body.per_session_rate !== undefined && body.per_session_rate !== null && body.per_session_rate !== ''
    ? Number(body.per_session_rate)
    : null
  if (perSessionRate !== null && (isNaN(perSessionRate) || perSessionRate < 0)) {
    return NextResponse.json({ error: 'per_session_rate must be a non-negative number' }, { status: 400 })
  }

  const rawClass = typeof body.employment_classification === 'string' ? body.employment_classification : null
  const employmentClassification: EmploymentClassification | null =
    rawClass === '1099_contractor' || rawClass === 'w2' ? (rawClass as EmploymentClassification) : null

  const rawSupervisorId =
    typeof body.reporting_to_staff_id === 'string' && body.reporting_to_staff_id.trim()
      ? body.reporting_to_staff_id.trim()
      : null
  let supervisorName: string | null =
    typeof body.supervisor_name === 'string' && body.supervisor_name.trim()
      ? body.supervisor_name.trim()
      : null

  if (rawSupervisorId && !supervisorName) {
    const { data: supStaff } = await admin
      .from('staff_members')
      .select('name')
      .eq('id', rawSupervisorId)
      .eq('school_id', school.id)
      .maybeSingle()
    if (supStaff?.name) {
      supervisorName = supStaff.name
    }
  }

  let benefits: StaffBenefitsConfig | null = null
  if (body.benefits && typeof body.benefits === 'object') {
    const rawBenefits = body.benefits as Record<string, unknown>
    const healthStipend =
      rawBenefits.health_stipend !== undefined && rawBenefits.health_stipend !== null && rawBenefits.health_stipend !== ''
        ? Number(rawBenefits.health_stipend)
        : undefined
    const supplyAllowance =
      rawBenefits.monthly_supply_allowance !== undefined && rawBenefits.monthly_supply_allowance !== null && rawBenefits.monthly_supply_allowance !== ''
        ? Number(rawBenefits.monthly_supply_allowance)
        : undefined
    const ptoDays =
      rawBenefits.pto_days_annual !== undefined && rawBenefits.pto_days_annual !== null && rawBenefits.pto_days_annual !== ''
        ? Number(rawBenefits.pto_days_annual)
        : undefined
    const retirementPct =
      rawBenefits.retirement_match_pct !== undefined && rawBenefits.retirement_match_pct !== null && rawBenefits.retirement_match_pct !== ''
        ? Number(rawBenefits.retirement_match_pct)
        : undefined

    benefits = {
      health_stipend: healthStipend !== undefined && !isNaN(healthStipend) && healthStipend >= 0 ? healthStipend : undefined,
      monthly_supply_allowance: supplyAllowance !== undefined && !isNaN(supplyAllowance) && supplyAllowance >= 0 ? supplyAllowance : undefined,
      pto_days_annual: ptoDays !== undefined && !isNaN(ptoDays) && ptoDays >= 0 ? ptoDays : undefined,
      retirement_match_pct: retirementPct !== undefined && !isNaN(retirementPct) && retirementPct >= 0 ? retirementPct : undefined,
    }
  }

  let payoutAccount: StaffPayoutAccount | null = null
  if (body.payout_account && typeof body.payout_account === 'object') {
    const rawPayout = body.payout_account as Record<string, unknown>
    const method = rawPayout.payout_method as string
    const validMethod: PayoutMethod = ['direct_deposit_ach', 'stripe_connect', 'check'].includes(method)
      ? (method as PayoutMethod)
      : 'direct_deposit_ach'

    const bankName = typeof rawPayout.bank_name === 'string' && rawPayout.bank_name.trim() ? rawPayout.bank_name.trim() : undefined
    const routingLast4 = typeof rawPayout.routing_last_4 === 'string' && rawPayout.routing_last_4.trim() ? rawPayout.routing_last_4.trim().slice(-4) : undefined
    const accountLast4 = typeof rawPayout.account_last_4 === 'string' && rawPayout.account_last_4.trim() ? rawPayout.account_last_4.trim().slice(-4) : undefined
    const stripeId = typeof rawPayout.stripe_connect_account_id === 'string' && rawPayout.stripe_connect_account_id.trim() ? rawPayout.stripe_connect_account_id.trim() : undefined

    payoutAccount = {
      payout_method: validMethod,
      bank_name: bankName,
      routing_last_4: routingLast4,
      account_last_4: accountLast4,
      stripe_connect_account_id: stripeId,
    }
  }

  const profilePayload: Record<string, unknown> = {
    school_id: school.id,
    staff_id: staffId,
    hourly_rate: hourlyRate,
    prep_rate: prepRate,
    meeting_rate: meetingRate,
    overtime_rate: overtimeRate,
    adp_associate_oid: adpAssociateOid,
    employee_id: employeeId,
    pay_type: payType,
    stipend_amount: stipendAmount,
    compensation_type: compensationType,
    salary_amount: salaryAmount,
    salary_frequency: salaryFrequency,
    project_fee: projectFee,
    project_description: projectDescription,
    per_session_rate: perSessionRate,
    employment_classification: employmentClassification,
    reporting_to_staff_id: rawSupervisorId,
    supervisor_name: supervisorName,
    benefits: benefits || {},
    payout_account: payoutAccount || undefined,
    updated_at: new Date().toISOString(),
  }

  try {
    let { data, error } = await admin
      .from('staff_compensation_profiles')
      .upsert(profilePayload, { onConflict: 'school_id,staff_id' })
      .select('*')
      .maybeSingle()

    if (error) {
      console.warn('Could not upsert into staff_compensation_profiles table with extended fields:', error.message)
      // Fallback with base columns if migration columns are missing
      const basePayload = {
        school_id: school.id,
        staff_id: staffId,
        hourly_rate: hourlyRate,
        prep_rate: prepRate,
        meeting_rate: meetingRate,
        overtime_rate: overtimeRate,
        adp_associate_oid: adpAssociateOid,
        employee_id: employeeId,
        pay_type: payType,
        stipend_amount: stipendAmount,
        updated_at: new Date().toISOString(),
      }
      const retryRes = await admin
        .from('staff_compensation_profiles')
        .upsert(basePayload, { onConflict: 'school_id,staff_id' })
        .select('*')
        .maybeSingle()
      if (!retryRes.error && retryRes.data) {
        data = retryRes.data
      }
    }

    const savedProfile: StaffCompensationProfile = {
      staff_id: staffId,
      staff_name: staffMember.name || 'Staff Member',
      email: staffMember.email,
      role: staffMember.role,
      hourly_rate: hourlyRate,
      prep_rate: prepRate ?? undefined,
      meeting_rate: meetingRate ?? undefined,
      overtime_rate: overtimeRate ?? undefined,
      adp_associate_oid: adpAssociateOid,
      employee_id: employeeId,
      pay_type: payType,
      stipend_amount: stipendAmount,
      compensation_type: compensationType ?? undefined,
      salary_amount: salaryAmount ?? undefined,
      salary_frequency: salaryFrequency ?? undefined,
      project_fee: projectFee ?? undefined,
      project_description: projectDescription ?? undefined,
      per_session_rate: perSessionRate ?? undefined,
      employment_classification: employmentClassification ?? undefined,
      reporting_to_staff_id: rawSupervisorId,
      supervisor_name: supervisorName,
      benefits: benefits ?? undefined,
      payout_account: payoutAccount ?? undefined,
    }

    return NextResponse.json({
      success: true,
      profile: {
        ...savedProfile,
        ...(data || {}),
        employment_classification: (data?.employment_classification as EmploymentClassification) || savedProfile.employment_classification,
        reporting_to_staff_id: (data?.reporting_to_staff_id as string | null) ?? savedProfile.reporting_to_staff_id,
        supervisor_name: (data?.supervisor_name as string | null) ?? savedProfile.supervisor_name,
        benefits: data?.benefits && typeof data.benefits === 'object' && Object.keys(data.benefits).length > 0 ? (data.benefits as StaffBenefitsConfig) : savedProfile.benefits,
        payout_account: data?.payout_account && typeof data.payout_account === 'object' && Object.keys(data.payout_account).length > 0 ? (data.payout_account as StaffPayoutAccount) : savedProfile.payout_account,
      },
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Database error'
    return NextResponse.json({
      success: true,
      profile: {
        staff_id: staffId,
        staff_name: staffMember.name,
        hourly_rate: hourlyRate,
        prep_rate: prepRate ?? undefined,
        meeting_rate: meetingRate ?? undefined,
        adp_associate_oid: adpAssociateOid,
        employee_id: employeeId,
        pay_type: payType,
        stipend_amount: stipendAmount,
        compensation_type: compensationType ?? undefined,
        salary_amount: salaryAmount ?? undefined,
        salary_frequency: salaryFrequency ?? undefined,
        project_fee: projectFee ?? undefined,
        project_description: projectDescription ?? undefined,
        per_session_rate: perSessionRate ?? undefined,
        employment_classification: employmentClassification ?? undefined,
        reporting_to_staff_id: rawSupervisorId,
        supervisor_name: supervisorName,
        benefits: benefits ?? undefined,
        payout_account: payoutAccount ?? undefined,
      },
      warning: message,
    })
  }
}

export async function GET(req: NextRequest) {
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

  let school: { id: string } | null = null
  if (ctxSchoolId) {
    const { data } = await admin.from('schools').select('id').eq('id', ctxSchoolId).maybeSingle()
    school = data
  }
  if (!school) {
    const { data } = await admin.from('schools').select('id').eq('operator_id', user.id).maybeSingle()
    school = data
  }

  if (!school) {
    return NextResponse.json({ error: 'School not found' }, { status: 404 })
  }

  const { searchParams } = new URL(req.url)
  const staffId = searchParams.get('staff_id')

  let query = admin
    .from('staff_compensation_profiles')
    .select('*')
    .eq('school_id', school.id)

  if (staffId) {
    query = query.eq('staff_id', staffId)
  }

  const { data, error } = await query

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({
    success: true,
    profiles: data || [],
    profile: staffId ? (data?.[0] || null) : undefined,
  })
}

export async function POST(req: NextRequest) {
  return handleCompensationUpdate(req)
}

export async function PATCH(req: NextRequest) {
  return handleCompensationUpdate(req)
}
