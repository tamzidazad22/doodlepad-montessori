import { NextResponse } from 'next/server'
import {
  hasCaregiverAttendanceCapability,
  isCaregiverRelationship,
  requiresCaregiverAttendance,
} from '@/lib/program-caregiver'
import { normalizeProgramFormConfig } from '@/lib/program-form-builder'
import { createAdminClient } from '@/lib/supabase/admin'

const cleanString = (value: unknown) =>
  typeof value === 'string' ? value.trim().slice(0, 5000) : ''

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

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
      .select('id, school_id, name, age_band, form_config')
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

    const formConfig = normalizeProgramFormConfig(program.form_config)
    const submittedResponses = isRecord(body.form_responses) ? body.form_responses : {}
    const submittedChild = isRecord(submittedResponses.child) ? submittedResponses.child : {}
    const submittedCaregiver = isRecord(submittedResponses.caregiver) ? submittedResponses.caregiver : {}
    const submittedHealth = isRecord(submittedResponses.health) ? submittedResponses.health : {}
    const submittedWaiver = isRecord(submittedResponses.waiver) ? submittedResponses.waiver : {}
    const submittedCustom = isRecord(submittedResponses.custom_questions)
      ? submittedResponses.custom_questions
      : {}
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

    const configuredWaiverSigned = formConfig.waiver.enabled && submittedWaiver.accepted === true
    if (formConfig.waiver.enabled && !configuredWaiverSigned) {
      return NextResponse.json({ error: 'Accept the program waiver before submitting.' }, { status: 400 })
    }

    if (formConfig.health.medical_consent && submittedHealth.medical_consent !== true) {
      return NextResponse.json({ error: 'Accept the emergency medical consent before submitting.' }, { status: 400 })
    }

    const validatedAnswers = new Map<string, string | boolean>()
    for (const question of formConfig.custom_questions) {
      const rawValue = Object.hasOwn(submittedCustom, question.id) ? submittedCustom[question.id] : undefined
      const value = question.type === 'checkbox' ? rawValue === true : cleanString(rawValue)
      if (question.required && !value) {
        return NextResponse.json({ error: `Answer the required question: ${question.label}` }, { status: 400 })
      }
      if (question.type === 'select' && typeof value === 'string' && value && !question.options?.includes(value)) {
        return NextResponse.json({ error: `Choose an option for: ${question.label}` }, { status: 400 })
      }
      if (typeof value === 'boolean' || value) {
        validatedAnswers.set(question.id, value)
      }
    }

    const formResponses = {
      child: {
        ...(formConfig.child.birthdate && cleanString(submittedChild.birthdate)
          ? { birthdate: cleanString(submittedChild.birthdate) }
          : {}),
        ...(formConfig.child.grade && cleanString(submittedChild.grade)
          ? { grade: cleanString(submittedChild.grade) }
          : {}),
        ...(formConfig.child.photo && cleanString(submittedChild.photo)
          ? { photo: cleanString(submittedChild.photo) }
          : {}),
      },
      caregiver: {
        ...(formConfig.caregiver.phone && caregiverPhone ? { phone: caregiverPhone } : {}),
        ...(formConfig.caregiver.relationship && caregiverRelationship
          ? { relationship: caregiverRelationship }
          : {}),
        ...(formConfig.caregiver.secondary_guardian && cleanString(submittedCaregiver.secondary_guardian)
          ? { secondary_guardian: cleanString(submittedCaregiver.secondary_guardian) }
          : {}),
        ...(formConfig.caregiver.emergency_contact && cleanString(submittedCaregiver.emergency_contact)
          ? { emergency_contact: cleanString(submittedCaregiver.emergency_contact) }
          : {}),
      },
      health: {
        ...(formConfig.health.allergies && cleanString(submittedHealth.allergies)
          ? { allergies: cleanString(submittedHealth.allergies) }
          : {}),
        ...(formConfig.health.medications && cleanString(submittedHealth.medications)
          ? { medications: cleanString(submittedHealth.medications) }
          : {}),
        ...(formConfig.health.medical_consent ? { medical_consent: true } : {}),
      },
      ...(caregiverAttendanceRequired || formConfig.waiver.enabled
        ? { waiver: { accepted: waiverSigned || configuredWaiverSigned } }
        : {}),
      custom_questions: Object.fromEntries(validatedAnswers),
    }

    const deposit = formConfig.deposit
    const depositPaid = body.deposit_status === 'paid'
    const paymentReference = cleanString(body.payment_reference)
    if (depositPaid && (
      !deposit.enabled || deposit.amount <= 0 || body.deposit_amount !== deposit.amount ||
      !/^dp_dep_[A-Za-z0-9]{8}$/.test(paymentReference)
    )) {
      return NextResponse.json({ error: 'The deposit details have changed. Reload the form and try again.' }, { status: 400 })
    }
    if (deposit.enabled && deposit.required && !depositPaid) {
      return NextResponse.json({ error: 'Complete the deposit checkout before submitting.' }, { status: 400 })
    }

    const applicationWaiverSigned = (caregiverAttendanceRequired && waiverSigned) || configuredWaiverSigned
    const applicationPayload = {
      program_id: program.id,
      school_id: program.school_id,
      child_name: childName,
      child_age: childAge || null,
      caregiver_name: caregiverName,
      caregiver_relationship: caregiverAttendanceRequired || formConfig.caregiver.relationship
        ? caregiverRelationship || null
        : null,
      caregiver_email: caregiverEmail,
      caregiver_phone: caregiverPhone || null,
      waiver_signed: applicationWaiverSigned,
      waiver_signed_at: applicationWaiverSigned ? new Date().toISOString() : null,
      notes: notes || null,
      status: 'pending',
      form_responses: formResponses,
      deposit_amount: depositPaid ? deposit.amount : 0,
      deposit_status: depositPaid ? 'paid' : 'none',
      payment_reference: depositPaid ? paymentReference : null,
      paid_at: depositPaid ? new Date().toISOString() : null,
    }

    const { data: application, error: insertError } = await admin
      .from('program_applications')
      .insert(applicationPayload)
      .select(
        'id, program_id, school_id, child_name, child_age, caregiver_name, caregiver_relationship, caregiver_email, caregiver_phone, waiver_signed, waiver_signed_at, notes, status, form_responses, deposit_amount, deposit_status, payment_reference, paid_at, created_at',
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
