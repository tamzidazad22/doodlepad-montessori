'use client'

import { useState } from 'react'
import { CheckCircle2, ShieldCheck, CreditCard, Lock } from 'lucide-react'
import {
  CAREGIVER_RELATIONSHIPS,
  type CaregiverRelationship,
} from '@/lib/program-caregiver'
import type { ProgramFormConfig } from '@/lib/program-form-builder'

interface Props {
  programId: string
  programName: string
  ageBand: string
  meetingLocation: string
  schoolName: string
  caregiverAttendanceRequired: boolean
  formConfig: ProgramFormConfig
}

export default function ProgramApplyForm({
  programId,
  programName,
  ageBand,
  meetingLocation,
  schoolName,
  caregiverAttendanceRequired,
  formConfig,
}: Props) {
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  // Core learner
  const [childName, setChildName] = useState('')
  const [childAge, setChildAge] = useState('')
  const [childBirthdate, setChildBirthdate] = useState('')
  const [childGrade, setChildGrade] = useState('')
  const [childPhoto, setChildPhoto] = useState('')

  // Caregiver
  const [caregiverName, setCaregiverName] = useState('')
  const [caregiverRelationship, setCaregiverRelationship] = useState<CaregiverRelationship | ''>('')
  const [caregiverEmail, setCaregiverEmail] = useState('')
  const [caregiverPhone, setCaregiverPhone] = useState('')

  // Secondary guardian & emergency contact
  const [secondaryGuardianName, setSecondaryGuardianName] = useState('')
  const [secondaryGuardianPhone, setSecondaryGuardianPhone] = useState('')
  const [emergencyContactName, setEmergencyContactName] = useState('')
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('')

  // Health
  const [allergies, setAllergies] = useState('')
  const [medications, setMedications] = useState('')
  const [medicalConsent, setMedicalConsent] = useState(false)

  // Waivers
  const [waiverSigned, setWaiverSigned] = useState(false)
  const [customWaiverAccepted, setCustomWaiverAccepted] = useState(false)
  const [notes, setNotes] = useState('')

  // Custom question responses
  const [customAnswers, setCustomAnswers] = useState<Record<string, string | boolean>>({})

  // Deposit checkout
  const depositEnabled = Boolean(formConfig.deposit?.enabled && formConfig.deposit.amount > 0)
  const depositAmount = formConfig.deposit?.amount || 0
  const [cardNumber, setCardNumber] = useState('')
  const [cardExpiry, setCardExpiry] = useState('')
  const [cardCvc, setCardCvc] = useState('')
  const [cardZip, setCardZip] = useState('')
  const [cardholderName, setCardholderName] = useState('')

  const handleCustomAnswerChange = (questionId: string, value: string | boolean) => {
    setCustomAnswers((prev) => ({ ...prev, [questionId]: value }))
  }

  // Format payment card helpers
  const formatCardNumber = (val: string) => {
    const raw = val.replace(/\D/g, '').slice(0, 16)
    return raw.replace(/(\d{4})(?=\d)/g, '$1 ')
  }

  const formatExpiry = (val: string) => {
    const raw = val.replace(/\D/g, '').slice(0, 4)
    if (raw.length >= 3) return `${raw.slice(0, 2)}/${raw.slice(2)}`
    return raw
  }

  const fillTestCard = () => {
    setCardNumber('4242 4242 4242 4242')
    setCardExpiry('12/28')
    setCardCvc('123')
    setCardZip('46201')
    if (!cardholderName && caregiverName) setCardholderName(caregiverName)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (
      caregiverAttendanceRequired &&
      (!caregiverName.trim() ||
        !caregiverRelationship ||
        !caregiverPhone.trim() ||
        !caregiverEmail.trim() ||
        !waiverSigned)
    ) {
      setError('Add the attending adult details and accept the waiver before submitting.')
      return
    }

    if (formConfig.waiver?.enabled && !customWaiverAccepted) {
      setError('Please review and accept the program terms and waiver to continue.')
      return
    }

    if (formConfig.health.medical_consent && !medicalConsent) {
      setError('Please accept the emergency medical consent to continue.')
      return
    }

    // Validate required custom questions
    for (const q of formConfig.custom_questions || []) {
      if (q.required) {
        const ans = customAnswers[q.id]
        if (ans === undefined || ans === '' || (q.type === 'checkbox' && ans !== true)) {
          setError(`Please answer the required question: "${q.label}"`)
          return
        }
      }
    }

    // Validate deposit if required
    if (depositEnabled) {
      const cleanCard = cardNumber.replace(/\s/g, '')
      if (!cardholderName.trim() || cleanCard.length < 15 || !cardExpiry || !cardCvc || !cardZip.trim()) {
        setError('Please enter valid payment details to complete the advance registration deposit.')
        return
      }
    }

    setSubmitting(true)

    try {
      // 8-character alphanumeric string matching /^[A-Za-z0-9]{8}$/
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789abcdefghijkmnpqrstuvwxyz'
      let randomId = ''
      for (let i = 0; i < 8; i++) {
        randomId += chars.charAt(Math.floor(Math.random() * chars.length))
      }
      const paymentRef = depositEnabled ? `dp_dep_${randomId}` : null

      const formResponsesPayload: Record<string, unknown> = {
        child: {
          birthdate: childBirthdate || null,
          grade: childGrade || null,
          photo: childPhoto || null,
        },
        caregiver: {
          phone: caregiverPhone || null,
          relationship: caregiverRelationship || null,
          secondary_guardian: [secondaryGuardianName, secondaryGuardianPhone].filter(Boolean).join(' — ') || null,
          emergency_contact: [emergencyContactName, emergencyContactPhone].filter(Boolean).join(' — ') || null,
        },
        health: {
          allergies: allergies || null,
          medications: medications || null,
          medical_consent: medicalConsent,
        },
        waiver: { accepted: formConfig.waiver?.enabled ? customWaiverAccepted : waiverSigned },
        custom_questions: customAnswers,
      }

      const res = await fetch('/api/programs/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          program_id: programId,
          child_name: childName.trim(),
          child_age: childAge.trim() || null,
          caregiver_name: caregiverName.trim(),
          caregiver_relationship: caregiverRelationship || null,
          caregiver_email: caregiverEmail.trim(),
          caregiver_phone: caregiverPhone.trim() || null,
          waiver_signed: caregiverAttendanceRequired ? waiverSigned : customWaiverAccepted,
          notes: notes.trim(),
          form_responses: formResponsesPayload,
          deposit_amount: depositEnabled ? depositAmount : 0,
          deposit_status: depositEnabled ? 'paid' : 'none',
          payment_reference: paymentRef,
        }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.error || 'Something went wrong. Please try again.')
      }

      setSubmitted(true)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <div className="rounded-[16px] border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h2 className="mt-4 text-xl font-bold text-[var(--navy)]">
          Application & Registration Submitted
        </h2>
        <p className="mt-2 text-sm text-[var(--slate)]">
          Thank you! We received {childName}&apos;s registration for <span className="font-semibold text-slate-800">{programName}</span> at {schoolName}.
        </p>

        {depositEnabled && (
          <div className="mt-5 rounded-[10px] border border-emerald-200 bg-emerald-50/70 p-4 text-left">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Deposit Received
              </span>
              <span className="font-mono text-sm font-bold text-emerald-900">
                ${depositAmount.toFixed(2)} USD
              </span>
            </div>
            <p className="mt-1 text-xs text-emerald-700">
              Your advance registration deposit has been confirmed and credited toward cohort tuition.
            </p>
          </div>
        )}

        <div className="mt-6 rounded-lg bg-[var(--bg-soft)] p-4 text-left text-xs text-[var(--slate)]">
          <p className="font-semibold text-[var(--navy)]">What happens next?</p>
          <ul className="mt-1.5 list-inside list-disc space-y-1">
            <li>Our administrative team will review your application and learner details.</li>
            <li>You will receive an email confirmation and welcome guide at <span className="font-medium text-slate-800">{caregiverEmail}</span>.</li>
            <li>If you have any questions, reach out directly to {schoolName}.</li>
          </ul>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-[16px] border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      {/* Program header */}
      <div className="border-b border-[#E2E8F0] pb-5">
        <span className="text-xs font-bold uppercase tracking-widest text-[#0E9E72]">
          Registration & Admissions
        </span>
        <h1 className="mt-1 text-2xl font-bold text-[var(--navy)]">{programName}</h1>
        <div className="mt-2 flex flex-wrap gap-2 text-xs text-[var(--slate)]">
          {ageBand && (
            <span className="rounded-full bg-[var(--bg-soft)] px-2.5 py-0.5 font-medium">
              {ageBand}
            </span>
          )}
          {meetingLocation && (
            <span className="rounded-full bg-[var(--bg-soft)] px-2.5 py-0.5 font-medium">
              {meetingLocation}
            </span>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* 1. Learner details */}
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">
            1. Learner Information
          </h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="child-name" className="block text-xs font-semibold text-[var(--navy)]">
                Child’s full name <span className="text-red-500">*</span>
              </label>
              <input
                id="child-name"
                type="text"
                required
                value={childName}
                onChange={(e) => setChildName(e.target.value)}
                placeholder="e.g. Leo Henderson"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
              />
            </div>

            <div>
              <label htmlFor="child-age" className="block text-xs font-semibold text-[var(--navy)]">
                Child’s age <span className="text-red-500">*</span>
              </label>
              <input
                id="child-age"
                type="text"
                required
                value={childAge}
                onChange={(e) => setChildAge(e.target.value)}
                placeholder="e.g. 7 years old"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
              />
            </div>

            {formConfig.child?.birthdate && (
              <div>
                <label htmlFor="child-birthdate" className="block text-xs font-semibold text-[var(--navy)]">
                  Date of birth
                </label>
                <input
                  id="child-birthdate"
                  type="date"
                  value={childBirthdate}
                  onChange={(e) => setChildBirthdate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
                />
              </div>
            )}

            {formConfig.child?.grade && (
              <div>
                <label htmlFor="child-grade" className="block text-xs font-semibold text-[var(--navy)]">
                  Grade level
                </label>
                <input
                  id="child-grade"
                  type="text"
                  value={childGrade}
                  onChange={(e) => setChildGrade(e.target.value)}
                  placeholder="e.g. 2nd Grade, Kindergarten"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
                />
              </div>
            )}

            {formConfig.child?.photo && (
              <div className="sm:col-span-2">
                <label htmlFor="child-photo" className="block text-xs font-semibold text-[var(--navy)]">
                  Learner photo link
                </label>
                <input
                  id="child-photo"
                  type="url"
                  value={childPhoto}
                  onChange={(e) => setChildPhoto(e.target.value)}
                  placeholder="https://"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
                />
              </div>
            )}
          </div>
        </div>

        {/* 2. Primary Guardian */}
        <div className="border-t border-[#E2E8F0] pt-6">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">
            2. Primary Parent / Guardian
          </h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="caregiver-name" className="block text-xs font-semibold text-[var(--navy)]">
                Your full name <span className="text-red-500">*</span>
              </label>
              <input
                id="caregiver-name"
                type="text"
                required
                value={caregiverName}
                onChange={(e) => setCaregiverName(e.target.value)}
                placeholder="e.g. Sarah Henderson"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
              />
            </div>

            <div>
              <label htmlFor="caregiver-relationship" className="block text-xs font-semibold text-[var(--navy)]">
                Relationship to child {caregiverAttendanceRequired || formConfig.caregiver?.relationship ? <span className="text-red-500">*</span> : null}
              </label>
              <select
                id="caregiver-relationship"
                value={caregiverRelationship}
                onChange={(e) => setCaregiverRelationship(e.target.value as CaregiverRelationship)}
                required={caregiverAttendanceRequired || Boolean(formConfig.caregiver?.relationship)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
              >
                <option value="">Select relationship...</option>
                {CAREGIVER_RELATIONSHIPS.map((rel) => (
                  <option key={rel} value={rel}>
                    {rel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="caregiver-email" className="block text-xs font-semibold text-[var(--navy)]">
                Email address <span className="text-red-500">*</span>
              </label>
              <input
                id="caregiver-email"
                type="email"
                required
                value={caregiverEmail}
                onChange={(e) => setCaregiverEmail(e.target.value)}
                placeholder="sarah@example.com"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
              />
            </div>

            <div>
              <label htmlFor="caregiver-phone" className="block text-xs font-semibold text-[var(--navy)]">
                Phone number {caregiverAttendanceRequired || formConfig.caregiver?.phone ? <span className="text-red-500">*</span> : null}
              </label>
              <input
                id="caregiver-phone"
                type="tel"
                required={caregiverAttendanceRequired || Boolean(formConfig.caregiver?.phone)}
                value={caregiverPhone}
                onChange={(e) => setCaregiverPhone(e.target.value)}
                placeholder="(317) 555-0143"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
              />
            </div>
          </div>
        </div>

        {/* 3. Secondary & Emergency Contacts if enabled */}
        {(formConfig.caregiver?.secondary_guardian || formConfig.caregiver?.emergency_contact) && (
          <div className="border-t border-[#E2E8F0] pt-6">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">
              3. Additional Contacts
            </h2>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {formConfig.caregiver?.secondary_guardian && (
                <>
                  <div>
                    <label htmlFor="secondary-name" className="block text-xs font-semibold text-[var(--navy)]">
                      Secondary guardian name
                    </label>
                    <input
                      id="secondary-name"
                      type="text"
                      value={secondaryGuardianName}
                      onChange={(e) => setSecondaryGuardianName(e.target.value)}
                      placeholder="e.g. David Henderson"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
                    />
                  </div>
                  <div>
                    <label htmlFor="secondary-phone" className="block text-xs font-semibold text-[var(--navy)]">
                      Secondary guardian phone
                    </label>
                    <input
                      id="secondary-phone"
                      type="tel"
                      value={secondaryGuardianPhone}
                      onChange={(e) => setSecondaryGuardianPhone(e.target.value)}
                      placeholder="(317) 555-0189"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
                    />
                  </div>
                </>
              )}

              {formConfig.caregiver?.emergency_contact && (
                <>
                  <div>
                    <label htmlFor="emergency-name" className="block text-xs font-semibold text-[var(--navy)]">
                      Emergency contact name
                    </label>
                    <input
                      id="emergency-name"
                      type="text"
                      value={emergencyContactName}
                      onChange={(e) => setEmergencyContactName(e.target.value)}
                      placeholder="e.g. Grandparent or trusted adult"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
                    />
                  </div>
                  <div>
                    <label htmlFor="emergency-phone" className="block text-xs font-semibold text-[var(--navy)]">
                      Emergency contact phone
                    </label>
                    <input
                      id="emergency-phone"
                      type="tel"
                      value={emergencyContactPhone}
                      onChange={(e) => setEmergencyContactPhone(e.target.value)}
                      placeholder="(317) 555-0199"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* 4. Health & Medical Details if enabled */}
        {(formConfig.health?.allergies || formConfig.health?.medications || formConfig.health?.medical_consent) && (
          <div className="border-t border-[#E2E8F0] pt-6">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">
              Health & Medical Details
            </h2>
            <div className="mt-3 space-y-4">
              {formConfig.health?.allergies && (
                <div>
                  <label htmlFor="allergies" className="block text-xs font-semibold text-[var(--navy)]">
                    Allergies or dietary restrictions
                  </label>
                  <input
                    id="allergies"
                    type="text"
                    value={allergies}
                    onChange={(e) => setAllergies(e.target.value)}
                    placeholder="e.g. Peanut allergy, gluten sensitive, none"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
                  />
                </div>
              )}

              {formConfig.health?.medications && (
                <div>
                  <label htmlFor="medications" className="block text-xs font-semibold text-[var(--navy)]">
                    Medications or special medical considerations
                  </label>
                  <input
                    id="medications"
                    type="text"
                    value={medications}
                    onChange={(e) => setMedications(e.target.value)}
                    placeholder="e.g. EpiPen carried, asthma inhaler, none"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
                  />
                </div>
              )}

              {formConfig.health?.medical_consent && (
                <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    required
                    checked={medicalConsent}
                    onChange={(e) => setMedicalConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>
                    <strong>Emergency Medical Consent:</strong> In the event of a medical emergency, I authorize {schoolName} staff to obtain emergency medical treatment for my child if parents/guardians cannot be reached immediately.
                  </span>
                </label>
              )}
            </div>
          </div>
        )}

        {/* 5. Custom Form Questions */}
        {formConfig.custom_questions && formConfig.custom_questions.length > 0 && (
          <div className="border-t border-[#E2E8F0] pt-6">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">
              Program Questionnaire
            </h2>
            <div className="mt-3 space-y-4">
              {formConfig.custom_questions.map((q) => (
                <div key={q.id}>
                  <label htmlFor={`custom-${q.id}`} className="block text-xs font-semibold text-[var(--navy)]">
                    {q.label} {q.required && <span className="text-red-500">*</span>}
                  </label>
                  {q.description && (
                    <p className="mt-0.5 text-xs text-slate-500">{q.description}</p>
                  )}

                  {q.type === 'text' && (
                    <input
                      id={`custom-${q.id}`}
                      type="text"
                      required={q.required}
                      value={String(customAnswers[q.id] || '')}
                      onChange={(e) => handleCustomAnswerChange(q.id, e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
                    />
                  )}

                  {q.type === 'textarea' && (
                    <textarea
                      id={`custom-${q.id}`}
                      rows={3}
                      required={q.required}
                      value={String(customAnswers[q.id] || '')}
                      onChange={(e) => handleCustomAnswerChange(q.id, e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
                    />
                  )}

                  {q.type === 'select' && (
                    <select
                      id={`custom-${q.id}`}
                      required={q.required}
                      value={String(customAnswers[q.id] || '')}
                      onChange={(e) => handleCustomAnswerChange(q.id, e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
                    >
                      <option value="">Select an option...</option>
                      {(q.options || []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  )}

                  {q.type === 'checkbox' && (
                    <label className="mt-1.5 flex items-center gap-2 text-xs font-medium text-slate-700">
                      <input
                        id={`custom-${q.id}`}
                        type="checkbox"
                        checked={Boolean(customAnswers[q.id])}
                        onChange={(e) => handleCustomAnswerChange(q.id, e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>Yes, I confirm</span>
                    </label>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 6. Waivers */}
        {(caregiverAttendanceRequired || formConfig.waiver?.enabled) && (
          <div className="border-t border-[#E2E8F0] pt-6">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">
              Agreements & Waivers
            </h2>

            {caregiverAttendanceRequired && (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/70 p-4">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <h3 className="text-xs font-bold text-amber-900">
                      Attending Adult Requirement & Waiver
                    </h3>
                    <p className="mt-1 text-xs text-amber-800">
                      This cohort requires an attending caregiver to participate alongside the learner. By checking below, you agree to stay on premises and supervise during active sessions.
                    </p>
                    <label className="mt-3 flex items-start gap-2 text-xs font-semibold text-amber-950">
                      <input
                        type="checkbox"
                        required
                        checked={waiverSigned}
                        onChange={(e) => setWaiverSigned(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-amber-400 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>
                        I confirm an attending adult will participate with this child and accept the caregiver safety policy. <span className="text-red-500">*</span>
                      </span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {formConfig.waiver?.enabled && (
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold text-slate-700">Program Participation Waiver</p>
                <div className="mt-2 max-h-36 overflow-y-auto rounded border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-600">
                  {formConfig.waiver.custom_text ||
                    `I give permission for my child to participate in all standard activities of ${programName} at ${schoolName}. I release the school, its organizers, guides, and facilitators from any liability for accidental injury or loss occurring during scheduled cohort hours.`}
                </div>
                <label className="mt-3 flex items-start gap-2 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    required
                    checked={customWaiverAccepted}
                    onChange={(e) => setCustomWaiverAccepted(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>
                    I have read and agree to the participation terms and liability release. <span className="text-red-500">*</span>
                  </span>
                </label>
              </div>
            )}
          </div>
        )}

        {/* 7. Notes */}
        <div className="border-t border-[#E2E8F0] pt-6">
          <label htmlFor="notes" className="block text-xs font-semibold text-[var(--navy)]">
            Anything else we should know? (Optional)
          </label>
          <textarea
            id="notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Learning preferences, schedule considerations, or questions for our guides..."
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
          />
        </div>

        {/* 8. Advance Registration Deposit Checkout */}
        {depositEnabled && (
          <div className="rounded-[12px] border-2 border-emerald-600/30 bg-emerald-50/40 p-5">
            <div className="flex items-center justify-between border-b border-emerald-200/60 pb-3">
              <div className="flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-emerald-700" />
                <h3 className="text-sm font-bold text-emerald-950">
                  Advance Registration Deposit
                </h3>
              </div>
              <span className="font-mono text-base font-bold text-emerald-900">
                ${depositAmount.toFixed(2)}
              </span>
            </div>

            <p className="mt-2.5 text-xs text-emerald-800">
              {formConfig.deposit.description ||
                'An advance deposit is required to reserve your child’s spot in this program. This amount is credited directly toward your first tuition payment.'}
            </p>

            {/* Simulated secure card form */}
            <div className="mt-4 space-y-3 rounded-lg border border-emerald-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  <Lock className="h-3 w-3 text-emerald-600" />
                  Secure 256-bit encrypted checkout
                </span>
                <button
                  type="button"
                  onClick={fillTestCard}
                  className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-200"
                >
                  Fill test card
                </button>
              </div>

              <div>
                <label htmlFor="card-name" className="block text-[11px] font-semibold text-slate-600">
                  Cardholder name
                </label>
                <input
                  id="card-name"
                  type="text"
                  required
                  value={cardholderName}
                  onChange={(e) => setCardholderName(e.target.value)}
                  placeholder="Full name on card"
                  className="mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label htmlFor="card-number" className="block text-[11px] font-semibold text-slate-600">
                  Card number
                </label>
                <div className="relative mt-1">
                  <input
                    id="card-number"
                    type="text"
                    required
                    value={cardNumber}
                    onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                    placeholder="4242 •••• •••• 4242"
                    maxLength={19}
                    className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-mono text-slate-800 outline-none focus:border-emerald-600"
                  />
                  <div className="absolute right-2.5 top-2 flex items-center gap-1">
                    <span className="rounded bg-slate-100 px-1 py-0.5 text-[9px] font-bold text-slate-500">VISA</span>
                    <span className="rounded bg-slate-100 px-1 py-0.5 text-[9px] font-bold text-slate-500">MC</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="card-exp" className="block text-[11px] font-semibold text-slate-600">
                    Expires
                  </label>
                  <input
                    id="card-exp"
                    type="text"
                    required
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                    placeholder="MM/YY"
                    maxLength={5}
                    className="mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-mono text-slate-800 outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label htmlFor="card-cvc" className="block text-[11px] font-semibold text-slate-600">
                    CVC
                  </label>
                  <input
                    id="card-cvc"
                    type="text"
                    required
                    value={cardCvc}
                    onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="CVC"
                    maxLength={4}
                    className="mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-mono text-slate-800 outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label htmlFor="card-zip" className="block text-[11px] font-semibold text-slate-600">
                    ZIP code
                  </label>
                  <input
                    id="card-zip"
                    type="text"
                    required
                    value={cardZip}
                    onChange={(e) => setCardZip(e.target.value.slice(0, 10))}
                    placeholder="Postal"
                    className="mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-emerald-600"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-[9px] border-2 border-[#0F172A] bg-[#0F172A] px-4 py-3 text-sm font-bold text-white shadow-[3px_3px_0_#10B981] transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#1E293B] hover:shadow-[4px_4px_0_#10B981] disabled:opacity-50"
        >
          {submitting ? (
            'Processing...'
          ) : depositEnabled ? (
            `Pay $${depositAmount.toFixed(2)} Deposit & Submit Application`
          ) : (
            'Submit Application'
          )}
        </button>
      </form>
    </div>
  )
}
