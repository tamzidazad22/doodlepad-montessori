import { NextResponse } from 'next/server'
import {
  hasCaregiverAttendanceCapability,
  isCaregiverRelationship,
  requiresCaregiverAttendance,
} from '@/lib/program-caregiver'
import { createAdminClient } from '@/lib/supabase/admin'

const cleanString = (value: unknown) =>
  typeof value === 'string' ? value.trim() : ''

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>
    const programId = cleanString(body.program_id)
    const childName = cleanString(body.child_name)
    const childAge = cleanString(body.child_age)
    const caregiverName = cleanString(body.caregiver_name)
    const caregiverEmail = cleanString(body.caregiver_email)
    const caregiverPhone = cleanString(body.caregiver_phone)
    const caregiverRelationship = cleanString(body.caregiver_relationship)
    const notes = cleanString(body.notes)

    if (!programId || !childName || !caregiverName || !caregiverEmail) {
      return NextResponse.json({ error: 'Required fields are missing.' }, { status: 400 })
    }

    const admin = createAdminClient()
    const { data: program, error: programError } = await admin
      .from('programs')
      .select('id, school_id, name, age_band')
      .eq('id', programId)
      .eq('archived', false)
      .maybeSingle()

    if (programError || !program) {
      return NextResponse.json({ error: 'This program is not accepting applications.' }, { status: 404 })
    }

    const { data: school, error: schoolError } = await admin
      .from('schools')
      .select('module_visibility')
      .eq('id', program.school_id)
      .maybeSingle()

    if (schoolError || !school) {
      return NextResponse.json({ error: 'The school could not be found.' }, { status: 404 })
    }

    const caregiverAttendanceRequired = requiresCaregiverAttendance(
      program.name,
      program.age_band,
      hasCaregiverAttendanceCapability(school.module_visibility),
    )
    const waiverSigned = body.waiver_signed === true

    if (
      caregiverAttendanceRequired &&
      (!caregiverPhone || !isCaregiverRelationship(caregiverRelationship) || !waiverSigned)
    ) {
      return NextResponse.json(
        { error: 'Attending adult details and waiver acceptance are required for this program.' },
        { status: 400 },
      )
    }

    const waiverSignedAt = caregiverAttendanceRequired && waiverSigned
      ? new Date().toISOString()
      : null
    const applicationPayload = {
      program_id: program.id,
      school_id: program.school_id,
      child_name: childName,
      child_age: childAge || null,
      caregiver_name: caregiverName,
      caregiver_relationship: caregiverAttendanceRequired ? caregiverRelationship : null,
      caregiver_email: caregiverEmail,
      caregiver_phone: caregiverPhone || null,
      waiver_signed: caregiverAttendanceRequired && waiverSigned,
      waiver_signed_at: waiverSignedAt,
      notes: notes || null,
      status: 'pending',
    }

    const { data: application, error: insertError } = await admin
      .from('program_applications')
      .insert(applicationPayload)
      .select(
        'id, program_id, school_id, child_name, child_age, caregiver_name, caregiver_relationship, caregiver_email, caregiver_phone, waiver_signed, waiver_signed_at, notes, status, created_at',
      )
      .single()

    if (insertError) {
      console.warn('[programs/apply] insert error:', insertError.message)
      return NextResponse.json(
        { error: 'Your application could not be saved. Please try again.' },
        { status: 500 },
      )
    }

    return NextResponse.json({ ok: true, application }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }
}
