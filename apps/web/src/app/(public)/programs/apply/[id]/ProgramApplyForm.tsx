'use client'

import { useState } from 'react'
import { CheckCircle2 } from 'lucide-react'

interface Props {
  programId: string
  programName: string
  ageBand: string
  meetingLocation: string
  schoolName: string
  schoolId: string
}

export default function ProgramApplyForm({
  programId,
  programName,
  ageBand,
  meetingLocation,
  schoolName,
  schoolId,
}: Props) {
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const [childName, setChildName] = useState('')
  const [childAge, setChildAge] = useState('')
  const [caregiverName, setCaregiverName] = useState('')
  const [caregiverEmail, setCaregiverEmail] = useState('')
  const [caregiverPhone, setCaregiverPhone] = useState('')
  const [notes, setNotes] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')

    try {
      const res = await fetch('/api/programs/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          program_id: programId,
          school_id: schoolId,
          child_name: childName.trim(),
          child_age: childAge.trim(),
          caregiver_name: caregiverName.trim(),
          caregiver_email: caregiverEmail.trim(),
          caregiver_phone: caregiverPhone.trim(),
          notes: notes.trim(),
        }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.error || 'Something went wrong. Please try again.')
      }

      setSubmitted(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <div className="rounded-2xl border border-[var(--line)] bg-white p-10 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50">
          <CheckCircle2 className="h-6 w-6 text-emerald-600" />
        </div>
        <h2 className="text-xl font-bold text-[var(--navy)]">Application Received</h2>
        <p className="mt-2 text-sm text-[var(--slate)] max-w-sm mx-auto">
          Thank you for applying to {programName} at {schoolName}. We will be in touch soon.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--navy)]">
          Apply to {programName}
        </h1>
        <div className="flex flex-wrap items-center gap-3 text-sm text-[var(--slate)]">
          <span>{ageBand}</span>
          {meetingLocation && (
            <>
              <span className="text-slate-300">·</span>
              <span>{meetingLocation}</span>
            </>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-[var(--line)] bg-white p-6 shadow-sm">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        <fieldset className="space-y-4">
          <legend className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Child Information
          </legend>
          <div className="space-y-1.5">
            <label htmlFor="child-name" className="block text-sm font-medium text-[var(--navy)]">
              Child&apos;s Full Name
            </label>
            <input
              id="child-name"
              type="text"
              required
              value={childName}
              onChange={(e) => setChildName(e.target.value)}
              className="w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm text-[var(--navy)] shadow-sm placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              placeholder="First and last name"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="child-age" className="block text-sm font-medium text-[var(--navy)]">
              Child&apos;s Age or Date of Birth
            </label>
            <input
              id="child-age"
              type="text"
              required
              value={childAge}
              onChange={(e) => setChildAge(e.target.value)}
              className="w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm text-[var(--navy)] shadow-sm placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              placeholder="e.g. 4 years old, or 03/15/2021"
            />
          </div>
        </fieldset>

        <fieldset className="space-y-4 border-t border-slate-100 pt-5">
          <legend className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Caregiver Contact
          </legend>
          <div className="space-y-1.5">
            <label htmlFor="caregiver-name" className="block text-sm font-medium text-[var(--navy)]">
              Caregiver Name
            </label>
            <input
              id="caregiver-name"
              type="text"
              required
              value={caregiverName}
              onChange={(e) => setCaregiverName(e.target.value)}
              className="w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm text-[var(--navy)] shadow-sm placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              placeholder="Parent or guardian name"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="caregiver-email" className="block text-sm font-medium text-[var(--navy)]">
                Email
              </label>
              <input
                id="caregiver-email"
                type="email"
                required
                value={caregiverEmail}
                onChange={(e) => setCaregiverEmail(e.target.value)}
                className="w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm text-[var(--navy)] shadow-sm placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                placeholder="email@example.com"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="caregiver-phone" className="block text-sm font-medium text-[var(--navy)]">
                Phone
              </label>
              <input
                id="caregiver-phone"
                type="tel"
                value={caregiverPhone}
                onChange={(e) => setCaregiverPhone(e.target.value)}
                className="w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm text-[var(--navy)] shadow-sm placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                placeholder="(555) 123-4567"
              />
            </div>
          </div>
        </fieldset>

        <div className="space-y-1.5 border-t border-slate-100 pt-5">
          <label htmlFor="notes" className="block text-sm font-medium text-[var(--navy)]">
            Additional Notes <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <textarea
            id="notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm text-[var(--navy)] shadow-sm placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 resize-none"
            placeholder="Anything else you'd like us to know"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-[var(--navy)] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--navy)]/90 disabled:opacity-50"
        >
          {submitting ? 'Submitting...' : 'Submit Application'}
        </button>
      </form>
    </div>
  )
}
