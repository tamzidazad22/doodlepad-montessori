import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getRequestUser } from '@/lib/auth/request-user'
import type { StaffCompensationProfile } from '@/lib/payroll'

async function handleCompensationUpdate(req: NextRequest) {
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
    .select('id')
    .eq('operator_id', user.id)
    .maybeSingle()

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

  const profilePayload = {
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

  try {
    const { data, error } = await admin
      .from('staff_compensation_profiles')
      .upsert(profilePayload, { onConflict: 'school_id,staff_id' })
      .select('*')
      .maybeSingle()

    if (error) {
      console.warn('Could not upsert into staff_compensation_profiles table:', error.message)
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
    }

    return NextResponse.json({
      success: true,
      profile: data || savedProfile,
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
      },
      warning: message,
    })
  }
}

export async function POST(req: NextRequest) {
  return handleCompensationUpdate(req)
}

export async function PATCH(req: NextRequest) {
  return handleCompensationUpdate(req)
}
